-- Docs exposed to agents as structured chunks with gte-small embeddings (384 dimensions).

create extension if not exists vector with schema extensions;

create table public.doc_chunks (
  id bigint generated always as identity primary key,
  page_slug text not null,
  page_title text not null,
  section text not null,
  url text not null,
  content text not null,
  token_count int not null,
  checksum text not null unique,
  embedding extensions.vector(384) not null
);
comment on table public.doc_chunks is 'Documentation split by heading. Public, read-only. Search it with search_docs.';

-- Embeddings are normalised, so inner product ranks the same as cosine similarity.
create index doc_chunks_embedding_idx on public.doc_chunks
  using hnsw (embedding extensions.vector_ip_ops);

alter table public.doc_chunks enable row level security;

create policy "docs are public" on public.doc_chunks
  for select to anon, authenticated using (true);

revoke all on public.doc_chunks from anon, authenticated;
grant select on public.doc_chunks to anon, authenticated;

create function public.match_doc_chunks(query_embedding extensions.vector(384), match_count int default 5)
returns table (
  id bigint,
  page_slug text,
  page_title text,
  section text,
  url text,
  content text,
  similarity float
)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id, c.page_slug, c.page_title, c.section, c.url, c.content,
         -(c.embedding operator(extensions.<#>) query_embedding) as similarity
  from public.doc_chunks c
  order by c.embedding operator(extensions.<#>) query_embedding
  limit least(greatest(match_count, 1), 10);
$$;

grant execute on function public.match_doc_chunks(extensions.vector, int) to anon, authenticated;
