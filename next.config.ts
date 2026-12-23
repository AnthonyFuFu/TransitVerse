import type { NextConfig } from "next";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
const isUserOrOrgSite = repoName.endsWith(".github.io");

// 一般 GitHub 專案網址為 username.github.io/repo-name/
// username.github.io 本身則不需要 repo 子路徑
const basePath =
  isGitHubPages && repoName && !isUserOrOrgSite
    ? `/${repoName}`
    : "";

const nextConfig: NextConfig = {
  // 本機／自架環境使用 standalone；
  // GitHub Pages 使用純靜態輸出，檔案會產生在 out/
  output: isGitHubPages ? "export" : "standalone",

  // 靜態網站使用 /about/index.html 這種路徑格式
  trailingSlash: true,

  // GitHub Pages 專案網站需要 repo 子路徑
  basePath,

  // GitHub Pages 沒有 Next.js Image Optimization 伺服器
  images: {
    unoptimized: true,
  },

  experimental: {
    agentFeedback: true,
  },

  // Cache Components 和 Partial Prefetching
  // 不支援 Next.js 靜態輸出，所以只在非 GitHub Pages 時啟用
  ...(!isGitHubPages && {
    cacheComponents: true,
    partialPrefetching: true,
  }),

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
