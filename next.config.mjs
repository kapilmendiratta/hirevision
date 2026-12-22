const headers = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Robots-Tag', value: 'noindex' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' }
];

export default {
  poweredByHeader: false,
  serverExternalPackages: ['mammoth', 'unpdf'],
  // Vercel accepts requests up to 4.5 MB, so files are limited to 4 MB in lib/files.js.
  experimental: { serverActions: { bodySizeLimit: '4.4mb' } },
  headers: async () => [{ source: '/:path*', headers }]
};
