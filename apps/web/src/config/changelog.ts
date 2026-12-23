export type ChangelogCategory = 'feat' | 'perf' | 'fix';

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
};

export const CHANGELOG_CATEGORY_SINGULAR: Record<ChangelogCategory, string> = {
  feat: 'Novidade',
  perf: 'Melhoria',
  fix: 'Correção',
};

export const CHANGELOG_CATEGORY_ORDER: ChangelogCategory[] = ['feat', 'perf', 'fix'];

export const MAX_UNSEEN_ACCESSES = 3;

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '1.15.1',
    date: '23 de dezembro de 2026',
    summary: 'Confirmação individual por chave ao adicionar pacientes à fila da Recepção e correção dos dados cadastrais importados via e-SUS Regulação.',
    items: [
      {
        type: 'feat',
        title: 'Confirmação Individual por Chave na Fila de Espera da Recepção',
        description:
          'A validação da chave de atendimento (SINPeP ou chave de 6 caracteres do e-SUS Regulação) passou a ser realizada diretamente no modal "Adicionar à Fila de Espera" de cada paciente, tornando a confirmação individual obrigatória na recepção.',
        module: 'Recepção',
      },
      {
        type: 'fix',
        title: 'Correção nos Dados de Pacientes Importados do e-SUS',
        description:
          'Corrigido o preenchimento de data de nascimento, gênero e campos de endereço (CEP, logradouro, número, complemento, bairro, cidade e UF) nos cadastros de pacientes importados via e-SUS Regulação, inclusive para registros já existentes.',
        module: 'Pacientes',
      },
    ],
  },
  {
    version: '1.15.0',
    date: '23 de dezembro de 2026',
    summary: 'Carregamento inicial mais rápido, controle de acesso reforçado por perfil, recuperação amigável de falhas e registro unificado de auditoria (LGPD).',
    items: [
      {
        type: 'perf',
        title: 'Abertura e Navegação Mais Rápidas',
        description:
          'O carregamento inicial do sistema foi otimizado para abrir mais rapidamente, carregando cada tela sob demanda conforme você navega pelos módulos.',
        module: 'Sistema',
      },
      {
        type: 'feat',
        title: 'Tela de Recuperação com Protocolo para Suporte',
        description:
          'Em caso de falha inesperada ou publicação de uma nova versão durante o uso, o sistema exibe uma tela de recuperação com código de protocolo copiável e opções para tentar novamente ou atualizar sem perder o menu lateral.',
        module: 'Sistema',
      },
      {
        type: 'perf',
        title: 'Controle de Acesso Reforçado por Perfil',
        description:
          'Os módulos de Recepção, Painel TV, Gestão de OCIs e detalhes de solicitações de Regulação passaram a seguir de forma ainda mais rigorosa as permissões do perfil ativo, exibindo no menu apenas o que está liberado para cada usuário.',
        module: 'Segurança',
      },
      {
        type: 'feat',
        title: 'Registro Unificado de Auditoria (LGPD)',
        description:
          'Cadastros, alterações, exclusões e consultas a informações sensíveis de pacientes e prontuários agora contam com registro unificado de auditoria para maior segurança e conformidade com a LGPD.',
        module: 'Segurança & LGPD',
      },
    ],
  },
  {
    version: '1.14.0',
    date: '15 de dezembro de 2026',
    summary: 'Nova Central de Documentação de Fluxos com 6 apresentações interativas, correções no vínculo territorial de pacientes e melhorias de estabilidade.',
    items: [
      {
        type: 'feat',
        title: 'Central de Documentação de Fluxos do Sistema',
        description:
          'Disponibilizadas 6 apresentações operacionais ilustradas com telas reais do sistema (Primeiros Passos, Solicitante UBS, Central de Regulação, Prontuário Médico, Recepção/Painel TV e OCIs), acessíveis pelo ícone de documentação no rodapé da barra lateral.',
        module: 'Documentação',
      },
      {
        type: 'fix',
        title: 'Vínculo Territorial (UBS/PSF) e Agentes de Saúde no Cadastro de Pacientes',
        description:
          'O campo de vínculo territorial no cadastro e na edição de pacientes passou a listar exclusivamente UBS/PSF e a carregar corretamente os Agentes Comunitários de Saúde (ACS) vinculados à unidade selecionada.',
        module: 'Pacientes',
      },
      {
        type: 'fix',
        title: 'Unidade Executante Dinâmica na Lista de Espera',
        description:
          'A tela de Lista de Espera da Recepção passou a utilizar automaticamente a unidade executante ativa no cabeçalho do sistema.',
        module: 'Recepção',
      },
      {
        type: 'perf',
        title: 'Melhorias Gerais de Estabilidade e Consistência',
        description:
          'Aprimoramentos de organização e consistência nos formulários e fluxos de Pacientes, Regulação, Prontuário Médico, Escalas, Recepção e OCIs.',
        module: 'Sistema',
      },
    ],
  },
  {
    version: '1.13.1',
    date: '14 de dezembro de 2026',
    summary: 'Novo Kanban OCI em raias verticais com paginação, exclusão controlada de OCIs pelo Administrador e melhorias de usabilidade.',
    items: [
      {
        type: 'perf',
        title: 'Kanban OCI em Raias Verticais com Paginação',
        description:
          'O quadro de acompanhamento de OCIs passou a exibir etapas em raias verticais expansíveis com grade responsiva e paginação independente por etapa, eliminando a rolagem horizontal.',
        module: 'OCIs / Kanban',
      },
      {
        type: 'feat',
        title: 'Exclusão de OCIs pelo Administrador',
        description:
          'Administradores podem excluir episódios OCI em andamento (bloqueado para OCIs faturadas ou concluídas), liberando automaticamente vagas agendadas e devolvendo o número da APAC para a lista disponível.',
        module: 'OCIs / Administração',
      },
      {
        type: 'fix',
        title: 'Retrocesso de Etapa no Kanban e Nomes Amigáveis de Status',
        description:
          'Desmarcar todos os procedimentos de uma OCI agora retrocede automaticamente sua etapa no quadro, e os badges passaram a exibir nomes legíveis (ex.: Aguardando Exames).',
        module: 'OCIs / Kanban',
      },
    ],
  },
  {
    version: '1.13.0',
    date: '14 de dezembro de 2026',
    summary: 'Edição de episódios OCI, anexos, múltiplas autorizações SISREG, gestão de faixas APAC e Central de Documentação de Fluxos.',
    items: [
      {
        type: 'feat',
        title: 'Edição de Episódios OCI em Progresso',
        description:
          'Agora é possível editar dados clínicos, CID-10, escopo e informações de regulação de uma OCI em andamento, mantendo bloqueio automático para episódios faturados ou cancelados.',
        module: 'OCIs / PMAE',
      },
      {
        type: 'feat',
        title: 'Anexos na OCI com Visualização Integrada',
        description:
          'Adicionado envio, visualização direta (PDF e imagens), download e exclusão de anexos categorizados (laudos de exames, fichas assinadas, autorizações e documentos do paciente).',
        module: 'OCIs / Anexos',
      },
      {
        type: 'feat',
        title: 'Gestão de Numeração Oficial APAC-OCI por Faixa (.txt)',
        description:
          'Nova aba para importar arquivos oficiais de faixas de APAC (NUPRO/SES-PB), vinculando automaticamente o próximo número livre às novas OCIs municipais e permitindo atribuição ou alteração controlada para Regulador, Coordenador de Unidade e Administrador.',
        module: 'OCIs / Regulação',
      },
      {
        type: 'feat',
        title: 'Múltiplas Autorizações NGR / SISREG e Detalhes no Catálogo',
        description:
          'Suporte a múltiplos registros de autorização NGR/SISREG para OCIs com exames realizados fora do município, além da visualização em modal dos exames vinculados ao clicar em qualquer OCI do catálogo.',
        module: 'OCIs / Catálogo',
      },
      {
        type: 'feat',
        title: 'Central de Documentação de Fluxos do Sistema',
        description:
          'Novo acesso no rodapé da barra lateral com apresentações operacionais dos fluxos do sistema disponíveis para os perfis envolvidos.',
        module: 'Documentação',
      },
    ],
  },
  {
    version: '1.12.0',
    date: '13 de dezembro de 2026',
    summary: 'Módulo completo de Gestão de OCIs (PMAE / Agora Tem Especialistas), Indicadores Oficiais SES/PB e nova base CMED de medicamentos.',
    items: [
      {
        type: 'feat',
        title: 'Gestão Completa de OCIs (PMAE / Agora Tem Especialistas)',
        description:
          'Novo módulo de Ofertas de Cuidados Integrados com catálogo oficial das 35 OCIs (execução municipal e referência regional), fluxo de solicitação em 2 etapas com busca de CID-10 no banco, acompanhamento por episódio e integração com o prontuário eletrônico.',
        module: 'OCIs / PMAE',
      },
      {
        type: 'feat',
        title: 'Painel Kanban NGC, Agendamento Coordenado e Auditoria APAC',
        description:
          'Quadro Kanban operacional com alertas de SLA (30/60 dias), agendamento coordenado filtrado por procedimento e especialidade, controle de absenteísmo, auditoria de fechamento APAC e bloqueio automático de duplicidade no BPA-I.',
        module: 'OCIs / Regulação / BPA',
      },
      {
        type: 'feat',
        title: 'Documentos Oficiais OCI em A4 com Zoom Dinâmico',
        description:
          'Emissão e impressão padronizada da Ficha de Solicitação, Laudo APAC-OCI com logo oficial do SUS, Ficha de Contrarreferência e Cartão de Itinerário do Paciente, com zoom dinâmico (50% a 250%) sem afetar o restante da tela.',
        module: 'OCIs / Documentos',
      },
      {
        type: 'feat',
        title: 'Indicadores Oficiais SES/PB (PMAE) e Metas PAR',
        description:
          'Novo painel gerencial com os 4 indicadores oficiais da SES/PB (Conclusão, Produtividade, Oferta Pactuada e Absenteísmo), tempo médio de conclusão (Lead Time) e cadastro anual de metas PAR por OCI.',
        module: 'OCIs / Indicadores',
      },
      {
        type: 'feat',
        title: 'Nova Base CMED de Medicamentos com Dosagem e Apresentação',
        description:
          'Importação direta do JSON completo da lista CMED (ANVISA) com extração automática de dosagens, apresentações e busca otimizada sem duplicidades no autocomplete de prescrição médica.',
        module: 'Medicamentos / Prescrição',
      },
      {
        type: 'fix',
        title: 'Alinhamento de fundo em modais do sistema',
        description:
          'Corrigido o espaçamento superior que deixava uma faixa descoberta no fundo escurecido (backdrop) dos modais em telas com layout espaçado.',
        module: 'Interface',
      },
    ],
  },
  {
    version: '1.11.0',
    date: '11 de dezembro de 2026',
    summary: 'Importação seletiva do e-SUS Regulação e sincronização otimizada.',
    items: [
      {
        type: 'feat',
        title: 'Importação Seletiva do e-SUS Regulação',
        description:
          'Agora é possível escolher individualmente quais dados importar: Pacientes (incluindo solicitações finalizadas e excluindo óbitos), Médicos, Procedimentos, Solicitações e Unidades (CNES).',
        module: 'Importação e-SUS',
      },
      {
        type: 'perf',
        title: 'Sincronização direta com o e-SUS Regulação',
        description:
          'Importação, Agenda & Recepção e checagem de conflitos em Escalas agora realizam a consulta diretamente pelo navegador, garantindo maior estabilidade e rapidez na comunicação com o e-SUS.',
        module: 'Regulação / Recepção / Escalas',
      },
    ],
  },
  {
    version: '1.10.0',
    date: '10 de dezembro de 2026',
    summary: 'Anexos mais rápidos em nuvem e melhorias de desempenho nas consultas.',
    items: [
      {
        type: 'perf',
        title: 'Armazenamento otimizado de anexos médicos',
        description:
          'Upload e visualização de exames e anexos muito mais rápidos, mantendo compatibilidade com todos os arquivos anteriores.',
        module: 'Prontuário / Anexos',
      },
      {
        type: 'fix',
        title: 'Agilidade nas consultas de CNES e SIGTAP',
        description:
          'Corrigido o reaproveitamento de sessão nas consultas da API Integra SUS, reduzindo o tempo de carregamento ao buscar procedimentos e profissionais.',
        module: 'Integra SUS',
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
