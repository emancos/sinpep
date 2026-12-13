import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
} from 'lucide-react';
import { ociService, type OciDefinition, type OciEpisode } from '../../services/oci';
import { OciEpisodeDetailModal } from './OciEpisodeDetailModal';
import { formatDateShortBR } from '../../components/OciPrint/OciPrintUtils';

const SLA_BADGES: Record<string, string> = {
  VERDE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  AMARELO: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  VERMELHO: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

export const OciListPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<'EPISODES' | 'CATALOG'>('EPISODES');
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [episodes, setEpisodes] = useState<OciEpisode[]>([]);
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
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);

  useEffect(() => {
    const state = location.state as { createdEpisodeId?: string } | null;
    if (state?.createdEpisodeId) {
      setSelectedEpisodeId(state.createdEpisodeId);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [epRes, defsRes] = await Promise.all([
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
      setEpisodes(epRes.items);
      setSummary(epRes.summary);
      setDefinitions(defsRes);
    } catch (err) {
      console.error('Erro ao carregar dados de OCI:', err);
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, specialtyFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'EPISODES' ? 'CATALOG' : 'EPISODES')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeTab === 'EPISODES' ? `Catálogo (${definitions.length} OCIs)` : 'Voltar aos Episódios'}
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
      </div>

      {/* Conteúdo Principal */}
      {activeTab === 'EPISODES' ? (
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
                          {ep.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedEpisodeId(ep.id)}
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
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="px-4 py-3">Código SIGTAP</th>
                  <th className="px-4 py-3">Especialidade</th>
                  <th className="px-4 py-3">Nome da OCI</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Escopo de Execução</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {definitions.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono font-bold text-blue-600 dark:text-blue-400">
                      {d.formattedCode}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                      {d.specialtyArea}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900 dark:text-white font-medium">{d.name}</td>
                    <td className="px-4 py-2.5 font-semibold">{d.slaDays} dias</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleDefScope(d)}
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

      <OciEpisodeDetailModal
        episodeId={selectedEpisodeId}
        onClose={() => setSelectedEpisodeId(null)}
        onUpdated={loadData}
      />
    </div>
  );
};
