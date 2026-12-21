# syntax=docker/dockerfile:1

# MMO Shopping backend. Build: docker compose build (local) or
# scripts/docker-push.sh (Docker Hub, linux/amd64). Secrets come from env at
# runtime, never from the image.

FROM node:26-alpine AS deps
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build && npm prune --omit=dev && npm cache clean --force

FROM node:26-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=4000
RUN apk add --no-cache tini && mkdir -p /app/uploads && chown node:node /app/uploads

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node scripts/seed-admin.js scripts/seed-roles.js ./scripts/

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
