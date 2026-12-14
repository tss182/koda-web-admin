# syntax=docker/dockerfile:1

# Stage 1: Build Vite React TypeScript app with Bun
FROM oven/bun:1-alpine AS builder

WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

ARG GIT_COMMIT=dev
ENV VITE_GIT_COMMIT=$GIT_COMMIT

COPY . .
RUN bun run build

# Stage 2: Serve static bundle + /api reverse proxy with Nginx
FROM nginx:alpine AS runner

ENV PORT=8080
ENV API_UPSTREAM_URL=https://api.kodahq.cloud
ENV API_BASE_URL=https://api.kodahq.cloud

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY docker-entrypoint.sh /docker-entrypoint.sh

RUN chmod +x /docker-entrypoint.sh

EXPOSE 8080

ENTRYPOINT ["/docker-entrypoint.sh"]
