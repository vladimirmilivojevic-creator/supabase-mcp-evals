# Dashboard image (Next.js standalone output). Build from the repository root:
#   docker build -f dashboard/Dockerfile .
# NEXT_PUBLIC_* values are inlined at build time; DATABASE_URL is read at run time.
FROM node:22-slim AS build
WORKDIR /app
COPY supabase/functions/_shared ./supabase/functions/_shared
COPY supabase/compat ./supabase/compat
COPY supabase/migrations ./supabase/migrations
COPY supabase/seed.sql ./supabase/seed.sql
COPY supabase/seed ./supabase/seed
COPY dashboard/package.json dashboard/package-lock.json ./dashboard/
COPY dashboard/scripts ./dashboard/scripts
WORKDIR /app/dashboard
RUN npm ci
COPY dashboard ./
ARG NEXT_PUBLIC_SUPABASE_URL=""
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=""
ENV NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/dashboard/.next/standalone ./
COPY --from=build /app/dashboard/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
