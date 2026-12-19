FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
ENV MONGOMS_DISABLE_POSTINSTALL=1
RUN npm ci
COPY backend backend
COPY frontend frontend
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

FROM node:24-alpine AS api
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --workspace @foxexam/api
COPY --from=build /app/backend/dist backend/dist
USER node
CMD ["node","backend/dist/server.js"]

FROM nginx:stable-alpine AS web
ENV FOX_TRUSTED_INGRESS=127.0.0.1
COPY deploy/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html
