// Downloads the gte-small embedding model into ./models at build time, so the deployed
// function reads it from disk instead of fetching it from the Hugging Face Hub on a cold start.

import { existsSync } from "node:fs";
import { env, pipeline } from "@huggingface/transformers";

const dir = new URL("../models/", import.meta.url);
if (existsSync(new URL("Supabase/gte-small/onnx/model_quantized.onnx", dir))) {
  console.log("fetch-model: gte-small already present");
  process.exit(0);
}

env.cacheDir = dir.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const extract = await pipeline("feature-extraction", "Supabase/gte-small", { dtype: "q8" });
const probe = await extract("hello", { pooling: "mean", normalize: true });
console.log(`fetch-model: gte-small ready (${probe.data.length} dimensions)`);
