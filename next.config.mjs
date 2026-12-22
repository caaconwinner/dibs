export default {
  serverExternalPackages: ['@coral-xyz/anchor', '@solana/web3.js', '@solana/spl-token'],
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' } ] }];
  },
};
