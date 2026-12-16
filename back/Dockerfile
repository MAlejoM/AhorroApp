FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.21.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY .npmrc ./
COPY shared/package.json ./shared/
COPY core/package.json ./core/
COPY back/package.json ./back/
RUN pnpm install --frozen-lockfile --filter @ahorroapp/back...

FROM deps AS builder
COPY tsconfig.base.json ./
COPY shared ./shared
COPY core ./core
COPY back ./back
RUN pnpm --filter @ahorroapp/core db:generate && pnpm --filter @ahorroapp/core db:generate:logs
RUN pnpm build
RUN pnpm prune --prod --ignore-scripts

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV TZ=America/Argentina/Buenos_Aires

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/core/package.json ./core/package.json
COPY --from=builder /app/core/dist ./core/dist
COPY --from=builder /app/core/prisma ./core/prisma
COPY --from=builder /app/back/package.json ./back/package.json
COPY --from=builder /app/back/dist ./back/dist

USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "back/dist/http/server.js"]
