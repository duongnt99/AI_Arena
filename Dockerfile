# syntax=docker/dockerfile:1

FROM node:20-alpine AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
RUN --mount=type=cache,id=ai-arena-pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

FROM node:20-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
ARG APP_URL=http://localhost:3000
ENV APP_URL=$APP_URL
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# No persistent .next/cache mount: with Tailwind v4 a reused webpack cache silently drops
# utility classes from newly added files (verified), so every image build starts clean.
RUN --mount=type=cache,id=ai-arena-pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm exec prisma generate && pnpm exec next build --webpack
RUN pnpm exec esbuild server.ts \
    --bundle --platform=node --target=node20 --format=cjs \
    --packages=external \
    --outfile=arena-server.cjs
RUN node scripts/sync-standalone-runtime-deps.mjs
RUN COMPILED="$(node -p "require('path').join(require('path').dirname(require.resolve('next/package.json')), 'dist/compiled')")" \
  && find .next/standalone -type d -path '*/next/dist' | while read -r distDir; do \
    mkdir -p "$distDir/compiled" && cp -a "$COMPILED/." "$distDir/compiled/"; \
  done
RUN rm -f .next/standalone/.env .next/standalone/.env.* 2>/dev/null || true

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/arena-server.cjs ./arena-server.cjs
COPY --from=builder /app/prisma ./prisma
USER app
EXPOSE 3000
CMD ["node", "arena-server.cjs"]
