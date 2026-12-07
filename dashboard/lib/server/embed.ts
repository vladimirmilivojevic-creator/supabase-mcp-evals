import "server-only";
import path from "node:path";
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

// The same gte-small model the Edge Runtime ships, quantised here to keep cold starts short
// (it ranks the stored full-precision document embeddings the same way). The build downloads it
// into ./models; the Hub is only a fallback.
env.localModelPath = path.join(process.cwd(), "models");
if (process.env.VERCEL) env.cacheDir = "/tmp/transformers-cache";

let extractor: Promise<FeatureExtractionPipeline> | null = null;

export async function embed(text: string): Promise<number[]> {
  extractor ??= pipeline("feature-extraction", "Supabase/gte-small", { dtype: "q8" });
  const output = await (await extractor)(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}
