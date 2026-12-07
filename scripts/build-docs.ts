// Builds supabase/seed/docs.sql: chunks every page in docs-corpus/ and embeds it with gte-small,
// the same model the Edge Function uses at query time (mean pooling, normalised, 384 dims).
// Run: npm run docs:build

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "@huggingface/transformers";
import { chunkMarkdown, embeddingInput, toSeedSql } from "./chunk-docs.ts";

const CORPUS_DIR = "docs-corpus";
const OUTPUT = "supabase/seed/docs.sql";
const BASE_URL = "https://github.com/vladimirmilivojevic-creator/supabase-mcp-evals/blob/main/docs-corpus";

const files = readdirSync(CORPUS_DIR)
  .filter((name) => name.endsWith(".md"))
  .sort();
const chunks = files.flatMap((name) =>
  chunkMarkdown(name.replace(/\.md$/, ""), readFileSync(join(CORPUS_DIR, name), "utf-8"), BASE_URL),
);

const extract = await pipeline("feature-extraction", "Supabase/gte-small", { dtype: "fp32" });
const embeddings: number[][] = [];
for (const chunk of chunks) {
  const output = await extract(embeddingInput(chunk), { pooling: "mean", normalize: true });
  embeddings.push(Array.from(output.data as Float32Array));
}

writeFileSync(OUTPUT, toSeedSql(chunks, embeddings), "utf-8");
console.log(`${chunks.length} chunks from ${files.length} pages -> ${OUTPUT} (${embeddings[0].length} dims)`);
