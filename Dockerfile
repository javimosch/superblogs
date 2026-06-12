# Multi-stage build for superblogs
# Build locally, push to registry, deploy on dk1 without building

# Stage 1: Build / install dependencies
FROM node:20-alpine AS builder
WORKDIR /build

# Install dependencies first (cache layer)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Stage 2: Runtime image — minimal, no source bloat
FROM node:20-alpine
WORKDIR /app

# Security: run as non-root
RUN addgroup -g 1001 -S appgroup && \
    adduser -u 1001 -S appuser -G appgroup

# Copy only runtime dependencies
COPY --from=builder --chown=appuser:appgroup /build/node_modules ./node_modules

# Copy only required app files (no docs, tests, git, etc.)
COPY --chown=appuser:appgroup server.js ./
COPY --chown=appuser:appgroup package.json ./
COPY --chown=appuser:appgroup src ./src

# Ensure views and public are present
RUN test -d src/views && test -d src/models && test -d src/routes

USER appuser

EXPOSE 3000

ENV NODE_ENV=production

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

CMD ["node", "server.js"]
