import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  ...(process.env.DMV_DOCKER_BUILD === "1" && { output: "standalone" }),
};

export default nextConfig;
