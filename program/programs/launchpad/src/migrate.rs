//! Creates the real token and a Raydium CPMM pool in one transaction, then burns the LP.
//! The mint does not exist before this instruction, so nobody can open the pool first.
use super::*;
use anchor_lang::solana_program::{
    instruction::{AccountMeta, Instruction}, program::invoke_signed,
};
use anchor_spl::token_2022::spl_token_2022::{
    extension::ExtensionType, instruction::AuthorityType, state::Mint as Mint22,
};
use anchor_spl::token_2022_extensions as ext;

pub mod raydium {
    use super::*;
    // not declare_id!: that would put this address into our IDL
    pub const ID: Pubkey = pubkey!("CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C");
    pub const FEE_ACCOUNT: Pubkey = pubkey!("DNXgeM9EiiaAbaWvwjHj9fQQLAX5ZsfHyvmYUNRAdNC8");
    pub const INITIALIZE: [u8; 8] = [175, 175, 109, 31, 13, 152, 155, 237];
}
pub const WSOL: Pubkey = pubkey!("So11111111111111111111111111111111111111112");

#[derive(Accounts)]
pub struct Migrate<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [b"config"], bump, has_one = amm_config)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub coin: Box<Account<'info, Coin>>,
    /// CHECK: PDA that only ever holds lamports
    #[account(mut, seeds = [b"vault", coin.key().as_ref()], bump = coin.vault_bump)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: created here
    #[account(mut, seeds = [b"mint", coin.key().as_ref()], bump)]
    pub mint: UncheckedAccount<'info>,
    /// CHECK: fixed address
    #[account(address = WSOL)]
    pub wsol_mint: UncheckedAccount<'info>,
    /// CHECK: created here, address enforced by the associated token program
    #[account(mut)]
    pub vault_token: UncheckedAccount<'info>,
    /// CHECK: created here, address enforced by the associated token program
    #[account(mut)]
    pub vault_wsol: UncheckedAccount<'info>,
    /// CHECK: checked against config
    pub amm_config: UncheckedAccount<'info>,
    /// CHECK: checked by Raydium
    pub pool_authority: UncheckedAccount<'info>,
    /// CHECK: checked here, so the real pool address is what gets recorded
    #[account(mut, seeds = [b"pool", amm_config.key().as_ref(),
        mint.key().min(WSOL).as_ref(), mint.key().max(WSOL).as_ref()], bump, seeds::program = raydium::ID)]
    pub pool: UncheckedAccount<'info>,
    /// CHECK: checked by Raydium
    #[account(mut)]
    pub lp_mint: UncheckedAccount<'info>,
    /// CHECK: checked by Raydium
    #[account(mut)]
    pub vault_lp: UncheckedAccount<'info>,
    /// CHECK: checked by Raydium
    #[account(mut)]
    pub pool_vault_0: UncheckedAccount<'info>,
    /// CHECK: checked by Raydium
    #[account(mut)]
    pub pool_vault_1: UncheckedAccount<'info>,
    /// CHECK: fixed address
    #[account(mut, address = raydium::FEE_ACCOUNT)]
    pub raydium_fee: UncheckedAccount<'info>,
    /// CHECK: checked by Raydium
    #[account(mut)]
    pub observation: UncheckedAccount<'info>,
    /// CHECK: fixed address
    #[account(address = raydium::ID)]
    pub raydium_program: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub token_2022_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn handler(ctx: Context<Migrate>, max_cost: u64) -> Result<()> {
    let t = now()?;
    let mint_bump = ctx.bumps.mint;
    let a = ctx.accounts;
    require!(a.coin.status == Status::Completed, LaunchError::WrongStatus);
    require!(t < a.coin.completed_at + MIGRATE_GRACE, LaunchError::Expired);
    let coin = a.coin.key();
    let vb = [a.coin.vault_bump];
    let vault_seeds: &[&[u8]] = &[b"vault", coin.as_ref(), &vb];

    // What must stay behind: everyone's pending profit.
    let keep = a.vault.lamports().checked_sub(a.coin.reserve).ok_or(LaunchError::Math)?;
    pay(&a.payer, &a.vault, &a.system_program, max_cost)?;

    create_mint(a, vault_seeds, &[b"mint", coin.as_ref(), &[mint_bump]])?;
    ata(a, &a.vault_token, &a.mint, &a.token_2022_program.to_account_info(), vault_seeds)?;
    ata(a, &a.vault_wsol, &a.wsol_mint, &a.token_program.to_account_info(), vault_seeds)?;

    token_2022::mint_to(CpiContext::new_with_signer(a.token_2022_program.to_account_info(),
        token_2022::MintTo { mint: a.mint.to_account_info(), to: a.vault_token.to_account_info(),
            authority: a.vault.to_account_info() }, &[vault_seeds]), SUPPLY)?;
    token_2022::set_authority(CpiContext::new_with_signer(a.token_2022_program.to_account_info(),
        token_2022::SetAuthority { current_authority: a.vault.to_account_info(),
            account_or_mint: a.mint.to_account_info() }, &[vault_seeds]), AuthorityType::MintTokens, None)?;

    vault_pay(&a.vault, &a.vault_wsol, &a.system_program, coin, vb[0], a.coin.reserve)?;
    token::sync_native(CpiContext::new(a.token_program.to_account_info(),
        token::SyncNative { account: a.vault_wsol.to_account_info() }))?;

    create_pool(a, vault_seeds, t as u64 + a.config.open_delay as u64)?;

    // Burn all LP so the liquidity can never be pulled.
    let lp = token::accessor::amount(&a.vault_lp)?;
    token::burn(CpiContext::new_with_signer(a.token_program.to_account_info(),
        token::Burn { mint: a.lp_mint.to_account_info(), from: a.vault_lp.to_account_info(),
            authority: a.vault.to_account_info() }, &[vault_seeds]), lp)?;
    for acc in [&a.vault_lp, &a.vault_wsol] {
        token::close_account(CpiContext::new_with_signer(a.token_program.to_account_info(),
            token::CloseAccount { account: acc.to_account_info(), destination: a.vault.to_account_info(),
                authority: a.vault.to_account_info() }, &[vault_seeds]))?;
    }

    // Unused cost money goes back to the caller; holders' profit must be untouched.
    let change = a.vault.lamports().checked_sub(keep).ok_or(LaunchError::CostTooHigh)?;
    vault_pay(&a.vault, &a.payer.to_account_info(), &a.system_program, coin, vb[0], change)?;

    a.coin.status = Status::Migrated;
    a.coin.mint = a.mint.key();
    a.coin.pool = a.pool.key();
    emit!(Migrated { coin, mint: a.coin.mint, pool: a.coin.pool });
    Ok(())
}

#[inline(never)]
fn create_mint(a: &Migrate, vault_seeds: &[&[u8]], mint_seeds: &[&[u8]]) -> Result<()> {
    let c = &a.coin;
    let base = ExtensionType::try_calculate_account_len::<Mint22>(&[ExtensionType::MetadataPointer])?;
    let meta = 4 + 32 + 32 + 4 + c.name.len() + 4 + c.symbol.len() + 4 + c.uri.len() + 4;
    let need = Rent::get()?.minimum_balance(base + meta);
    let sys = a.system_program.to_account_info();
    // Someone may have sent lamports to this address in advance, so do not use create_account.
    let have = a.mint.lamports();
    if have < need {
        vault_pay(&a.vault, &a.mint, &a.system_program, c.key(), c.vault_bump, need - have)?;
    }
    system_program::allocate(CpiContext::new_with_signer(sys.clone(),
        system_program::Allocate { account_to_allocate: a.mint.to_account_info() }, &[mint_seeds]), base as u64)?;
    system_program::assign(CpiContext::new_with_signer(sys,
        system_program::Assign { account_to_assign: a.mint.to_account_info() }, &[mint_seeds]), &token_2022::ID)?;
    let tp = a.token_2022_program.to_account_info();
    ext::metadata_pointer_initialize(CpiContext::new(tp.clone(),
        ext::MetadataPointerInitialize { token_program_id: tp.clone(), mint: a.mint.to_account_info() }),
        None, Some(a.mint.key()))?;
    token_2022::initialize_mint2(CpiContext::new(tp.clone(),
        token_2022::InitializeMint2 { mint: a.mint.to_account_info() }), 6, &a.vault.key(), None)?;
    ext::token_metadata_initialize(CpiContext::new_with_signer(tp.clone(),
        ext::TokenMetadataInitialize { program_id: tp, metadata: a.mint.to_account_info(),
            update_authority: a.vault.to_account_info(), mint_authority: a.vault.to_account_info(),
            mint: a.mint.to_account_info() }, &[vault_seeds]),
        c.name.clone(), c.symbol.clone(), c.uri.clone())
}

#[inline(never)]
fn ata<'i>(a: &Migrate<'i>, account: &AccountInfo<'i>, mint: &AccountInfo<'i>, tp: &AccountInfo<'i>,
    vault_seeds: &[&[u8]]) -> Result<()> {
    associated_token::create_idempotent(CpiContext::new_with_signer(a.associated_token_program.to_account_info(),
        associated_token::Create { payer: a.vault.to_account_info(), associated_token: account.clone(),
            authority: a.vault.to_account_info(), mint: mint.clone(),
            system_program: a.system_program.to_account_info(), token_program: tp.clone() }, &[vault_seeds]))
}

#[inline(never)]
fn create_pool(a: &Migrate, vault_seeds: &[&[u8]], open_time: u64) -> Result<()> {
    let sol = a.coin.reserve;
    let tokens = SUPPLY - a.coin.tokens_sold;
    let t22 = a.token_2022_program.to_account_info();
    let tok = a.token_program.to_account_info();
    let wsol = (a.wsol_mint.to_account_info(), a.vault_wsol.to_account_info(), tok.clone(), sol);
    let coin = (a.mint.to_account_info(), a.vault_token.to_account_info(), t22, tokens);
    let (x, y) = if a.mint.key() < WSOL { (coin, wsol) } else { (wsol, coin) };
    let mut data = raydium::INITIALIZE.to_vec();
    data.extend_from_slice(&x.3.to_le_bytes());
    data.extend_from_slice(&y.3.to_le_bytes());
    data.extend_from_slice(&open_time.to_le_bytes());
    // (account, writable)
    let infos = [
        (a.vault.to_account_info(), true),
        (a.amm_config.to_account_info(), false),
        (a.pool_authority.to_account_info(), false),
        (a.pool.to_account_info(), true),
        (x.0, false),
        (y.0, false),
        (a.lp_mint.to_account_info(), true),
        (x.1, true),
        (y.1, true),
        (a.vault_lp.to_account_info(), true),
        (a.pool_vault_0.to_account_info(), true),
        (a.pool_vault_1.to_account_info(), true),
        (a.raydium_fee.to_account_info(), true),
        (a.observation.to_account_info(), true),
        (tok, false),
        (x.2, false),
        (y.2, false),
        (a.associated_token_program.to_account_info(), false),
        (a.system_program.to_account_info(), false),
        (a.rent.to_account_info(), false),
    ];
    let accounts = infos.iter().enumerate()
        .map(|(i, (k, w))| AccountMeta { pubkey: *k.key, is_signer: i == 0, is_writable: *w }).collect();
    let infos: Vec<AccountInfo> = infos.into_iter().map(|p| p.0).collect();
    invoke_signed(&Instruction { program_id: raydium::ID, accounts, data }, &infos, &[vault_seeds])?;
    Ok(())
}
