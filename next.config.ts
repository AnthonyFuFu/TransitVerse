import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 產生只包含執行所需檔案的 .next/standalone，供 Dockerfile 建置精簡的正式 Image
  output: "standalone",
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
