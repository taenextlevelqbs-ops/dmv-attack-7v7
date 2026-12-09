import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.DMV_DOCKER_BUILD === "1" && { output: "standalone" }),
};

export default nextConfig;
