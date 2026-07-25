# Stage 1 — compile the React app to a static bundle.
# VITE_* values are baked in at BUILD time; the code defaults (src/services/api.js)
# are /api + sensor-hub, and .dockerignore excludes any local .env, so the image
# build is deterministic no matter what's lying around the working tree.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2 — serve the bundle with nginx, which also reverse-proxies /api to the
# backend service (same origin -> no CORS, no host baked into the bundle).
FROM nginx:alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
