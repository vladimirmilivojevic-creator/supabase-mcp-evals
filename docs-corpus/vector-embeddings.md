# Vector embeddings with pgvector

Supabase stores embeddings in Postgres with the `pgvector` extension, so similarity search can be joined, filtered and protected by RLS like any other query.

## Enabling pgvector

Run `create extension if not exists vector with schema extensions;` and add a column such as `embedding extensions.vector(384)`. The number in parentheses is the embedding dimension and must match the model.

## Generating embeddings in Edge Functions

The Edge Runtime ships the `gte-small` model, which produces 384-dimensional embeddings without any API key. Create a session once with `new Supabase.ai.Session('gte-small')` and call `session.run(text, { mean_pool: true, normalize: true })`. Normalised vectors have length 1.

## Distance operators

pgvector has three main operators: `<->` for Euclidean (L2) distance, `<#>` for negative inner product and `<=>` for cosine distance. For normalised vectors, inner product and cosine give the same ranking, and `<#>` is the cheapest to compute. Similarity is `-(a <#> b)`.

## Indexes

An HNSW index (`using hnsw (embedding vector_ip_ops)`) gives fast approximate search and can be created on an empty table. IVFFlat indexes build faster but need data before creation because they cluster existing rows into lists. The operator class must match the operator used in queries.

## Chunking documents

Split long documents into chunks before embedding them. Chunking by heading keeps each chunk about one topic and lets search results cite the exact section. Store the page title and section next to the text so an agent can quote its source.
