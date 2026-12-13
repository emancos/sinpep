import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Target,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Save,
  Building2,
  Globe2,
} from 'lucide-react';
import {
  ociService,
  type OciIndicatorMetric,
  type OciIndicatorsResponse,
  type OciParTargetRow,
} from '../../services/oci';

const OUTCOME_LABELS: Record<string, string> = {
  ALTA_APS: 'Alta com Contrarreferência à APS (UBS)',
  PROGRESSAO_OCI: 'Progressão para outra OCI',
  CIRURGICO: 'Encaminhamento Cirúrgico (Opera Paraíba)',
  PARAIBA_CONTRA_CANCER: 'Programa Paraíba Contra o Câncer',
  AMBULATORIO_ESPECIALIZADO: 'Ambulatório Especializado',
  OUTRO: 'Outros Desfechos',
};

function getCurrentCompetency(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const OciIndicatorsPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'DASHBOARD' | 'PAR_TARGETS'>('DASHBOARD');
  const [competency, setCompetency] = useState(getCurrentCompetency());
  const [scopeFilter, setScopeFilter] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('');

  const [data, setData] = useState<OciIndicatorsResponse | null>(null);
  const [parRows, setParRows] = useState<OciParTargetRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { plannedQuantity: number; offeredSlots: number }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [indRes, parRes] = await Promise.all([
        ociService.getPmaeIndicators({
          competency,
          executionScope: scopeFilter || undefined,
          specialtyArea: specialtyFilter || undefined,
        }),
        ociService.listParTargets(competency),
      ]);
      setData(indRes);
      setParRows(parRes.items);
      const nextDrafts: Record<string, { plannedQuantity: number; offeredSlots: number }> = {};
      for (const row of parRes.items) {
        nextDrafts[row.ociDefinitionId] = {
          plannedQuantity: row.plannedQuantity,
          offeredSlots: row.offeredSlots,
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      console.error('Erro ao carregar indicadores PMAE:', err);
    } finally {
      setLoading(false);
    }
  }, [competency, scopeFilter, specialtyFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveTarget = async (row: OciParTargetRow) => {
    const draft = drafts[row.ociDefinitionId];
    if (!draft) return;
    setSavingId(row.ociDefinitionId);
    setFeedback('');
    try {
      await ociService.upsertParTarget({
        ociDefinitionId: row.ociDefinitionId,
        competency,
        plannedQuantity: Number(draft.plannedQuantity) || 0,
        offeredSlots: Number(draft.offeredSlots) || 0,
      });
      setFeedback(`Meta PAR salva para ${row.formattedCode} (${competency}).`);
      await loadAll();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Erro ao salvar meta PAR.');
    } finally {
      setSavingId(null);
    }
  };

  const indicatorCards: OciIndicatorMetric[] = data
    ? [
        data.indicators.schedulingRate,
        data.indicators.absenteeismRate,
        data.indicators.overloadRate,
        data.indicators.parAchievementRate,
      ]
    : [];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/oci')}
            className="mt-0.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition shrink-0"
            title="Voltar para Gestão de OCIs"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-blue-600" />
              Indicadores Oficiais PMAE (SES/PB) & Metas PAR
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Monitoramento oficial dos 4 indicadores do Guia PMAE – Paraíba, tempo médio de conclusão (30/60d) e programação física do PAR
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('DASHBOARD')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'DASHBOARD'
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Painel dos 4 Indicadores
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PAR_TARGETS')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'PAR_TARGETS'
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Metas PAR ({competency})
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
            Competência (Mês/Ano)
          </label>
          <input
            type="month"
            value={competency}
            onChange={(e) => setCompetency(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
            Escopo
          </label>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            <option value="">Todos os Escopos</option>
            <option value="MUNICIPAL">Execução Municipal (São Bento)</option>
            <option value="REGIONAL_EXTERNA">Referência Regional (PAR)</option>
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
            Especialidade
          </label>
          <select
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            className="px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          Calculando indicadores PMAE...
        </div>
      ) : activeTab === 'DASHBOARD' && data ? (
        <>
          {/* 4 Indicadores Oficiais SES/PB */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {indicatorCards.map((ind) => (
              <div
                key={ind.code}
                className={`p-5 rounded-2xl bg-white dark:bg-slate-900 border-2 shadow-sm space-y-3 ${
                  ind.isWithinTarget
                    ? 'border-emerald-200 dark:border-emerald-800/70'
                    : 'border-amber-300 dark:border-amber-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      {ind.code} • {ind.periodicity}
                    </span>
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                      {ind.title}
                    </h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 inline-flex items-center gap-1 ${
                      ind.isWithinTarget
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                    }`}
                  >
                    {ind.isWithinTarget ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> Na Meta
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3" /> Atenção
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">
                    {ind.value.toFixed(1)}%
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    Meta: <strong className="text-slate-800 dark:text-slate-200">{ind.targetText}</strong>
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      ind.isWithinTarget ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, ind.value))}%` }}
                  />
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Base de cálculo: <strong>{ind.numerator}</strong> / <strong>{ind.denominator}</strong>
                </p>
              </div>
            ))}
          </div>

          {/* Lead Time & Distribuição */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                Tempo Médio de Conclusão (Lead Time)
              </h3>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <p className="text-[11px] text-slate-500 font-semibold">Oncologia (Teto 30d)</p>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {data.leadTime.oncologyAvgDays}d
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <p className="text-[11px] text-slate-500 font-semibold">Demais (Teto 60d)</p>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {data.leadTime.otherSpecialtiesAvgDays}d
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Conformidade SLA: <strong>{data.leadTime.withinSlaRate}%</strong> dentro do prazo ({data.leadTime.concludedCount} concluídas).
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Volume por Escopo (Opção C)
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" /> Municipal
                  </p>
                  <p className="text-2xl font-black text-emerald-800 dark:text-emerald-200 mt-1">
                    {data.scopeBreakdown.municipal}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-bold flex items-center gap-1">
                    <Globe2 className="w-3.5 h-3.5" /> Regional
                  </p>
                  <p className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-1">
                    {data.scopeBreakdown.regional}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Desfechos Registrados na Contrarreferência
              </h3>
              <div className="space-y-1.5 text-xs">
                {Object.entries(OUTCOME_LABELS).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-300 truncate pr-2">{label}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {data.outcomes[key] || 0}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tabela por Tipo de OCI */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Desempenho Detalhado por Tipo de OCI vs. Meta PAR ({competency})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-800/40 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-4 py-3">OCI (SIGTAP)</th>
                    <th className="px-4 py-3">Escopo</th>
                    <th className="px-3 py-3 text-center">Solic.</th>
                    <th className="px-3 py-3 text-center">Agend.</th>
                    <th className="px-3 py-3 text-center">Faltas</th>
                    <th className="px-3 py-3 text-center">Concluídas</th>
                    <th className="px-3 py-3 text-center">Meta PAR</th>
                    <th className="px-3 py-3 text-center">Alcance PAR</th>
                    <th className="px-3 py-3 text-center">Lead Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.byOci.map((row) => (
                    <tr key={row.ociDefinitionId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {row.formattedCode}
                        </div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">{row.name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.executionScope === 'MUNICIPAL'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {row.executionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-bold">{row.requested}</td>
                      <td className="px-3 py-3 text-center font-semibold">{row.scheduled}</td>
                      <td className="px-3 py-3 text-center font-semibold text-red-600">{row.absences}</td>
                      <td className="px-3 py-3 text-center font-bold text-emerald-700 dark:text-emerald-400">
                        {row.completed}
                      </td>
                      <td className="px-3 py-3 text-center font-bold">{row.plannedQuantity}</td>
                      <td className="px-3 py-3 text-center font-extrabold">
                        {row.plannedQuantity > 0 ? `${row.parAchievementPct}%` : '—'}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {row.avgLeadTimeDays > 0 ? `${row.avgLeadTimeDays}d` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* ================= ABA DE GESTÃO DE METAS PAR ================= */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Programação Física e Capacidade Ofertada (PAR — Competência {competency})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Defina a quantidade prevista no Plano de Ação Regional (Meta PAR) e a capacidade instalada ofertada para alimentar os Indicadores 3 e 4.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-800/40 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="px-4 py-3">OCI (SIGTAP)</th>
                  <th className="px-4 py-3">Escopo</th>
                  <th className="px-4 py-3">Meta PAR (Previstas)</th>
                  <th className="px-4 py-3">Capacidade Ofertada (Vagas)</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {parRows
                  .filter(
                    (r) =>
                      (!scopeFilter || r.defaultExecutionScope === scopeFilter) &&
                      (!specialtyFilter || r.specialtyArea === specialtyFilter),
                  )
                  .map((row) => {
                    const draft = drafts[row.ociDefinitionId] || {
                      plannedQuantity: row.plannedQuantity,
                      offeredSlots: row.offeredSlots,
                    };
                    return (
                      <tr key={row.ociDefinitionId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5">
                          <div className="font-mono font-bold text-blue-600 dark:text-blue-400">
                            {row.formattedCode}
                          </div>
                          <div className="font-medium text-slate-900 dark:text-white">{row.name}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              row.defaultExecutionScope === 'MUNICIPAL'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {row.defaultExecutionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="number"
                            min={0}
                            aria-label={`Meta PAR ${row.formattedCode}`}
                            value={draft.plannedQuantity}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [row.ociDefinitionId]: {
                                  ...draft,
                                  plannedQuantity: Math.max(0, Number(e.target.value)),
                                },
                              }))
                            }
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="number"
                            min={0}
                            aria-label={`Capacidade Ofertada ${row.formattedCode}`}
                            value={draft.offeredSlots}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [row.ociDefinitionId]: {
                                  ...draft,
                                  offeredSlots: Math.max(0, Number(e.target.value)),
                                },
                              }))
                            }
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSaveTarget(row)}
                            disabled={savingId === row.ociDefinitionId}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white inline-flex items-center gap-1"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingId === row.ociDefinitionId ? 'Salvando...' : 'Salvar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
