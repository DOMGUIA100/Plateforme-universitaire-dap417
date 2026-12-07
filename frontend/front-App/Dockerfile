# Interface Angular servie par Nginx, en HTTPS (lot M1, étape 7).
# Construite par docker-compose.prod.yml, qui fournit aussi la configuration Nginx (contexte « nginx » = infra/nginx).
# À la main : docker build --build-context nginx=../../infra/nginx -t dap417/frontend:dev .
FROM node:24-alpine AS build
WORKDIR /app
# Dépendances d'abord : la couche est réutilisée tant que package-lock.json ne change pas.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build

FROM nginx:1.29-alpine
# Modèle lu au démarrage (envsubst) : seules les variables définies dans le conteneur sont remplacées (HTTPS_PORT).
COPY --from=nginx default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/front-App/browser /usr/share/nginx/html
EXPOSE 80 443
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
