# Estágio 1: Compilação TypeScript/NestJS nativa na arquitetura do runner (x86_64, sem QEMU)
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

WORKDIR /app

# Copia manifestos primeiro para otimizar cache de dependências
COPY package*.json ./
COPY turbo.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/

# Instala somente o workspace da API (nativo x86_64)
RUN npm ci --workspace=sinpep-api --include-workspace-root --no-audit --no-fund \
    --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000

# Copia o código-fonte da API e faz o build de produção
COPY apps/api ./apps/api/
RUN npx turbo run build --filter=sinpep-api

# Estágio 2: Resolução de node_modules para linux/arm64 (musl) NATIVAMENTE no x86_64 (sem QEMU!)
# Evita travamentos do npm ci sob emulação QEMU no GitHub Actions
FROM --platform=$BUILDPLATFORM node:22-alpine AS deps-arm64

WORKDIR /app

COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/

RUN npm ci --include=dev --workspace=sinpep-api --include-workspace-root \
    --os=linux --cpu=arm64 --libc=musl --ignore-scripts \
    --no-audit --no-fund \
    --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 && \
    mkdir -p /app/apps/api/node_modules

# Estágio 3: Imagem final de Produção (linux/arm64, sem rodar npm ci dentro do QEMU)
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY --from=deps-arm64 /app/node_modules ./node_modules
COPY --from=deps-arm64 /app/apps/api/node_modules ./apps/api/node_modules

# Copia artefatos compilados, docs e arquivos do Drizzle necessários para sincronização do banco
COPY --from=builder /app/apps/api/tsconfig*.json ./apps/api/
COPY --from=builder /app/apps/api/drizzle.config.ts ./apps/api/
COPY --from=builder /app/apps/api/drizzle ./apps/api/drizzle
COPY --from=builder /app/apps/api/src/database/schema.ts ./apps/api/src/database/schema.ts
COPY --from=builder /app/apps/api/scripts/ensure-db.ts ./apps/api/scripts/ensure-db.ts
COPY --from=builder /app/apps/api/docs ./apps/api/docs
COPY --from=builder /app/apps/api/dist ./apps/api/dist

WORKDIR /app/apps/api

# Garante diretórios públicos de uploads persistíveis via volume
RUN mkdir -p /app/apps/api/uploads/avatars /app/apps/api/uploads/brandings

# A porta 3000 não é exposta externamente; é roteada via Nginx Proxy Manager
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Garante o banco, sincroniza schema via Drizzle (modo não-interativo) e inicia a API
CMD ["sh", "-c", "npx tsx scripts/ensure-db.ts && npx drizzle-kit push --force && npm run start:prod"]
