FROM node:26-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma
RUN npm run build:api
RUN npm prune --omit=dev

FROM node:26-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production PORT=4000 UPLOAD_DIR=/app/uploads PATH=/app/node_modules/.bin:$PATH
WORKDIR /app
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/src ./apps/api/src
RUN mkdir -p /app/uploads/profile && chown -R node:node /app/uploads
USER node
EXPOSE 4000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy --schema=apps/api/prisma/schema.prisma && if [ x$SEED_DEMO_DATA = xtrue ]; then ./node_modules/.bin/prisma db seed --schema=apps/api/prisma/schema.prisma; fi && node apps/api/dist/index.js"]
