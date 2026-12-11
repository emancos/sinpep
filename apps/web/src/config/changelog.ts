export type ChangelogCategory = 'feat' | 'perf' | 'fix' | 'sec';

export interface ChangelogItem {
  type: ChangelogCategory;
  title: string;
  description: string;
  module: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  summary: string;
  items: ChangelogItem[];
}

export const CHANGELOG_CATEGORY_LABELS: Record<ChangelogCategory, string> = {
  feat: 'Novidades',
  perf: 'Melhorias',
  fix: 'Correções',
  sec: 'Segurança',
};

export const CHANGELOG_CATEGORY_SINGULAR: Record<ChangelogCategory, string> = {
  feat: 'Novidade',
  perf: 'Melhoria',
  fix: 'Correção',
  sec: 'Segurança',
};

export const CHANGELOG_CATEGORY_ORDER: ChangelogCategory[] = ['feat', 'perf', 'fix', 'sec'];

export const MAX_UNSEEN_ACCESSES = 3;

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '1.11.0',
    date: '11 de dezembro de 2026',
    summary: 'Importação seletiva do e-SUS Regulação e integração direta pelo navegador com credenciais efêmeras.',
    items: [
      {
        type: 'feat',
        title: 'Importação Seletiva do e-SUS Regulação',
        description:
          'Agora é possível escolher individualmente quais dados importar: Pacientes (incluindo solicitações finalizadas e excluindo óbitos), Médicos, Procedimentos, Solicitações e Unidades (CNES).',
        module: 'Importação e-SUS',
      },
      {
        type: 'feat',
        title: 'Consulta direta ao e-SUS pelo navegador',
        description:
          'Importação, Agenda & Recepção e checagem de conflitos em Escalas agora consultam o e-SUS diretamente pelo navegador usando credenciais temporárias em memória (TTL de 5 min), eliminando bloqueios de IP de nuvem.',
        module: 'Regulação / Recepção / Escalas',
      },
      {
        type: 'sec',
        title: 'Credenciais efêmeras exclusivamente em RAM',
        description:
          'As credenciais temporárias nunca são gravadas em localStorage ou sessionStorage, contam com rate-limit, auditoria e são limpas automaticamente no logout.',
        module: 'Segurança',
      },
    ],
  },
  {
    version: '1.10.0',
    date: '10 de dezembro de 2026',
    summary: 'Migração de anexos para Bucket S3, monitoramento /health e endurecimento de produção.',
    items: [
      {
        type: 'perf',
        title: 'Anexos médicos armazenados em Bucket S3',
        description:
          'Upload e visualização de anexos muito mais rápidos utilizando armazenamento S3, mantendo compatibilidade automática para anexos legados do Google Drive.',
        module: 'Prontuário / Anexos',
      },
      {
        type: 'fix',
        title: 'Cache de token na API Integra SUS (CNES/SIGTAP)',
        description:
          'Corrigido o cálculo de expiração do token para reaproveitar a autenticação em cache e reduzir o tempo de resposta nas consultas.',
        module: 'Integra SUS',
      },
      {
        type: 'sec',
        title: 'Endurecimento de produção e conformidade LGPD',
        description:
          'Removidos CPF e e-mail dos logs da API, configurado pool resiliente do PostgreSQL e adicionado endpoint de monitoramento /health.',
        module: 'Infraestrutura / LGPD',
      },
    ],
  },
  {
    version: '1.9.0',
    date: '02 de dezembro de 2026',
    summary: 'Relatório Médico editável com brasão, prioridade de retorno e regras de visibilidade nas escalas.',
    items: [
      {
        type: 'feat',
        title: 'Relatório Médico com editor avançado e brasão municipal',
        description:
          'Médicos podem emitir relatórios editáveis (como solicitações de aposentadoria/benefícios) com texto padrão personalizável e brasão da entidade no cabeçalho.',
        module: 'Prontuário Eletrônico',
      },
      {
        type: 'feat',
        title: 'Prioridade de retorno e sincronização automática de datas',
        description:
          'Nova classificação de prioridade de retorno no atendimento médico e atualização automática das datas agendadas dos pacientes ao alterar a data de uma escala.',
        module: 'Agendas & Escalas',
      },
      {
        type: 'fix',
        title: 'Visibilidade de escalas por perfil e fila integrada do e-SUS',
        description:
          'Solicitantes visualizam apenas agendas visíveis, médicos veem suas próprias escalas com atalho para Fila de Atendimento e recepcionistas veem apenas sua unidade.',
        module: 'Agendas & Recepção',
      },
    ],
  },
];

interface UserChangelogState {
  version: string;
  clicked: boolean;
  accesses: number;
}

export function getChangelogStorageKey(userId: string): string {
  return `sinpep_changelog_state_${userId}`;
}

function getSessionAccessKey(userId: string, version: string): string {
  return `sinpep_changelog_session_${userId}_${version}`;
}

function readUserChangelogState(userId: string): UserChangelogState | null {
  try {
    const raw = localStorage.getItem(getChangelogStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.version === 'string') {
      return {
        version: parsed.version,
        clicked: Boolean(parsed.clicked),
        accesses: typeof parsed.accesses === 'number' ? parsed.accesses : 0,
      };
    }
  } catch {
    // Ignora falha de leitura no storage
  }
  return null;
}

function writeUserChangelogState(userId: string, state: UserChangelogState): void {
  try {
    localStorage.setItem(getChangelogStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignora falha de escrita no storage
  }
}

/**
 * Registra um acesso do usuário na versão atual (no máximo 1x por sessão/token)
 * e retorna se o badge "Novo" deve ser exibido.
 *
 * Regras:
 * - Isolado por userId.
 * - Oculta imediatamente ao clicar (clicked = true).
 * - Caso não clique, oculta automaticamente após 3 acessos novos (accesses > 3).
 */
export function registerChangelogAccessAndCheckBadge(
  userId: string | undefined,
  currentVersion: string,
  sessionIdentifier?: string | null,
): boolean {
  if (!userId || !currentVersion) return false;

  const existing = readUserChangelogState(userId);
  let state: UserChangelogState =
    existing && existing.version === currentVersion
      ? { ...existing }
      : { version: currentVersion, clicked: false, accesses: 0 };

  if (state.clicked) {
    return false;
  }

  const sessionKey = getSessionAccessKey(userId, currentVersion);
  const marker = sessionIdentifier || 'active-session';

  let alreadyCountedInSession = false;
  try {
    alreadyCountedInSession = sessionStorage.getItem(sessionKey) === marker;
    if (!alreadyCountedInSession) {
      sessionStorage.setItem(sessionKey, marker);
    }
  } catch {
    // fallback silencioso caso sessionStorage não esteja disponível
  }

  if (!alreadyCountedInSession) {
    state.accesses += 1;
    writeUserChangelogState(userId, state);
  }

  return !state.clicked && state.accesses <= MAX_UNSEEN_ACCESSES;
}

/**
 * Marca a versão atual como clicada/lida exclusivamente para o usuário informado,
 * ocultando imediatamente o badge "Novo".
 */
export function markChangelogAsClicked(
  userId: string | undefined,
  currentVersion: string,
): void {
  if (!userId || !currentVersion) return;

  const existing = readUserChangelogState(userId);
  const accesses =
    existing && existing.version === currentVersion ? Math.max(1, existing.accesses) : 1;

  writeUserChangelogState(userId, {
    version: currentVersion,
    clicked: true,
    accesses,
  });
}
