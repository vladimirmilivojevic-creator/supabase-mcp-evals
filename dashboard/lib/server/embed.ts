import "server-only";
import path from "node:path";
import type { FeatureExtractionPipeline } from "@huggingface/transformers";

// The same gte-small model the Edge Runtime ships, quantised here to keep cold starts short
// (it ranks the stored full-precision document embeddings the same way). The build downloads it
// into ./models; the Hub is only a fallback. Loaded lazily: only search_docs needs it.
let extractor: Promise<FeatureExtractionPipeline> | null = null;

async function load(): Promise<FeatureExtractionPipeline> {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.localModelPath = path.join(process.cwd(), "models");
  if (process.env.VERCEL) env.cacheDir = "/tmp/transformers-cache";
  return pipeline("feature-extraction", "Supabase/gte-small", { dtype: "q8" });
}

export async function embed(text: string): Promise<number[]> {
  extractor ??= load().catch((error: unknown) => {
    extractor = null;
    throw error;
  });
  const output = await (await extractor)(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}
