# syntax=docker/dockerfile:1
# TransitVerse 正式環境 Image（Next.js standalone 輸出）
#
#   docker build -t transit-verse .
#   docker run -p 3000:3000 -e TDX_CLIENT_ID=... -e TDX_CLIENT_SECRET=... transit-verse
#
# TDX 金鑰只在執行時以環境變數提供，不要在建置階段傳入。

ARG NODE_VERSION=24-alpine

# ---- 安裝相依套件 ----
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- 建置 ----
FROM node:${NODE_VERSION} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- 執行 ----
FROM node:${NODE_VERSION} AS runtime
# 補上基底映像檔發布後才修正的系統套件；執行時用不到 npm，移除可減少弱點
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# 與 ApplicationDelivery 的 securityContext（UID / GID 1001）一致
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

COPY --from=build --chown=nextjs:nodejs /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static

USER 1001:1001
EXPOSE 3000
CMD ["node", "server.js"]
