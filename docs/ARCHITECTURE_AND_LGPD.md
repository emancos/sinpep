# Arquitetura, RBAC, Trilha de Auditoria (LGPD) e Observabilidade

Este documento resume os pilares arquiteturais, de controle de acesso, conformidade LGPD e observabilidade do **SINPeP**.

---

## 1. Visão Arquitetural

- **API (`apps/api`):** NestJS modular com Drizzle ORM sobre PostgreSQL. As migrações incrementais são aplicadas de forma idempotente em `DatabaseMigrationService` (`onModuleInit`).
- **Frontend (`apps/web`):** React + Vite com *code splitting* por rota (`React.lazy` + `Suspense`), TanStack Query para cache/sincronização de dados, Zustand para estado de sessão e cliente HTTP padronizado em `src/services/api.ts`.
- **Integração e-SUS Regulação:** Executada no navegador (`esusClient.ts` / `esusImport.ts`) devido a restrições de IP de servidores VPS na API externa do e-SUS.
- **Tempo Real:** Socket.IO com suporte opcional a múltiplas réplicas via `RedisIoAdapter` (`REDIS_URL`).

---

## 2. Controle de Acesso (RBAC) e Proteção de Rotas

As permissões são resolvidas por perfil ativo (`activeProfile`) na API (`AuthService` + `PermissionsGuard`) e espelhadas no frontend via `ProtectedRoute` (`apps/web/src/components/ProtectedRoute.tsx`) e `apps/web/src/config/routePermissions.ts`:

| Grupo de Rotas | Permissões Exigidas (OR) | Perfis Operacionais Padrão |
|---|---|---|
| Recepção (`/reception`, `/reception/queue`, `/reception/tv`) | `rooms:read` | Recepcionista, Coordenador de Unidade, Administrador |
| OCI Leitura (`/oci`, `/oci/indicators`, `/oci/:id`) | `oci:read`, `regulation:read`, `regulation-solicitor:read`, `regulation-operator:read`, `medical-records:read` | Solicitante, Regulador, Coordenador, Médico, Administrador |
| OCI Escrita (`/oci/new`, `/oci/:id/edit`) | `oci:write`, `regulation:write`, `regulation-solicitor:write`, `regulation-operator:evaluate`, `medical-records:write`, `schedules:write` | Solicitante, Regulador, Coordenador, Médico, Administrador |
| Detalhes de Regulação (`/regulation/requests/:id`) | `regulation:read`, `regulation-solicitor:read`, `regulation-operator:read` | Solicitante, Regulador, Coordenador, Médico, Administrador |
| Administração (`/users`, `/medications`, `/municipalities`, `/audit/*`) | `admin:access` | Administrador |

---

## 3. Trilha de Auditoria Unificada (LGPD)

Para atender aos princípios de responsabilização e rastreabilidade de acesso a dados pessoais sensíveis de saúde (LGPD — Lei nº 13.709/2018), o módulo `apps/api/src/audit/` implementa uma trilha centralizada na tabela `audit_logs`.

### Eventos Capturados Automaticamente (`AuditInterceptor`)
- **Escritas (`POST`, `PUT`, `PATCH`, `DELETE`)** em rotas operacionais.
- **Leituras Sensíveis (`GET`)** nos recursos: `patients`, `medical-records`, `regulation`, `oci`, `bpa`, `reports`, `users` e `audit`.
- **Exportações (`EXPORT`)**: endpoints de relatórios, PDFs e exportação BPA.
- **Autenticação:** `AUTH_LOGIN`, `AUTH_SWITCH_PROFILE` e `AUTH_LOGOUT`.
- Rotas de infraestrutura (`/health`, `/telemetry/*`, `/uploads/*`, `/docs/*`) são ignoradas para evitar ruído.

### Proteção de Dados nos Logs
- `sanitizeAuditMetadata()` mascara automaticamente qualquer campo contendo `password`, `senha`, `token`, `secret`, `authorization`, `cookie`, `cpf`, `cns` ou `credential` com `[REDACTED]` e limita strings longas.
- Falhas na gravação da auditoria geram apenas `Logger.warn` e nunca interrompem o atendimento clínico.

### Consulta Administrativa
Restrita ao perfil Administrador (`admin:access`):
- `GET /audit/logs` — filtros: `page`, `limit`, `resource`, `action`, `actorUserId`, `resourceId`, `dateFrom`, `dateTo`, `search`.
- `GET /audit/summary` — total de registros, volume nas últimas 24h e agrupamento por recurso e ação.

---

## 4. Error Boundary e Telemetria de Erros no Frontend

- **`ErrorBoundary`** (`apps/web/src/components/ErrorBoundary.tsx`):
  - Envolve a aplicação inteira (`variant="fullscreen"` em `main.tsx`) e a área de conteúdo das rotas (`variant="inline"` em `Layout.tsx`, com `resetKeys={[location.pathname]}`).
  - Detecta erros de carregamento de chunks após deploy (`isChunkLoadError`) e orienta recarregamento seguro.
  - Exibe protocolo único (`ERR-...`) para suporte técnico.
- **`errorTelemetry.ts`** (`apps/web/src/services/errorTelemetry.ts`):
  - Captura erros de renderização React, `window.error` e `unhandledrejection`, com deduplicação em janela de 10s e envio via `fetch(..., { keepalive: true })` para `POST /telemetry/frontend-errors` (ou `VITE_ERROR_TELEMETRY_URL`).
- **`TelemetryController`** (`apps/api/src/telemetry/telemetry.controller.ts`):
  - Valida payload com `class-validator`, registra log estruturado em `FrontendTelemetry` e retorna `202 Accepted`.

---

## 5. Qualidade e Cobertura de Testes

- A suíte completa de testes (`npm run test:cov`) é validada automaticamente pelo script `scripts/check-coverage-bounds.mjs` (`npm run test:check-bounds`) e pelo workflow `.github/workflows/test-coverage.yml`.
- **Faixa alvo obrigatória:** entre **70% e 85%** de cobertura de *statements* e *lines* tanto em `apps/api` quanto em `apps/web`.
