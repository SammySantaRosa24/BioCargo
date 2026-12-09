# Install production dependencies with the official Node image.
FROM node:22-bookworm-slim AS backend-deps
WORKDIR /build/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

# The official MySQL image remains the runtime base so its initialization
# behavior and MySQL 8.0.46 binaries are preserved.
FROM mysql:8.0.46
COPY --from=backend-deps /usr/local/bin/node /usr/local/bin/node
COPY --from=backend-deps /build/backend/node_modules /app/node_modules
COPY backend/package.json /app/package.json
COPY backend/src /app/src
COPY database/01_schema.sql /docker-entrypoint-initdb.d/10-biocargo-schema.sql
COPY database/migrations/20261208_001_create_legal_acceptance.sql /docker-entrypoint-initdb.d/20-legal-acceptance.sql
COPY database/render-mysql/my.cnf /etc/mysql/conf.d/biocargo.cnf
COPY database/render-mysql/entrypoint.sh /usr/local/bin/biocargo-entrypoint.sh

RUN chmod 0755 /usr/local/bin/biocargo-entrypoint.sh \
    && mkdir -p /tmp/biocargo-uploads

WORKDIR /app
ENV NODE_ENV=production \
    UPLOADS_DIR=/tmp/biocargo-uploads \
    DB_HOST=127.0.0.1 \
    DB_PORT=3306 \
    DB_NAME=biocargo \
    DB_USER=biocargo_app \
    DB_CONNECTION_LIMIT=5 \
    NODE_OPTIONS=--max-old-space-size=128

# Render routes HTTP traffic to PORT. MySQL remains loopback-only and is not
# declared with EXPOSE.
ENTRYPOINT ["/usr/local/bin/biocargo-entrypoint.sh"]
