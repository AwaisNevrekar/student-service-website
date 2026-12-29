import type { NextConfig } from "next";

const permissionsPolicy = [
  "accelerometer",
  "autoplay",
  "camera",
  "display-capture",
  "encrypted-media",
  "fullscreen",
  "geolocation",
  "gyroscope",
  "magnetometer",
  "microphone",
  "midi",
  "payment",
  "picture-in-picture",
  "publickey-credentials-get",
  "screen-wake-lock",
  "usb",
  "xr-spatial-tracking",
]
  .map((feature) => `${feature}=()`)
  .join(", ");

/** The Content-Security-Policy of pages is not here: it needs a new nonce per request, so proxy.ts sets it. */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: permissionsPolicy },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/** For the folders that proxy.ts leaves out: a wrong address there answers with an error page. */
const filesPolicy = [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }];

const config: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // No page uses next/image. This closes /_next/image, which would otherwise resize pictures for anyone who asks.
  images: { unoptimized: true },
  // With experimental.agentUpgrade: stops `next dev` from writing its own instructions into AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Next buffers each body for proxy.ts before a handler sees it. A little over the API's own 64 KB
    // limit, so an oversized body still arrives large enough for route() to answer 413.
    proxyClientMaxBodySize: "128kb",
  },
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    { source: "/textures/:path*", headers: filesPolicy },
    { source: "/fonts/:path*", headers: filesPolicy },
  ],
};

export default config;
