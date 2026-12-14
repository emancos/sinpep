import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Activity,
  Clock,
  CheckCircle2,
  Building2,
  Globe2,
  Eye,
  SlidersHorizontal,
  Columns3,
  Table2,
  ArrowRight,
  BarChart3,
  Hash,
  Upload,
  X,
  FileText,
  Star,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  ociService,
  formatOciStatus,
  type OciApacNumbersResponse,
  type OciDefinition,
  type OciEpisode,
  type OciKanbanColumn,
} from '../../services/oci';
import { formatDateShortBR } from '../../components/OciPrint/OciPrintUtils';
import { useAuthStore } from '../../store/useAuthStore';

const SLA_BADGES: Record<string, string> = {
  VERDE: 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700',
  AMARELO: 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700',
  VERMELHO: 'bg-red-100 text-red-800 border border-red-300 dark:bg-red-900/50 dark:text-red-300 dark:border-red-700',
};

const SLA_CARD_ACCENT: Record<string, string> = {
  VERDE: 'border-l-emerald-500',
  AMARELO: 'border-l-amber-500',
  VERMELHO: 'border-l-red-500',
};

const KANBAN_COL_THEME: Record<string, { topBorder: string; dot: string; countBg: string }> = {
  SOLICITADA: {
    topBorder: 'border-t-slate-500',
    dot: 'bg-slate-500',
    countBg: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
  },
  AUTORIZADA: {
    topBorder: 'border-t-sky-500',
    dot: 'bg-sky-500',
    countBg: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
  },
  EM_EXECUCAO: {
    topBorder: 'border-t-blue-600',
    dot: 'bg-blue-600',
    countBg: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200',
  },
  AGUARDANDO_EXAMES: {
    topBorder: 'border-t-amber-500',
    dot: 'bg-amber-500',
    countBg: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
  },
  AGUARDANDO_RETORNO: {
    topBorder: 'border-t-violet-500',
    dot: 'bg-violet-500',
    countBg: 'bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200',
  },
  PRONTA_FATURAMENTO: {
    topBorder: 'border-t-teal-600',
    dot: 'bg-teal-600',
    countBg: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200',
  },
  FATURADA: {
    topBorder: 'border-t-emerald-600',
    dot: 'bg-emerald-600',
    countBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  },
};

export const OciListPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeProfile, permissions } = useAuthStore();
  const normProfile = String(activeProfile?.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const canManageApac = Boolean(
    permissions?.includes('admin:access') ||
      normProfile.includes('administrador') ||
      normProfile.includes('regulador') ||
      normProfile.includes('coordenador'),
  );

  const [activeTab, setActiveTab] = useState<'KANBAN' | 'EPISODES' | 'CATALOG' | 'APAC_NUMBERS'>('KANBAN');
  const [selectedCatalogDef, setSelectedCatalogDef] = useState<OciDefinition | null>(null);
  const [apacData, setApacData] = useState<OciApacNumbersResponse | null>(null);
  const [apacStatusFilter, setApacStatusFilter] = useState<string>('ALL');
  const [apacSearch, setApacSearch] = useState('');
  const [importingApac, setImportingApac] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [lanePageSize, setLanePageSize] = useState<number>(6);
  const [lanePages, setLanePages] = useState<Record<string, number>>({});
  const [openLanes, setOpenLanes] = useState<Record<string, boolean>>({
    SOLICITADA: true,
    AUTORIZADA: true,
    EM_EXECUCAO: true,
    AGUARDANDO_EXAMES: true,
    AGUARDANDO_RETORNO: true,
    PRONTA_FATURAMENTO: true,
    FATURADA: false,
  });
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('');
  const [slaFilter, setSlaFilter] = useState<'' | 'VERDE' | 'AMARELO' | 'VERMELHO'>('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLanePages({});
  }, [scopeFilter, specialtyFilter, slaFilter, search, lanePageSize]);
  const [episodes, setEpisodes] = useState<OciEpisode[]>([]);
  const [kanbanColumns, setKanbanColumns] = useState<OciKanbanColumn[]>([]);
  const [definitions, setDefinitions] = useState<OciDefinition[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    municipal: 0,
    regional: 0,
    active: 0,
    slaCritical: 0,
    readyForApac: 0,
  });
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [kanbanRes, epRes, defsRes] = await Promise.all([
        ociService.getKanbanBoard({
          executionScope: scopeFilter || undefined,
          specialtyArea: specialtyFilter || undefined,
          slaSemaphore: slaFilter || undefined,
          search: search || undefined,
        }),
        ociService.listEpisodes({
          executionScope: scopeFilter || undefined,
          specialtyArea: specialtyFilter || undefined,
          search: search || undefined,
        }),
        ociService.listDefinitions({
          specialtyArea: specialtyFilter || undefined,
          scope: scopeFilter || undefined,
          search: search || undefined,
        }),
      ]);
      setKanbanColumns(kanbanRes.columns);
      setEpisodes(
        slaFilter ? epRes.items.filter((e) => e.sla.semaphore === slaFilter) : epRes.items,
      );
      setSummary(epRes.summary);
      setDefinitions(defsRes);
    } catch (err) {
      console.error('Erro ao carregar dados de OCI:', err);
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, specialtyFilter, slaFilter, search]);

  const NEXT_KANBAN_STEP: Record<string, { status: string; label: string }> = {
    SOLICITADA: { status: 'EM_EXECUCAO', label: 'Iniciar Execução' },
    AUTORIZADA: { status: 'EM_EXECUCAO', label: 'Iniciar Execução' },
    EM_EXECUCAO: { status: 'AGUARDANDO_EXAMES', label: 'Mover p/ Exames' },
    AGUARDANDO_EXAMES: { status: 'AGUARDANDO_RETORNO', label: 'Mover p/ Retorno' },
  };

  const handleQuickTransition = async (epId: string, nextStatus: string) => {
    try {
      await ociService.transitionEpisodeStatus(epId, nextStatus);
      loadData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Erro ao mover cartão no Kanban.');
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadApacNumbers = useCallback(async () => {
    if (!canManageApac) return;
    try {
      const res = await ociService.listApacNumbers({
        status: apacStatusFilter,
        search: apacSearch || undefined,
        limit: 200,
      });
      setApacData(res);
    } catch (err) {
      console.error('Erro ao carregar numeração APAC:', err);
    }
  }, [canManageApac, apacStatusFilter, apacSearch]);

  useEffect(() => {
    if (activeTab === 'APAC_NUMBERS') {
      if (!canManageApac) {
        setActiveTab('KANBAN');
        return;
      }
      loadApacNumbers();
    }
  }, [activeTab, canManageApac, loadApacNumbers]);

  const handleImportApacFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingApac(true);
    setImportFeedback(null);
    try {
      const res = await ociService.importApacRangeTxt(file);
      setImportFeedback(
        `Faixa importada (${res.rangeStart} até ${res.rangeEnd}): ${res.insertedCount} novos números adicionados` +
          (res.skippedCount > 0 ? `, ${res.skippedCount} já existentes ignorados.` : '.'),
      );
      await loadApacNumbers();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Erro ao importar arquivo de faixa APAC (.txt).');
    } finally {
      setImportingApac(false);
    }
  };

  const handleToggleDefScope = async (def: OciDefinition) => {
    const nextScope = def.defaultExecutionScope === 'MUNICIPAL' ? 'REGIONAL_EXTERNA' : 'MUNICIPAL';
    try {
      await ociService.updateDefinitionScope(def.id, { defaultExecutionScope: nextScope });
      loadData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Apenas administradores podem alterar o escopo.');
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-blue-600" />
            Gestão de OCIs (PMAE / Agora Tem Especialistas)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Acompanhamento integrado de episódios municipais e referenciados, prazos SLA (30/60d) e documentos APAC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('KANBAN')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'KANBAN'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kanban NGC
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('EPISODES')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'EPISODES'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Tabela
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CATALOG')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'CATALOG'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Catálogo ({definitions.length})
            </button>
            {canManageApac && (
              <button
                type="button"
                onClick={() => setActiveTab('APAC_NUMBERS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                  activeTab === 'APAC_NUMBERS'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
                Numeração APAC
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate('/oci/indicators')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 flex items-center gap-1.5 transition"
          >
            <BarChart3 className="w-4 h-4" />
            Indicadores PMAE & PAR
          </button>
          <button
            type="button"
            onClick={() => navigate('/oci/new')}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Nova Solicitação OCI
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500">Episódios Ativos</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{summary.active}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" /> Execução Municipal
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
            {summary.municipal}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Globe2 className="w-3.5 h-3.5" /> Referência Regional
          </p>
          <p className="text-2xl font-extrabold text-slate-700 dark:text-slate-300 mt-1">
            {summary.regional}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-amber-600 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> SLA Atenção / Crítico
          </p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{summary.slaCritical}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-sky-600 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Prontas p/ APAC
          </p>
          <p className="text-2xl font-extrabold text-sky-600 mt-1">{summary.readyForApac}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por paciente, CPF, protocolo, APAC ou código SIGTAP..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>

        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
        >
          <option value="">Todos os Escopos</option>
          <option value="MUNICIPAL">Execução Municipal (São Bento)</option>
          <option value="REGIONAL_EXTERNA">Referência Regional (PAR)</option>
        </select>

        <select
          value={specialtyFilter}
          onChange={(e) => setSpecialtyFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
        >
          <option value="">Todas Especialidades</option>
          <option value="CARDIOLOGIA">Cardiologia</option>
          <option value="ORTOPEDIA">Ortopedia</option>
          <option value="ONCOLOGIA">Oncologia</option>
          <option value="OFTALMOLOGIA">Oftalmologia</option>
          <option value="OTORRINOLARINGOLOGIA">Otorrinolaringologia</option>
          <option value="GINECOLOGIA">Ginecologia</option>
        </select>

        <select
          value={slaFilter}
          onChange={(e) => setSlaFilter(e.target.value as any)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
        >
          <option value="">Todos os SLAs</option>
          <option value="VERMELHO">🔴 Crítico / Atrasado</option>
          <option value="AMARELO">🟡 Atenção (≥ 60%)</option>
          <option value="VERDE">🟢 No Prazo</option>
        </select>
      </div>

      {/* Conteúdo Principal */}
      {activeTab === 'KANBAN' ? (
        <div className="space-y-3">
          {/* Barra de controle das raias (itens por página + expandir/recolher) */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold">Itens por página (por etapa):</span>
              <select
                value={lanePageSize}
                onChange={(e) => setLanePageSize(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value={6}>6 itens</option>
                <option value={9}>9 itens</option>
                <option value={12}>12 itens</option>
                <option value={24}>24 itens</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  kanbanColumns.forEach((c) => {
                    next[c.key] = c.items.length > 0;
                  });
                  setOpenLanes(next);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              >
                Expandir etapas com itens
              </button>
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  kanbanColumns.forEach((c) => {
                    next[c.key] = false;
                  });
                  setOpenLanes(next);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              >
                Recolher todas
              </button>
            </div>
          </div>

          {/* Raias Verticais Expansíveis (Zero Scroll Horizontal) */}
          <div className="space-y-3">
            {kanbanColumns.map((col) => {
              const theme = KANBAN_COL_THEME[col.key] || KANBAN_COL_THEME.SOLICITADA;
              const hasItems = col.items.length > 0;
              const isOpen = openLanes[col.key] !== undefined ? openLanes[col.key] : hasItems && col.key !== 'FATURADA';
              const totalPages = Math.max(1, Math.ceil(col.items.length / lanePageSize));
              const currentPage = Math.min(lanePages[col.key] || 1, totalPages);
              const startIdx = (currentPage - 1) * lanePageSize;
              const pagedItems = col.items.slice(startIdx, startIdx + lanePageSize);
              const criticalInLane = col.items.filter((i) => i.sla.semaphore === 'VERMELHO').length;

              return (
                <div
                  key={col.key}
                  className={`rounded-2xl border border-slate-300 dark:border-slate-700 border-l-4 ${theme.topBorder.replace('border-t-', 'border-l-')} bg-white dark:bg-slate-900 shadow-sm overflow-hidden`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenLanes((prev) => ({
                        ...prev,
                        [col.key]: !isOpen,
                      }))
                    }
                    className="w-full px-4 py-3 bg-slate-50/90 dark:bg-slate-800/80 hover:bg-slate-100/90 dark:hover:bg-slate-800 flex flex-wrap items-center justify-between gap-2 text-left transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${theme.dot}`} />
                      <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                        {col.title}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold shrink-0 ${theme.countBg}`}
                      >
                        {col.count}
                      </span>
                      {criticalInLane > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300">
                          {criticalInLane} SLA crítico
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                      {!hasItems && !loading ? (
                        <span className="font-medium text-slate-400">Vazia</span>
                      ) : (
                        <span>{isOpen ? 'Recolher' : 'Expandir'}</span>
                      )}
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-950/40 space-y-4">
                      {loading ? (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-800/40 py-6 px-4 text-center">
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Carregando episódios...
                          </p>
                        </div>
                      ) : col.items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/40 py-5 px-4 text-center">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Nenhum episódio nesta etapa com os filtros atuais.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            {pagedItems.map((ep) => {
                              const quickNext = NEXT_KANBAN_STEP[ep.status];
                              const done = ep.mandatoryProgress?.done ?? 0;
                              const total = ep.mandatoryProgress?.total ?? 0;
                              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                              const cardAccent =
                                SLA_CARD_ACCENT[ep.sla.semaphore] || SLA_CARD_ACCENT.VERDE;

                              return (
                                <div
                                  key={ep.id}
                                  className={`p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300/90 dark:border-slate-700 border-l-4 ${cardAccent} shadow-sm hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 space-y-2.5 transition-all`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[11px] font-extrabold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                      {ep.protocolNumber}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                        SLA_BADGES[ep.sla.semaphore] || SLA_BADGES.VERDE
                                      }`}
                                    >
                                      {ep.sla.daysRemaining >= 0
                                        ? `${ep.sla.daysRemaining}d rest.`
                                        : `${Math.abs(ep.sla.daysRemaining)}d atraso`}
                                    </span>
                                  </div>

                                  <div>
                                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                      {ep.patient?.name}
                                    </p>
                                    <p className="text-[11px] text-blue-700 dark:text-blue-400 font-semibold truncate mt-0.5">
                                      {ep.definition?.formattedCode} • {ep.definition?.name}
                                    </p>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[10px]">
                                      <span
                                        className={`px-2 py-0.5 rounded font-extrabold ${
                                          ep.executionScope === 'MUNICIPAL'
                                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700'
                                            : 'bg-slate-200 text-slate-800 border border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600'
                                        }`}
                                      >
                                        {ep.executionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'}
                                      </span>
                                      <span className="font-bold text-slate-700 dark:text-slate-300">
                                        Obrigatórios: {done}/{total}
                                      </span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/oci/${ep.id}`)}
                                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition"
                                    >
                                      Gerenciar / Combo
                                    </button>
                                    {quickNext && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickTransition(ep.id, quickNext.status)}
                                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 transition"
                                        title={quickNext.label}
                                      >
                                        Avançar <ArrowRight className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Paginação da Raia */}
                          {totalPages > 1 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                              <span className="text-slate-600 dark:text-slate-400 font-medium">
                                Mostrando {startIdx + 1}–{Math.min(startIdx + lanePageSize, col.items.length)} de{' '}
                                <strong>{col.items.length}</strong> episódios
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={currentPage <= 1}
                                  onClick={() =>
                                    setLanePages((prev) => ({
                                      ...prev,
                                      [col.key]: Math.max(1, currentPage - 1),
                                    }))
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                  Anterior
                                </button>
                                <span className="px-2 font-bold text-slate-700 dark:text-slate-200">
                                  Página {currentPage} de {totalPages}
                                </span>
                                <button
                                  type="button"
                                  disabled={currentPage >= totalPages}
                                  onClick={() =>
                                    setLanePages((prev) => ({
                                      ...prev,
                                      [col.key]: Math.min(totalPages, currentPage + 1),
                                    }))
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                                >
                                  Próxima
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'EPISODES' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="px-4 py-3">Protocolo / Escopo</th>
                  <th className="px-4 py-3">Paciente</th>
                  <th className="px-4 py-3">OCI (SIGTAP)</th>
                  <th className="px-4 py-3">Obrigatórios</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Carregando episódios OCI...
                    </td>
                  </tr>
                ) : episodes.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Nenhum episódio OCI encontrado. Clique em <strong>Nova Solicitação OCI</strong> para iniciar.
                    </td>
                  </tr>
                ) : (
                  episodes.map((ep) => (
                    <tr key={ep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {ep.protocolNumber}
                        </div>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ep.executionScope === 'MUNICIPAL'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {ep.executionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {ep.patient?.name}
                        </div>
                        <div className="text-xs text-slate-500">CPF: {ep.patient?.cpf || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-mono text-blue-600 dark:text-blue-400">
                          {ep.definition?.formattedCode}
                        </div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300 max-w-xs truncate">
                          {ep.definition?.name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {ep.mandatoryProgress
                          ? `${ep.mandatoryProgress.done}/${ep.mandatoryProgress.total}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            SLA_BADGES[ep.sla.semaphore] || SLA_BADGES.VERDE
                          }`}
                        >
                          {ep.sla.daysRemaining >= 0
                            ? `${ep.sla.daysRemaining}d rest.`
                            : `${Math.abs(ep.sla.daysRemaining)}d atraso`}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Até {formatDateShortBR(ep.slaDeadlineDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
                          {formatOciStatus(ep.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/oci/${ep.id}`)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Gerenciar / Docs
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'APAC_NUMBERS' && canManageApac ? (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Hash className="w-4 h-4 text-blue-600" />
                Faixas Oficiais de Numeração APAC-OCI (NUPRO / SES-PB)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Importe o arquivo .txt oficial da SES/PB. Novas OCIs Municipais recebem automaticamente o próximo número disponível.
              </p>
            </div>
            <label className="px-4 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 cursor-pointer shadow-sm">
              <Upload className="w-4 h-4" />
              {importingApac ? 'Importando...' : 'Importar Arquivo .txt de Faixa'}
              <input
                type="file"
                accept=".txt,text/plain"
                onChange={handleImportApacFile}
                disabled={importingApac}
                className="hidden"
              />
            </label>
          </div>

          {importFeedback && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between">
              <span>{importFeedback}</span>
              <button type="button" onClick={() => setImportFeedback(null)} className="text-emerald-700 hover:underline">
                Fechar
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500">Total Importado</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{apacData?.summary.total ?? 0}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-emerald-600">Disponíveis</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1">{apacData?.summary.available ?? 0}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-blue-600">Em Uso em OCIs</p>
              <p className="text-2xl font-extrabold text-blue-600 mt-1">{apacData?.summary.inUse ?? 0}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500">Lotes / Ofícios</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{apacData?.summary.batchesCount ?? 0}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={apacSearch}
                  onChange={(e) => setApacSearch(e.target.value)}
                  placeholder="Buscar número da APAC (ex: 252670087701)..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={apacStatusFilter}
                onChange={(e) => setApacStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="ALL">Todos os Status</option>
                <option value="DISPONIVEL">Disponíveis</option>
                <option value="EM_USO">Em Uso</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-4 py-3">Número APAC</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">OCI Vinculada</th>
                    <th className="px-4 py-3">Paciente</th>
                    <th className="px-4 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {!apacData || apacData.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Nenhum número de APAC encontrado. Clique em <strong>Importar Arquivo .txt de Faixa</strong> para carregar a numeração oficial.
                      </td>
                    </tr>
                  ) : (
                    apacData.items.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                          {row.apacNumber}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              row.status === 'DISPONIVEL'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                            }`}
                          >
                            {row.status === 'DISPONIVEL' ? 'DISPONÍVEL' : 'EM USO'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                          {row.episode?.protocolNumber || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {row.episode?.patientName || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {row.episode ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/oci/${row.episode!.id}`)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            >
                              Abrir OCI
                            </button>
                          ) : (
                            <span className="text-slate-400">Livre</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="px-4 py-3">Código SIGTAP</th>
                  <th className="px-4 py-3">Especialidade</th>
                  <th className="px-4 py-3">Nome da OCI</th>
                  <th className="px-4 py-3">Exames / Proc.</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Escopo de Execução</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {definitions.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedCatalogDef(d)}
                    className="hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition"
                    title="Clique para ver os exames e procedimentos vinculados a esta OCI"
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-blue-600 dark:text-blue-400">
                      {d.formattedCode}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                      {d.specialtyArea}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900 dark:text-white font-medium">{d.name}</td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                        {d.procedures?.length ?? 0} itens
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{d.slaDays} dias</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleDefScope(d);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                          d.defaultExecutionScope === 'MUNICIPAL'
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200'
                        }`}
                        title="Clique para alternar entre Municipal e Regional (Admin)"
                      >
                        {d.defaultExecutionScope === 'MUNICIPAL'
                          ? 'MUNICIPAL (São Bento)'
                          : 'REGIONAL (PAR)'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Detalhes e Exames Vinculados à OCI do Catálogo */}
      {selectedCatalogDef && (
        <div
          className="fixed inset-0 z-50 !mt-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedCatalogDef(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300">
                    {selectedCatalogDef.formattedCode}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    {selectedCatalogDef.specialtyArea}
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    SLA: {selectedCatalogDef.slaDays} dias
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-1.5">
                  {selectedCatalogDef.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCatalogDef(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500 block">Escopo Padrão</span>
                  <strong className="text-slate-900 dark:text-white">
                    {selectedCatalogDef.defaultExecutionScope === 'MUNICIPAL' ? 'Municipal (São Bento)' : 'Regional (PAR)'}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500 block">Faixa Etária</span>
                  <strong className="text-slate-900 dark:text-white">
                    {selectedCatalogDef.minAge ?? 0} a {selectedCatalogDef.maxAge ?? 130} anos
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500 block">Restrição de Sexo</span>
                  <strong className="text-slate-900 dark:text-white">
                    {selectedCatalogDef.genderAllowed === 'F'
                      ? 'Feminino'
                      : selectedCatalogDef.genderAllowed === 'M'
                        ? 'Masculino'
                        : 'Ambos'}
                  </strong>
                </div>
              </div>

              {selectedCatalogDef.clinicalCriteria && selectedCatalogDef.clinicalCriteria.length > 0 && (
                <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                  <p className="text-xs font-bold text-blue-900 dark:text-blue-200 mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Critérios Clínicos de Inclusão
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {selectedCatalogDef.clinicalCriteria.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                  Exames e Procedimentos Vinculados ({selectedCatalogDef.procedures?.length ?? 0})
                </h4>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <th className="px-3 py-2">SIGTAP</th>
                        <th className="px-3 py-2">Procedimento / Exame</th>
                        <th className="px-3 py-2">Categoria</th>
                        <th className="px-3 py-2 text-right">Regra</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {(selectedCatalogDef.procedures || []).map((proc) => (
                        <tr key={proc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">
                            {proc.sigtapCode}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">
                            {proc.name}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                            {proc.category}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {proc.isMandatory ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                <Star className="w-3 h-3 fill-current" />
                                OBRIGATÓRIO
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                Facultativo
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedCatalogDef(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
