# Build context is the repository root: docker build -f backend/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY packages/schema/package.json packages/schema/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN pnpm install --frozen-lockfile --filter @aerodash/backend...
COPY packages/schema packages/schema
COPY backend backend
RUN pnpm --filter @aerodash/backend build
RUN pnpm --filter @aerodash/backend deploy --legacy --prod /out

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/backend/dist ./dist
COPY --from=build /repo/backend/migrations ./migrations
ENV MIGRATIONS_DIR=/app/migrations
USER node
EXPOSE 3000
CMD ["node", "dist/main.mjs"]
