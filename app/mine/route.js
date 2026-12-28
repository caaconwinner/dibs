// the old address of the wallet page
export const GET = req => Response.redirect(new URL('/wallet', req.url), 308);
