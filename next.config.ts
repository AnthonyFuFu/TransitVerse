import type { NextConfig } from "next";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
const isUserOrOrgSite = repoName.endsWith(".github.io");

const basePath =
  isGitHubPages && repoName && !isUserOrOrgSite
    ? `/${repoName}`
    : "";

const nextConfig: NextConfig = {
  output: isGitHubPages ? "export" : "standalone",

  trailingSlash: true,
  basePath,

  images: {
    unoptimized: true,
  },

  experimental: {
    agentFeedback: true,
  },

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
