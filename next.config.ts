import type { NextConfig } from "next";

// The backend URL and publishable key are inlined into the browser bundle at build time
// (aws-amplify skill: backend-page-with-login.md, step 4). `local run` and every Amplify
// Gen 3 deployment set both. The publishable key only grants `anon` (or the signed-in
// user's role), so row level security still protects every row. Nothing that bypasses RLS
// is ever put here.
const nextConfig: NextConfig = {
  devIndicators: false,
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Invite codes travel in /join/<code> URLs: never leak them to other sites via Referer.
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
