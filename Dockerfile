FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY public ./public
# This image is for synthetic testing. Tests may bind a provider inside the same container.
ENV DMV_DOCKER_BUILD=1 \
    NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4481 \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-public
RUN --network=none npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    SUPABASE_SECRET_KEY=fixture-service \
    NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4481 \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node scripts/site-health.mjs ./site-health.mjs
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/status',{signal:AbortSignal.timeout(4000)}).then(r=>{if(!r.ok)process.exitCode=1},()=>{process.exitCode=1})"]
CMD ["node", "server.js"]
