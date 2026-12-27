import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  reactStrictMode: true,
  output: "standalone",
  // Monorepo layout: repo root has an empty lockfile; keep Next rooted on frontend/.
  outputFileTracingRoot: projectRoot,
  turbopack: {
    root: projectRoot,
  },
  headers: async () => [
    {
      source: "/build-info.json",
      headers: [
        {
          key: "Cache-Control",
          value: "no-cache, no-store, must-revalidate",
        },
      ],
    },
  ],
  redirects: async () => [
    { source: "/global-markets", destination: "/wealth/global-markets", permanent: true },
    { source: "/global-markets/:asset(gold|silver|usd-bdt)", destination: "/wealth/global-markets?market=:asset", permanent: true },
    { source: "/wealth/calendar", destination: "/wealth/snapshot", permanent: true },
    { source: "/wealth/compare/inflation-impact", destination: "/wealth/tools/fdr", permanent: true },
    { source: "/wealth/compare/:slug(save-vs-spend|fdr-vs-stocks)", destination: "/tools/invest", permanent: true },
    { source: "/wealth/compare/loan-prepayment-vs-investing", destination: "/wealth/tools/emi", permanent: true },
    {
      source: "/dashboard",
      destination: "/",
      permanent: true,
    },
  ],
};

export default nextConfig;

