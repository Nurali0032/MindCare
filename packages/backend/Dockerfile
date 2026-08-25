# ─────────────────────────────────────────────────────────────
# Stage 1 — builder: install deps, generate Prisma client, build
# ─────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# openssl is required by the Prisma query engine on Alpine
RUN apk add --no-cache libc6-compat openssl

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci

COPY . .

RUN npx prisma generate && npm run build

# ─────────────────────────────────────────────────────────────
# Stage 2 — runner: slim production image
# ─────────────────────────────────────────────────────────────
FROM node:20-alpine AS runner

ENV NODE_ENV=production

WORKDIR /app

RUN apk add --no-cache libc6-compat openssl wget \
  && addgroup -g 1001 -S nodejs \
  && adduser -S nestjs -u 1001

COPY package*.json ./
COPY prisma ./prisma/

# Production deps only; `postinstall` regenerates the Prisma client.
RUN npm ci --omit=dev && npm cache clean --force \
  && npx prisma generate

COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist

USER nestjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
