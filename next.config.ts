import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["10.156.202.199", "localhost", "127.0.0.1"],
  serverExternalPackages: ["mysql2", "iconv-lite"],
  compress: true,
};

export default nextConfig;
