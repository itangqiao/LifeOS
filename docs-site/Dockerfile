FROM node:24-bookworm-slim AS build
WORKDIR /site
COPY package.json package-lock.json ./
RUN npm ci --workspaces=false
COPY vite.config.ts source.config.ts press.config.tsx tsconfig.json ./
COPY src ./src
COPY content ./content
RUN npm run build:static
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /site/dist/public /usr/share/nginx/html
