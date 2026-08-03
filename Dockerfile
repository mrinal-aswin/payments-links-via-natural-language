# syntax=docker/dockerfile:1

# ---- stage 1: build the web SPA ----
FROM node:24-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---- stage 2: runtime (Fastify serves API + built SPA) ----
FROM node:24-slim AS runtime
# HOME must be writable by the non-root app user: tsx (and any tool that reads $HOME) needs it.
ENV NODE_ENV=production \
    HOME=/app \
    PORT=8080 \
    HOST=0.0.0.0 \
    WEB_DIST=/app/web/dist \
    DB_PATH=/data/collect.db \
    LIVE_RAIL_ENABLED=false
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
COPY --from=web /app/web/dist ./web/dist
# non-root + a writable data dir for the SQLite volume
RUN useradd -r -u 10001 app && mkdir -p /data && chown -R app:app /data /app
USER app
EXPOSE 8080
# Run tsx's LOCAL binary directly — NOT `npx tsx`, which would try to fetch tsx from the registry
# (and fail with EACCES as non-root) whenever it isn't already installed. tsx is a runtime dep.
CMD ["/app/node_modules/.bin/tsx", "src/server/index.ts"]
