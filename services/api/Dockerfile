# syntax=docker/dockerfile:1
# Finly API: Fastify on Node 24, TypeScript run directly by Node (no build
# step), PGlite database, stored files and OCR language data on the /data
# volume. Build from the repository root so the pnpm workspace is visible:
#
#   docker build -f services/api/Dockerfile -t finly-api .
#   docker run --init -p 4000:4000 -v finly-data:/data --env-file api.env finly-api
#
# The image defaults to NODE_ENV=production, which refuses to start until real
# secrets, an explicit CORS_ORIGINS and a real OTP provider are configured. A
# private staging copy that uses the dev OTP provider must set
# NODE_ENV=development on purpose and stay behind Cloudflare Access.

FROM node:24-slim AS install
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
COPY . .
RUN --mount=type=cache,id=finly-pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --prod --filter "@finly/api..." --store-dir /pnpm-store

FROM node:24-slim
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    FINLY_DATA_DIR=/data
WORKDIR /app
COPY --from=install /app /app
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
USER node
WORKDIR /app/services/api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health').then((res) => process.exit(res.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "src/main.ts"]
