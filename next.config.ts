import type { NextConfig } from "next";

const embedOrigins = (process.env.EMBED_ALLOWED_ORIGINS ?? "https://www.mmkind.com.my,https://mmkind.com.my")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .join(" ");

const nextConfig: NextConfig = {
  // Lets test builds use a separate folder (NEXT_DIST_DIR=.next-test) without breaking a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async headers() {
    return [
      // Only the storefront may frame the chat.
      { source: "/embed", headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${embedOrigins}` }] },
      { source: "/((?!embed).*)", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      { source: "/widget.js", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
    ];
  },
};

export default nextConfig;
