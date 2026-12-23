# SINPeP — Sistema Integrado de Prontuário Eletrônico, Regulação e OCI

Plataforma municipal de saúde pública construída em monorepo (**Turborepo**), unificando **Regulação Municipal**, **Ofertas de Cuidados Integrados (OCI / APAC)**, **Prontuário Eletrônico**, **Agenda & Recepção (com Painel TV)**, **Gestão de Escalas e Cotas**, **Produção BPA** e **Relatórios/BI**.

## Principais Módulos

- **Central de Regulação & Solicitante (UBS):** Fluxo guiado em etapas, priorização clínica, fila de espera com auto-agendamento, devoluções auditáveis, importação e-SUS Regulação e protocolo/token de confirmação.
- **Gestão de OCIs (PMAE / CIB-PB):** Episódios OCI, controle de SLA por semáforo, agendamento coordenado em escalas, pool de faixas APAC, faturamento, anexos clínicos e indicadores PAR.
- **Prontuário Eletrônico:** Evolução clínica estruturada, CID-10, prescrição de medicamentos, solicitação de exames, retornos, anexos e geração de documentos em PDF.
- **Agenda, Recepção & Ambulatórios:** Check-in unificado SINPeP + e-SUS Regulação, fila de espera priorizada/intercalada, alocação de consultórios e Painel TV em tempo real via WebSockets (Socket.IO + Redis).
- **Agendas, Escalas & Cotas:** Controle de conflitos de horários, distribuição de cotas por unidade solicitante e grupos de procedimentos SIGTAP.
- **Produção BPA & Relatórios/BI:** Consolidação de produção ambulatorial e dashboards contextualizados por perfil.
- **Segurança, Auditoria LGPD & Observabilidade:** RBAC multi-perfil, proteção de rotas por permissão, trilha de auditoria unificada (`audit_logs`), Error Boundary global/por rota e telemetria de erros do frontend (`POST /telemetry/frontend-errors`).

## Stack Tecnológica

- **Monorepo:** Turborepo + npm workspaces
- **Backend (`apps/api`):** NestJS 11, Drizzle ORM, PostgreSQL, Redis (adaptador Socket.IO), MinIO/S3 ou armazenamento local, Jest
- **Frontend (`apps/web`):** React 19, TypeScript, Vite 8 (com code splitting por rota), Tailwind CSS, TanStack Query, Zustand, React Router, Vitest + Testing Library

## Requisitos Prévios

- Node.js 20+
- PostgreSQL 15+ (ou Docker + Docker Compose)
- Redis (opcional para sincronização de WebSockets entre réplicas)

## Setup Local

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Suba o banco de dados (opcional via Docker):**
   ```bash
   docker compose -f docker-compose.db.yml up -d
   ```

3. **Configure as variáveis de ambiente:**
   - API (`apps/api/.env`): `DATABASE_URL`, `JWT_SECRET`, `PORT` (padrão `3000`), `FRONTEND_URL`, e variáveis opcionais de `REDIS_URL` / S3 (`STORAGE_DRIVER`, `S3_*`).
   - Web (`apps/web/.env`): `VITE_API_URL` (ex.: `http://localhost:3000`), `VITE_APP_NAME`.

4. **Execute em modo desenvolvimento:**
   ```bash
   npm run dev
   ```
   - API: `http://localhost:3000` (healthcheck em `GET /health`)
   - Web: `http://localhost:5173`

> **Nota sobre e-SUS Regulação:** Por conta de bloqueios de IP em VPSs pela API externa do e-SUS Regulação, as chamadas ao cliente e-SUS (`apps/web/src/services/esusClient.ts` e `esusImport.ts`) são executadas diretamente pelo navegador do usuário.

## Scripts Principais

```bash
# Desenvolvimento simultâneo (API + Web)
npm run dev

# Build de produção
npm run build

# Testes unitários e de integração
npm run test

# Testes com relatório de cobertura (API + Web)
npm run test:cov

# Validação automática dos limites de cobertura (70% a 85%)
npm run test:check-bounds
```

## Estrutura do Repositório

```text
sinpep/
├── apps/
│   ├── api/                 # Backend NestJS + Drizzle ORM + PostgreSQL
│   │   └── src/
│   │       ├── audit/       # Trilha de Auditoria Unificada (LGPD)
│   │       ├── auth/        # JWT, RBAC multi-perfil e Guards
│   │       ├── database/    # Schema Drizzle e migrações idempotentes
│   │       ├── oci/         # Gestão de OCIs, APACs e indicadores
│   │       ├── regulation/  # Regulação, auto-agendamento e e-SUS
│   │       ├── schedules/   # Escalas, conflitos, dependências e booking
│   │       └── telemetry/   # Ingestão de erros do frontend
│   └── web/                 # Frontend React + Vite + Tailwind CSS
│       └── src/
│           ├── components/  # ErrorBoundary, ProtectedRoute, Layout, etc.
│           ├── config/      # Permissões de rotas, versão e changelog
│           ├── pages/       # Páginas com lazy loading por rota
│           └── services/    # Cliente HTTP padronizado (api.ts) e telemetria
├── docs/                    # Documentação técnica e LGPD
├── scripts/                 # Utilitários de CI (check-coverage-bounds.mjs)
└── .github/workflows/       # Pipeline de CI de testes e cobertura
```

## Documentação Adicional

- [Arquitetura, RBAC, Auditoria LGPD e Observabilidade](docs/ARCHITECTURE_AND_LGPD.md)
