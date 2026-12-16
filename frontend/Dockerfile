# PetroSense AI frontend for docker-compose: Vite build served by nginx.
# nginx also forwards /api, /health and /ws to the backend container, so the browser
# sees one origin and no CORS or VITE_API_URL setup is needed.
# (Production frontend is on Vercel, owner Shivanshu; this image is the local / backup run.)

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Empty = same origin (nginx proxy). Set at build time to point at another backend.
ARG VITE_API_URL=
ARG VITE_WS_URL=
ENV VITE_API_URL=$VITE_API_URL VITE_WS_URL=$VITE_WS_URL VITE_USE_MOCKS=false
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Backend address inside the compose network
ENV BACKEND_URL=http://backend:8000
EXPOSE 80
