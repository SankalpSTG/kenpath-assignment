# Build context: repository root.  docker build -f apps/api/Dockerfile .
FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate
WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter api...
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @kya/shared build \
 && pnpm --filter api exec prisma generate \
 && pnpm --filter api build \
 && pnpm --filter api deploy --prod --legacy /out \
 && cd /out && npx prisma generate

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out ./
# Local storage driver (docker compose): a node-owned directory, so a named volume mounted here is writable.
RUN mkdir -p /app/.local-storage && chown node:node /app/.local-storage
ENV NODE_ENV=production PORT=8080
USER node
EXPOSE 8080
# Jobs reuse this image:  migrate → ["npx","prisma","migrate","deploy"]   seed → ["node","dist/seed/seed.js"]
CMD ["node", "dist/main.js"]
