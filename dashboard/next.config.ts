import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output only for the Docker image; Vercel and `next start` use the default.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Native and model-loading packages stay as plain node_modules in the server bundle.
  // The repository root has its own lockfile; trace and bundle from this app's folder.
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "pg"],
  outputFileTracingIncludes: {
    "/api/mcp": [
      "./models/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/**/*",
      "./node_modules/onnxruntime-node/dist/**/*",
      "./node_modules/onnxruntime-common/dist/**/*",
    ],
  },
  outputFileTracingExcludes: {
    "*": [
      "./node_modules/onnxruntime-node/bin/napi-v6/{darwin,win32}/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**/*",
    ],
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
