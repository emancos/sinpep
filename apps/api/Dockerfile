FROM node:24-alpine AS builder

WORKDIR /app

# Copia manifestos primeiro para otimizar cache de dependências
COPY package*.json ./
COPY turbo.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/

# Instala dependências com retries resilientes a falhas de rede (ECONNRESET)
RUN npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 || npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000

# Copia o código-fonte da API
COPY apps/api ./apps/api/

# Garante diretório apps/api/node_modules mesmo quando 100% hoisted
RUN mkdir -p /app/apps/api/node_modules

# Build de produção da API via Turborepo (nome do workspace: sinpep-api)
RUN npx turbo run build --filter=sinpep-api

# Estágio de Produção
FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Copia dependências e manifestos do monorepo
COPY package*.json ./
COPY --from=builder /app/node_modules ./node_modules

# Copia artefatos compilados e arquivos do Drizzle necessários para sincronização do banco
COPY --from=builder /app/apps/api/package*.json ./apps/api/
COPY --from=builder /app/apps/api/tsconfig*.json ./apps/api/
COPY --from=builder /app/apps/api/drizzle.config.ts ./apps/api/
COPY --from=builder /app/apps/api/drizzle ./apps/api/drizzle
COPY --from=builder /app/apps/api/src/database/schema.ts ./apps/api/src/database/schema.ts
COPY --from=builder /app/apps/api/scripts/ensure-db.ts ./apps/api/scripts/ensure-db.ts
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules

WORKDIR /app/apps/api

# Garante diretórios públicos de uploads persistíveis via volume
RUN mkdir -p /app/apps/api/uploads/avatars /app/apps/api/uploads/brandings

# A porta 3000 não é exposta externamente; é roteada via Nginx Proxy Manager
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Garante o banco, sincroniza schema via Drizzle (modo não-interativo) e inicia a API
CMD ["sh", "-c", "npx tsx scripts/ensure-db.ts && npx drizzle-kit push --force && npm run start:prod"]
