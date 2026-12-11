# Build do Vite roda nativamente na arquitetura do runner (x86_64, sem emulação QEMU)
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

WORKDIR /app

# Copia manifestos primeiro para otimizar cache de dependências
COPY package*.json ./
COPY turbo.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/

# Instala somente o workspace do frontend (evita baixar dependências da API)
RUN npm ci --workspace=sinpep-web --include-workspace-root --no-audit --no-fund \
    --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000

# Copia o código-fonte do frontend
COPY apps/web ./apps/web/

# Variável de build obrigatória para o Vite compilar a URL certa da API
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

# Build do frontend via Turborepo (nome do workspace: sinpep-web)
RUN npx turbo run build --filter=sinpep-web

# Estágio de Produção com Nginx (target platform: linux/arm64)
FROM nginx:alpine AS runner

# Remove a configuração padrão do Nginx
RUN rm /etc/nginx/conf.d/default.conf

# Copia nossa configuração para React Router
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

# Copia a pasta de build do Vite para o diretório padrão do Nginx
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
