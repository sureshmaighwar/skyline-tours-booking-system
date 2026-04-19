# Build context: skyline_booking/ (directory containing mobile/ and shared/)
FROM node:20-bookworm-slim AS builder
WORKDIR /app

COPY mobile/package.json mobile/package-lock.json ./mobile/
COPY shared/ ./shared/
COPY mobile/ ./mobile/

WORKDIR /app/mobile
ENV CI=1
# Do not set NODE_ENV=production before `npm ci`: devDependencies (Babel plugins, etc.)
# are required for `expo export` and would otherwise be skipped.

# Embedded at build time (Expo); override when building for production URLs
ARG EXPO_PUBLIC_API_URL=http://localhost:8000/api
ARG EXPO_PUBLIC_WS_URL=ws://localhost:8000/ws
ARG EXPO_PUBLIC_WEB_URL=http://localhost:8080
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL
ENV EXPO_PUBLIC_WS_URL=$EXPO_PUBLIC_WS_URL
ENV EXPO_PUBLIC_WEB_URL=$EXPO_PUBLIC_WEB_URL

# Metro/Babel workers do not always set EXPO_PLATFORM during `expo export -p web`.
# Without this, nativewind/babel runs and PostCSS throws "Use process(css).then(cb)..."
# (see mobile/babel.config.js — NativeWind is skipped when EXPO_PLATFORM=web).
ENV EXPO_PLATFORM=web

RUN npm ci
RUN npx expo export -p web

FROM nginx:1.25-alpine
RUN apk add --no-cache wget
COPY docker/frontend/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/mobile/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
