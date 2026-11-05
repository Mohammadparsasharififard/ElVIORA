import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false
    };

    if (!isServer) {
      config.resolve.alias.konva = path.resolve(
        __dirname,
        "node_modules/konva/lib/index.js"
      );
    }

    return config;
  }
};

export default nextConfig;

