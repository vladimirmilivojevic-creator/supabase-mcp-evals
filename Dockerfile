# Eval harness image: runs the task suite against an MCP server and an OpenAI-compatible model.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY tsconfig.json ./
COPY evals ./evals
COPY supabase/functions/_shared ./supabase/functions/_shared
USER node
CMD ["npm", "run", "eval"]
