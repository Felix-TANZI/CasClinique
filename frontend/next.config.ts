import type { NextConfig } from "next";

const configuration: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false, // Le badge de développement couvre la navigation sur mobile.
  reactStrictMode: true,
  images: { unoptimized: true },
  turbopack: { root: __dirname },
  async headers() {
    return [
      {
        source: "/:chemin*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default configuration;
