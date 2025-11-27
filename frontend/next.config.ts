import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin output tracing to this frontend to prevent workspace root mis-detection
  outputFileTracingRoot: __dirname,
  // Use an alternate distDir when NEXT_DEV_ALT is set to avoid dev lock conflicts
  distDir: process.env.NEXT_DEV_ALT ? ".next-dev-alt" : ".next",
};

export default nextConfig;
