const createNextIntlPlugin = require("next-intl/plugin");
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  async redirects() {
    return [
      {
        // The old address forwards to cronoborder.com, keeping the page and query. Two paths stay put:
        // /api (app versions before the rename send feedback here, and Android won't follow a redirect on a POST)
        // and /sw.js (browsers refuse a redirected service worker, which would break alerts set on the old address).
        source: "/:path((?!api/|sw\\.js$).*)",
        has: [{ type: "host", value: "border-pulse.vercel.app" }],
        destination: "https://cronoborder.com/:path",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/:path*`,
      },
    ];
  },
};

module.exports = withNextIntl(nextConfig);
