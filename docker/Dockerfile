# syntax=docker/dockerfile:1
FROM oven/bun:1.3.11 AS bun
FROM node:22-bookworm-slim AS node

FROM node AS pnpm-workspace
WORKDIR /app
RUN npm install --global pnpm@11.6.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents apps/*/package.json packages/*/package.json ./

FROM pnpm-workspace AS build
RUN --mount=type=cache,id=flowmation-pnpm,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store --package-import-method=copy
COPY . .
ENV VITE_API_URL=/api/v1 VITE_SSE_SERVER_URL=/updates VITE_AUTH_MODE=local
RUN pnpm exec turbo run build --concurrency=2

FROM pnpm-workspace AS runtime-deps
RUN --mount=type=cache,id=flowmation-pnpm,target=/pnpm/store,sharing=locked \
    pnpm --filter @nodebase/server... --filter @nodebase/execution-engine... --filter @nodebase/integration-worker... \
    install --prod --frozen-lockfile --store-dir=/pnpm/store --package-import-method=copy

FROM node AS app
WORKDIR /app
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
COPY --from=runtime-deps /app/ ./
COPY --parents --from=build /app/./apps/server/dist /app/./apps/execution-engine/dist \
    /app/./apps/integration-worker/dist /app/./packages/*/dist ./
COPY packages/db/drizzle/ ./packages/db/drizzle/
COPY packages/db/seeds/ ./packages/db/seeds/

ENV NODE_ENV=production
USER node
CMD ["node", "apps/server/dist/index.js"]

FROM nginx:stable-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/client/dist /usr/share/nginx/html
