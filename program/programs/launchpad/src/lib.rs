//! Virtual launchpad. Trades on the curve are bookkeeping backed by locked SOL.
//! Migrates: everything settles and liquidity goes to Raydium with the LP burned.
//! Fails or is closed: every trade is cancelled and locked SOL goes back. The 1% fee is kept.
//!
//! No instruction lets the admin or the approver move SOL out of a coin vault to themselves.
use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};
use anchor_spl::associated_token::{self, AssociatedToken};
use anchor_spl::token::{self, Token};
use anchor_spl::token_2022::{self, Token2022};

pub mod curve;
pub mod migrate;
use curve::Curve;
pub use migrate::*;

declare_id!("Fj7BDzpK5hKTgY5UyVhkt6sj51eP9dTJP4cvnsnKv6dH");

pub const SUPPLY: u64 = 1_000_000_000_000_000; // 1B tokens, 6 decimals
pub const MAX_BAG: u64 = SUPPLY / 1000 * 25; // 2.5%
pub const FEE_BPS: u64 = 100; // 1%, never refunded
pub const DURATION: i64 = 2 * 3600;
pub const MIGRATE_GRACE: i64 = 2 * 3600; // after this, holders can take refunds instead
pub const DEAD_AFTER: i64 = 30 * 60; // no new high for this long
pub const CLOSE_NOTICE: i64 = 5 * 60;
pub const RELINK_WAIT: i64 = 7 * 24 * 3600;
pub const MIN_TARGET: u64 = 500_000_000; // 0.5 SOL
pub const MAX_TARGET: u64 = 200_000_000_000; // 200 SOL, keeps curve maths inside u128
pub const MIN_BUY: u64 = 1_000_000; // 0.001 SOL
pub const MAX_OPEN_DELAY: u32 = 600;

fn fee_of(x: u64) -> u64 { x.div_ceil(10_000 / FEE_BPS) }
fn now() -> Result<i64> { Ok(Clock::get()?.unix_timestamp) }

#[program]
pub mod launchpad {
    use super::*;

    /// Once, by the program's upgrade authority.
    pub fn init_config(ctx: Context<InitConfig>, p: ConfigParams) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.admin = ctx.accounts.admin.key();
        c.apply(p)
    }

    /// New target applies to coins created afterwards only.
    pub fn set_config(ctx: Context<AdminOnly>, p: ConfigParams) -> Result<()> { ctx.accounts.config.apply(p) }

    pub fn propose_admin(ctx: Context<AdminOnly>, new_admin: Pubkey) -> Result<()> {
        ctx.accounts.config.pending_admin = new_admin;
        Ok(())
    }

    pub fn accept_admin(ctx: Context<AcceptAdmin>) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.admin = c.pending_admin;
        c.pending_admin = Pubkey::default();
        Ok(())
    }

    /// One X account <-> one wallet. `x_code` is the server's keyed hash (HMAC) of the X user ID.
    pub fn link_x(ctx: Context<LinkX>, x_code: [u8; 32]) -> Result<()> {
        ctx.accounts.x_link.wallet = ctx.accounts.wallet.key();
        let w = &mut ctx.accounts.wallet_link;
        w.x_code = x_code;
        w.linked_at = now()?;
        Ok(())
    }

    /// Needs no server approval. Only with no open positions and after 7 days.
    pub fn unlink_x(ctx: Context<UnlinkX>) -> Result<()> {
        let w = &ctx.accounts.wallet_link;
        require!(w.open_positions == 0, LaunchError::OpenPositions);
        require!(now()? >= w.linked_at + RELINK_WAIT, LaunchError::TooEarly);
        Ok(())
    }

    pub fn create_coin(ctx: Context<CreateCoin>, _nonce: u64, name: String, symbol: String, uri: String) -> Result<()> {
        require!(!name.is_empty() && name.len() <= 32, LaunchError::BadText);
        require!(!symbol.is_empty() && symbol.len() <= 10, LaunchError::BadText);
        require!(uri.len() <= 200, LaunchError::BadText);
        // The vault keeps this rent forever so it can always hold any refund amount.
        let rent = Rent::get()?.minimum_balance(0);
        pay(&ctx.accounts.creator, &ctx.accounts.vault, &ctx.accounts.system_program, rent)?;
        let t = now()?;
        let c = &mut ctx.accounts.coin;
        c.creator = ctx.accounts.creator.key();
        c.target = ctx.accounts.config.target;
        c.created_at = t;
        c.high_at = t;
        c.vault_bump = ctx.bumps.vault;
        c.name = name;
        c.symbol = symbol;
        c.uri = uri;
        emit!(CoinCreated { coin: c.key(), target: c.target });
        Ok(())
    }

    /// `sol_in` is before the fee. The last buy is trimmed to land exactly on the target.
    pub fn buy(ctx: Context<Buy>, sol_in: u64, min_tokens: u64) -> Result<()> {
        let t = now()?;
        let a = ctx.accounts;
        let coin_key = a.coin.key();
        let c = &mut a.coin;
        c.require_open(t)?;
        let sol = sol_in.min(c.target - c.reserve);
        require!(sol_in >= MIN_BUY, LaunchError::TooSmall);

        let after = c.reserve + sol;
        let sold = Curve::new(c.target).tokens(after);
        let out = sold.checked_sub(c.tokens_sold).ok_or(LaunchError::Math)?;
        require!(out > 0 && out >= min_tokens, LaunchError::Slippage);

        let p = &mut a.position;
        if p.owner == Pubkey::default() {
            p.owner = a.owner.key();
            p.coin = coin_key;
            a.wallet_link.open_positions += 1;
        }
        let before = p.locked();
        p.tokens += out;
        require!(p.tokens <= MAX_BAG, LaunchError::BagTooBig);
        p.owed += sol as i64;
        // Pending profit on this coin is used first, the rest comes from the wallet.
        let lock = p.locked() - before;

        c.reserve = after;
        c.tokens_sold = sold;
        if after > c.high {
            c.high = after;
            c.high_at = t;
            c.close_at = 0; // a new high cancels a pending dead-coin close
        }
        if after == c.target {
            c.status = Status::Completed;
            c.completed_at = t;
        }
        let fee = fee_of(sol);
        emit!(Trade { coin: coin_key, owner: p.owner, buy: true, sol, tokens: out, reserve: after });
        pay(&a.owner, &a.vault, &a.system_program, lock)?;
        pay(&a.owner, &a.fee_wallet, &a.system_program, fee)
    }

    /// Never needs the server or X. Your own locked SOL is released now, profit is pending.
    pub fn sell(ctx: Context<Sell>, tokens: u64, min_sol: u64) -> Result<()> {
        let a = ctx.accounts;
        let coin_key = a.coin.key();
        let c = &mut a.coin;
        c.require_open(now()?)?;
        let p = &mut a.position;
        require!(tokens > 0 && tokens <= p.tokens, LaunchError::TooSmall);
        let sold = c.tokens_sold - tokens;
        let after = Curve::new(c.target).reserve(sold)?.min(c.reserve);
        let sol = c.reserve - after;
        require!(sol >= min_sol, LaunchError::Slippage);

        let before = p.locked();
        p.tokens -= tokens;
        p.owed -= sol as i64;
        let release = before - p.locked();
        c.reserve = after;
        c.tokens_sold = sold;
        emit!(Trade { coin: coin_key, owner: p.owner, buy: false, sol, tokens, reserve: after });
        vault_pay(&a.vault, &a.owner.to_account_info(), &a.system_program, coin_key, c.vault_bump, release)?;
        pay(&a.owner, &a.fee_wallet, &a.system_program, fee_of(sol))
    }

    /// Completed coin -> Raydium pool. Anyone can call it; the caller pays the pool costs.
    pub fn migrate(ctx: Context<Migrate>, max_cost: u64) -> Result<()> { migrate::handler(ctx, max_cost) }

    /// After migration: tokens and pending profit go to the owner. Anyone can call it.
    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        let a = ctx.accounts;
        let c = &a.coin;
        require!(c.status == Status::Migrated, LaunchError::WrongStatus);
        let (key, bump) = (c.key(), c.vault_bump);
        let seeds: &[&[&[u8]]] = &[&[b"vault", key.as_ref(), &[bump]]];
        if a.position.tokens > 0 {
            associated_token::create_idempotent(CpiContext::new(
                a.associated_token_program.to_account_info(),
                associated_token::Create {
                    payer: a.payer.to_account_info(),
                    associated_token: a.owner_token.to_account_info(),
                    authority: a.owner.to_account_info(),
                    mint: a.mint.to_account_info(),
                    system_program: a.system_program.to_account_info(),
                    token_program: a.token_2022_program.to_account_info(),
                },
            ))?;
            token_2022::transfer_checked(
                CpiContext::new_with_signer(
                    a.token_2022_program.to_account_info(),
                    token_2022::TransferChecked {
                        from: a.vault_token.to_account_info(),
                        mint: a.mint.to_account_info(),
                        to: a.owner_token.to_account_info(),
                        authority: a.vault.to_account_info(),
                    },
                    seeds,
                ),
                a.position.tokens,
                6,
            )?;
        }
        let profit = a.position.profit();
        a.wallet_link.open_positions -= 1;
        emit!(Settled { coin: key, owner: a.position.owner, sol: profit, tokens: a.position.tokens });
        vault_pay(&a.vault, &a.owner, &a.system_program, key, bump, profit)
    }

    /// Failed, closed or never-migrated coin: locked SOL goes back to the owner. Anyone can call it.
    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        let t = now()?;
        let a = ctx.accounts;
        let c = &mut a.coin;
        let refundable = match c.status {
            Status::Failed | Status::Closed => true,
            Status::Open => t >= c.created_at + DURATION,
            Status::Completed => t >= c.completed_at + MIGRATE_GRACE,
            Status::Migrated => false,
        };
        require!(refundable, LaunchError::WrongStatus);
        if c.status != Status::Closed { c.status = Status::Failed; }
        let sol = a.position.locked();
        a.wallet_link.open_positions -= 1;
        emit!(Settled { coin: c.key(), owner: a.position.owner, sol, tokens: 0 });
        vault_pay(&a.vault, &a.owner, &a.system_program, c.key(), c.vault_bump, sol)
    }

    /// Dead coin, step 1: under 40/85 of the target and no new high for 30 minutes.
    pub fn announce_close(ctx: Context<AdminCoin>) -> Result<()> {
        let t = now()?;
        let c = &mut ctx.accounts.coin;
        c.require_open(t)?;
        require!(c.reserve < c.target / 85 * 40 && t >= c.high_at + DEAD_AFTER, LaunchError::NotDead);
        require!(c.close_at == 0, LaunchError::WrongStatus);
        c.close_at = t + CLOSE_NOTICE;
        emit!(CloseAnnounced { coin: c.key(), close_at: c.close_at });
        Ok(())
    }

    /// Dead coin, step 2: 5 minutes later, unless a new high cancelled it.
    pub fn finish_close(ctx: Context<AdminCoin>) -> Result<()> {
        let c = &mut ctx.accounts.coin;
        require!(c.status == Status::Open, LaunchError::WrongStatus);
        require!(c.close_at != 0 && now()? >= c.close_at, LaunchError::TooEarly);
        c.status = Status::Closed;
        emit!(CoinClosed { coin: c.key(), emergency: false, reason: "No activity".into() });
        Ok(())
    }

    /// Scams, illegal content, bugs. Any time before migration, with a public reason.
    pub fn emergency_close(ctx: Context<AdminCoin>, reason: String) -> Result<()> {
        require!(!reason.is_empty() && reason.len() <= 100, LaunchError::BadText);
        let c = &mut ctx.accounts.coin;
        require!(matches!(c.status, Status::Open | Status::Completed), LaunchError::WrongStatus);
        c.status = Status::Closed;
        emit!(CoinClosed { coin: c.key(), emergency: true, reason });
        Ok(())
    }
}

// ---------- helpers ----------

fn pay<'i>(from: &Signer<'i>, to: &AccountInfo<'i>, sys: &Program<'i, System>, amount: u64) -> Result<()> {
    if amount == 0 { return Ok(()); }
    system_program::transfer(
        CpiContext::new(sys.to_account_info(), Transfer { from: from.to_account_info(), to: to.clone() }), amount)
}

pub(crate) fn vault_pay<'i>(vault: &AccountInfo<'i>, to: &AccountInfo<'i>, sys: &Program<'i, System>,
    coin: Pubkey, bump: u8, amount: u64) -> Result<()> {
    if amount == 0 { return Ok(()); }
    system_program::transfer(
        CpiContext::new_with_signer(sys.to_account_info(), Transfer { from: vault.clone(), to: to.clone() },
            &[&[b"vault", coin.as_ref(), &[bump]]]), amount)
}

// ---------- state ----------

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct ConfigParams {
    /// Server key that co-signs links, launches and buys.
    pub approver: Pubkey,
    pub fee_wallet: Pubkey,
    /// Lamports a coin must collect to migrate.
    pub target: u64,
    /// Raydium CPMM fee tier account.
    pub amm_config: Pubkey,
    /// Seconds between migration and the pool opening, so everyone can claim first.
    pub open_delay: u32,
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub pending_admin: Pubkey,
    pub approver: Pubkey,
    pub fee_wallet: Pubkey,
    pub amm_config: Pubkey,
    pub target: u64,
    pub open_delay: u32,
}

impl Config {
    fn apply(&mut self, p: ConfigParams) -> Result<()> {
        require!((MIN_TARGET..=MAX_TARGET).contains(&p.target), LaunchError::BadConfig);
        require!(p.open_delay <= MAX_OPEN_DELAY, LaunchError::BadConfig);
        self.approver = p.approver;
        self.fee_wallet = p.fee_wallet;
        self.target = p.target;
        self.amm_config = p.amm_config;
        self.open_delay = p.open_delay;
        Ok(())
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum Status { Open, Completed, Migrated, Failed, Closed }

#[account]
#[derive(InitSpace)]
pub struct Coin {
    pub creator: Pubkey,
    pub status: Status,
    pub target: u64,
    /// Virtual reserve. Always equals the sum of `owed` over all positions.
    pub reserve: u64,
    pub tokens_sold: u64,
    pub created_at: i64,
    pub completed_at: i64,
    pub high: u64,
    pub high_at: i64,
    /// Non-zero while a dead-coin close is pending.
    pub close_at: i64,
    pub vault_bump: u8,
    pub mint: Pubkey,
    pub pool: Pubkey,
    #[max_len(32)]
    pub name: String,
    #[max_len(10)]
    pub symbol: String,
    #[max_len(200)]
    pub uri: String,
}

impl Coin {
    fn require_open(&self, t: i64) -> Result<()> {
        require!(self.status == Status::Open, LaunchError::WrongStatus);
        require!(t < self.created_at + DURATION, LaunchError::Expired);
        require!(self.close_at == 0 || t < self.close_at, LaunchError::Expired);
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub owner: Pubkey,
    pub coin: Pubkey,
    pub tokens: u64,
    /// SOL spent minus SOL received. Positive: locked in the vault. Negative: pending profit.
    pub owed: i64,
}

impl Position {
    fn locked(&self) -> u64 { self.owed.max(0) as u64 }
    fn profit(&self) -> u64 { (-self.owed).max(0) as u64 }
}

#[account]
#[derive(InitSpace)]
pub struct XLink { pub wallet: Pubkey }

#[account]
#[derive(InitSpace)]
pub struct WalletLink { pub x_code: [u8; 32], pub linked_at: i64, pub open_positions: u32 }

// ---------- accounts ----------

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(constraint = program.programdata_address()? == Some(program_data.key()))]
    pub program: Program<'info, program::Launchpad>,
    #[account(constraint = program_data.upgrade_authority_address == Some(admin.key()) @ LaunchError::NotAllowed)]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump, has_one = admin @ LaunchError::NotAllowed)]
    pub config: Account<'info, Config>,
}

#[derive(Accounts)]
pub struct AcceptAdmin<'info> {
    pub pending_admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump, has_one = pending_admin @ LaunchError::NotAllowed)]
    pub config: Account<'info, Config>,
}

#[derive(Accounts)]
pub struct AdminCoin<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump, has_one = admin @ LaunchError::NotAllowed)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub coin: Account<'info, Coin>,
}

#[derive(Accounts)]
#[instruction(x_code: [u8; 32])]
pub struct LinkX<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,
    pub approver: Signer<'info>,
    #[account(seeds = [b"config"], bump, has_one = approver @ LaunchError::NotAllowed)]
    pub config: Account<'info, Config>,
    #[account(init, payer = wallet, space = 8 + XLink::INIT_SPACE, seeds = [b"x", x_code.as_ref()], bump)]
    pub x_link: Account<'info, XLink>,
    #[account(init, payer = wallet, space = 8 + WalletLink::INIT_SPACE, seeds = [b"wallet", wallet.key().as_ref()], bump)]
    pub wallet_link: Account<'info, WalletLink>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UnlinkX<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,
    #[account(mut, close = wallet, seeds = [b"wallet", wallet.key().as_ref()], bump)]
    pub wallet_link: Account<'info, WalletLink>,
    #[account(mut, close = wallet, seeds = [b"x", wallet_link.x_code.as_ref()], bump)]
    pub x_link: Account<'info, XLink>,
}

#[derive(Accounts)]
#[instruction(nonce: u64)]
pub struct CreateCoin<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    pub approver: Signer<'info>,
    #[account(seeds = [b"config"], bump, has_one = approver @ LaunchError::NotAllowed)]
    pub config: Account<'info, Config>,
    #[account(seeds = [b"wallet", creator.key().as_ref()], bump)]
    pub wallet_link: Account<'info, WalletLink>,
    #[account(init, payer = creator, space = 8 + Coin::INIT_SPACE,
        seeds = [b"coin", creator.key().as_ref(), &nonce.to_le_bytes()], bump)]
    pub coin: Box<Account<'info, Coin>>,
    /// CHECK: PDA that only ever holds lamports
    #[account(mut, seeds = [b"vault", coin.key().as_ref()], bump)]
    pub vault: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Buy<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    pub approver: Signer<'info>,
    #[account(seeds = [b"config"], bump, has_one = approver @ LaunchError::NotAllowed, has_one = fee_wallet)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [b"wallet", owner.key().as_ref()], bump)]
    pub wallet_link: Account<'info, WalletLink>,
    #[account(mut)]
    pub coin: Box<Account<'info, Coin>>,
    /// CHECK: PDA that only ever holds lamports
    #[account(mut, seeds = [b"vault", coin.key().as_ref()], bump = coin.vault_bump)]
    pub vault: UncheckedAccount<'info>,
    #[account(init_if_needed, payer = owner, space = 8 + Position::INIT_SPACE,
        seeds = [b"position", coin.key().as_ref(), owner.key().as_ref()], bump)]
    pub position: Account<'info, Position>,
    /// CHECK: address checked against config
    #[account(mut)]
    pub fee_wallet: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Sell<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump, has_one = fee_wallet)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub coin: Box<Account<'info, Coin>>,
    /// CHECK: PDA that only ever holds lamports
    #[account(mut, seeds = [b"vault", coin.key().as_ref()], bump = coin.vault_bump)]
    pub vault: UncheckedAccount<'info>,
    #[account(mut, seeds = [b"position", coin.key().as_ref(), owner.key().as_ref()], bump)]
    pub position: Account<'info, Position>,
    /// CHECK: address checked against config
    #[account(mut)]
    pub fee_wallet: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: must be the position's owner
    #[account(mut, address = position.owner)]
    pub owner: UncheckedAccount<'info>,
    #[account(has_one = mint)]
    pub coin: Box<Account<'info, Coin>>,
    /// CHECK: PDA that only ever holds lamports
    #[account(mut, seeds = [b"vault", coin.key().as_ref()], bump = coin.vault_bump)]
    pub vault: UncheckedAccount<'info>,
    #[account(mut, close = owner, has_one = coin, seeds = [b"position", coin.key().as_ref(), owner.key().as_ref()], bump)]
    pub position: Account<'info, Position>,
    #[account(mut, seeds = [b"wallet", owner.key().as_ref()], bump)]
    pub wallet_link: Account<'info, WalletLink>,
    /// CHECK: checked by has_one
    pub mint: UncheckedAccount<'info>,
    /// CHECK: checked by the token program through the vault's signature
    #[account(mut)]
    pub vault_token: UncheckedAccount<'info>,
    /// CHECK: the associated token program enforces the address
    #[account(mut)]
    pub owner_token: UncheckedAccount<'info>,
    pub token_2022_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Refund<'info> {
    /// CHECK: must be the position's owner
    #[account(mut, address = position.owner)]
    pub owner: UncheckedAccount<'info>,
    #[account(mut)]
    pub coin: Box<Account<'info, Coin>>,
    /// CHECK: PDA that only ever holds lamports
    #[account(mut, seeds = [b"vault", coin.key().as_ref()], bump = coin.vault_bump)]
    pub vault: UncheckedAccount<'info>,
    #[account(mut, close = owner, has_one = coin, seeds = [b"position", coin.key().as_ref(), owner.key().as_ref()], bump)]
    pub position: Account<'info, Position>,
    #[account(mut, seeds = [b"wallet", owner.key().as_ref()], bump)]
    pub wallet_link: Account<'info, WalletLink>,
    pub system_program: Program<'info, System>,
}

// ---------- events & errors ----------

#[event] pub struct CoinCreated { pub coin: Pubkey, pub target: u64 }
#[event] pub struct Trade { pub coin: Pubkey, pub owner: Pubkey, pub buy: bool, pub sol: u64, pub tokens: u64, pub reserve: u64 }
#[event] pub struct Migrated { pub coin: Pubkey, pub mint: Pubkey, pub pool: Pubkey }
#[event] pub struct Settled { pub coin: Pubkey, pub owner: Pubkey, pub sol: u64, pub tokens: u64 }
#[event] pub struct CloseAnnounced { pub coin: Pubkey, pub close_at: i64 }
#[event] pub struct CoinClosed { pub coin: Pubkey, pub emergency: bool, pub reason: String }

#[error_code]
pub enum LaunchError {
    #[msg("Not allowed")] NotAllowed,
    #[msg("Bad config value")] BadConfig,
    #[msg("Text is empty or too long")] BadText,
    #[msg("The coin is not in the right state for this")] WrongStatus,
    #[msg("Trading has ended for this coin")] Expired,
    #[msg("Amount too small or more than you hold")] TooSmall,
    #[msg("Price moved, try again")] Slippage,
    #[msg("Max bag is 2.5% per X account")] BagTooBig,
    #[msg("This wallet still has open positions")] OpenPositions,
    #[msg("Too early")] TooEarly,
    #[msg("The coin is still active")] NotDead,
    #[msg("Migration cost more than max_cost")] CostTooHigh,
    #[msg("Math error")] Math,
}
