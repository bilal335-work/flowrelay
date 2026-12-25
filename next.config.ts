import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  webpack: (config, { dev }) => {
    if (dev) {
      const prevIgnored = config.watchOptions?.ignored;
      const existing = Array.isArray(prevIgnored)
        ? prevIgnored.filter((x): x is string => typeof x === "string" && x.length > 0)
        : typeof prevIgnored === "string" && prevIgnored.length > 0
          ? [prevIgnored]
          : [];
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          ...existing,
          "**/prisma/*.db*",
          "**/prisma/*.sqlite*",
          "**/*.db-wal",
          "**/*.db-shm",
          "**/*.db-journal",
        ],
      };
    }
    return config;
  },
};

export default nextConfig;
