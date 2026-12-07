import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output only for the Docker image; Vercel and `next start` use the default.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Native and model-loading packages stay as plain node_modules in the server bundle.
  // The repository root has its own lockfile; trace and bundle from this app's folder.
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "pg"],
  // transformers.js loads onnxruntime-node with a runtime require, which tracing cannot see.
  // Only the linux x64 binary is included: that is what Vercel runs.
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./models/**/*",
      "./node_modules/onnxruntime-node/package.json",
      "./node_modules/onnxruntime-node/dist/**/*",
      "./node_modules/onnxruntime-node/lib/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/**/*",
      "./node_modules/onnxruntime-common/package.json",
      "./node_modules/onnxruntime-common/dist/**/*",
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
