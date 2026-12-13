import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileCheck,
  FileText,
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  MapPin,
  UserX,
  BadgeCheck,
} from 'lucide-react';
import {
  ociService,
  type OciDefinition,
  type OciEpisode,
  type OciEpisodeItem,
} from '../../services/oci';
import { OciApacPrintModal } from '../../components/OciPrint/OciApacPrintModal';
import { OciCounterReferralPrintModal } from '../../components/OciPrint/OciCounterReferralPrintModal';
import { OciRequestPrintModal } from '../../components/OciPrint/OciRequestPrintModal';
import { OciItineraryPrintModal } from '../../components/OciPrint/OciItineraryPrintModal';
import { ScheduleOciItemModal } from './ScheduleOciItemModal';
import {
  formatCompetencyBR,
  formatCpf,
  formatDateShortBR,
} from '../../components/OciPrint/OciPrintUtils';

export const OciEpisodeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [episode, setEpisode] = useState<OciEpisode | null>(null);
  const [allDefs, setAllDefs] = useState<OciDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form de autorização NGR
  const [apacNumber, setApacNumber] = useState('');
  const [sisregKey, setSisregKey] = useState('');
  const [extUnitName, setExtUnitName] = useState('');
  const [extUnitCnes, setExtUnitCnes] = useState('');

  // Form de conclusão / contrarreferência
  const [outcomeType, setOutcomeType] = useState<
    | 'ALTA_APS'
    | 'PROGRESSAO_OCI'
    | 'CIRURGICO'
    | 'PARAIBA_CONTRA_CANCER'
    | 'AMBULATORIO_ESPECIALIZADO'
    | 'OUTRO'
  >('ALTA_APS');
  const [outcomeDetails, setOutcomeDetails] = useState('');
  const [orientations, setOrientations] = useState('');
  const [nextOciDefId, setNextOciDefId] = useState('');

  // Modais de impressão A4 e agendamento coordenado
  const [printModal, setPrintModal] = useState<'NONE' | 'APAC' | 'CR' | 'REQ' | 'ITINERARY'>('NONE');
  const [schedulingItem, setSchedulingItem] = useState<OciEpisodeItem | null>(null);
  const [billingNotes, setBillingNotes] = useState('');
  const [billingSubmitting, setBillingSubmitting] = useState(false);

  const loadEpisode = useCallback(async (epId: string) => {
    setLoading(true);
    setError('');
    try {
      const [ep, defs] = await Promise.all([
        ociService.getEpisodeById(epId),
        ociService.listDefinitions(),
      ]);
      setEpisode(ep);
      setAllDefs(defs);
      setApacNumber(ep.apacNumber || '');
      setSisregKey(ep.sisregKey || '');
      setExtUnitName(ep.externalExecutingUnitName || '');
      setExtUnitCnes(ep.externalExecutingUnitCnes || '');
      setOrientations(ep.counterReferralOrientations || '');
      if (ep.outcomeType) setOutcomeType(ep.outcomeType as any);
      setOutcomeDetails(ep.outcomeDetails || '');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao carregar episódio OCI.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (id) loadEpisode(id);
  }, [id, loadEpisode]);

  const handleAuthorize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!episode) return;
    setError('');
    setSuccessMsg('');
    try {
      const updated = await ociService.authorizeEpisode(episode.id, {
        apacNumber: apacNumber || undefined,
        sisregKey: sisregKey || undefined,
        externalExecutingUnitName: extUnitName || undefined,
        externalExecutingUnitCnes: extUnitCnes || undefined,
      });
      setEpisode(updated);
      setSuccessMsg('OCI autorizada! Validade de 2 competências calculada automaticamente.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao autorizar OCI.');
    }
  };

  const handleToggleItem = async (itemId: string, nextStatus: 'PENDENTE' | 'REALIZADO') => {
    if (!episode) return;
    setError('');
    try {
      const updated = await ociService.updateEpisodeItem(episode.id, itemId, {
        status: nextStatus,
        performedAt: nextStatus === 'REALIZADO' ? new Date().toISOString().slice(0, 10) : undefined,
      });
      setEpisode(updated);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao atualizar procedimento.');
    }
  };

  const handleRecordAbsence = async (itemId: string) => {
    if (!episode) return;
    const reason = window.prompt(
      'Motivo da falta / observação para busca ativa da UBS:',
      'Paciente não compareceu ao agendamento.',
    );
    if (reason === null) return;
    setError('');
    setSuccessMsg('');
    try {
      const updated = await ociService.recordItemAbsence(episode.id, itemId, { reason });
      setEpisode(updated);
      setSuccessMsg(
        'Falta registrada e vaga liberada na escala. Episódio sinalizado para busca ativa.',
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao registrar falta.');
    }
  };

  const handleBillApac = async () => {
    if (!episode) return;
    setBillingSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await ociService.billEpisodeApac(episode.id, {
        billingNotes: billingNotes || undefined,
      });
      setEpisode(updated);
      setSuccessMsg(
        `APAC ${updated.apacNumber} faturada na competência ${updated.billingCompetency}!`,
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao fechar faturamento APAC.');
    } finally {
      setBillingSubmitting(false);
    }
  };

  const handleConclude = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!episode) return;
    setError('');
    setSuccessMsg('');
    try {
      const updated = await ociService.concludeEpisode(episode.id, {
        outcomeType,
        outcomeDetails: outcomeDetails || undefined,
        counterReferralOrientations: orientations,
        nextOciDefinitionId:
          outcomeType === 'PROGRESSAO_OCI' && nextOciDefId ? nextOciDefId : undefined,
      });
      setEpisode(updated);
      setSuccessMsg(
        updated.nextEpisode
          ? `OCI concluída e nova OCI de progressão aberta (${updated.nextEpisode.protocolNumber})!`
          : 'OCI concluída com sucesso! Contrarreferência e Laudo APAC prontos para impressão.',
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao concluir episódio OCI.');
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Cabeçalho da Página */}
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {episode?.protocolNumber || 'Episódio OCI'}
              </h1>
              {episode && (
                <>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      episode.executionScope === 'MUNICIPAL'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {episode.executionScope === 'MUNICIPAL' ? 'EXECUÇÃO MUNICIPAL' : 'REFERÊNCIA REGIONAL'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-[11px] font-bold">
                    {episode.status}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {episode?.definition?.formattedCode} — {episode?.definition?.name}
            </p>
          </div>
        </div>

        {/* Barra de Documentos Oficiais A4 */}
        {episode && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintModal('ITINERARY')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 flex items-center gap-1.5 transition"
            >
              <MapPin className="w-4 h-4" />
              Cartão Itinerário
            </button>
            <button
              type="button"
              onClick={() => setPrintModal('REQ')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1.5 transition"
            >
              <ClipboardList className="w-4 h-4" />
              Ficha Solicitação
            </button>
            <button
              type="button"
              onClick={() => setPrintModal('APAC')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 flex items-center gap-1.5 transition"
            >
              <FileCheck className="w-4 h-4" />
              Laudo APAC
            </button>
            <button
              type="button"
              onClick={() => setPrintModal('CR')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5 transition"
            >
              <FileText className="w-4 h-4" />
              Contrarreferência
            </button>
          </div>
        )}
      </div>

      {loading && (
        <div className="p-8 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          Carregando dados do episódio OCI...
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {episode && (
        <>
          {/* Cards de Resumo: Paciente, SLA e Auditoria APAC */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-slate-500">Paciente</p>
              <p className="font-bold text-sm text-slate-900 dark:text-white mt-1">
                {episode.patient?.name}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                CPF: {formatCpf(episode.patient?.cpf)} • CID: <strong>{episode.cid10Primary}</strong>
                {episode.cid10Secondary ? ` / ${episode.cid10Secondary}` : ''}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                UBS: {episode.requestingHealthCenter?.name || '—'}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Prazo SLA ({episode.definition?.slaDays} dias)
              </p>
              <div className="flex items-center gap-2 mt-1">
                <Clock className="w-4 h-4 text-blue-600" />
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  Limite: {formatDateShortBR(episode.slaDeadlineDate)}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {episode.sla.daysRemaining >= 0
                  ? `Restam ${episode.sla.daysRemaining} dias (${episode.sla.daysElapsed}d decorridos)`
                  : `Atrasado há ${Math.abs(episode.sla.daysRemaining)} dias`}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-slate-500">Auditoria APAC</p>
              <div className="flex items-center gap-1.5 mt-1 text-sm font-bold">
                <ShieldCheck
                  className={`w-4 h-4 ${
                    episode.apacAudit?.readyForBilling ? 'text-emerald-600' : 'text-amber-500'
                  }`}
                />
                <span className="text-slate-900 dark:text-white">
                  {episode.apacNumber ? `APAC ${episode.apacNumber}` : 'Sem nº APAC'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Validade:{' '}
                {episode.apacStartCompetency
                  ? `${formatCompetencyBR(episode.apacStartCompetency)} a ${formatCompetencyBR(episode.apacEndCompetency)}`
                  : 'Aguardando autorização NGR'}
              </p>
            </div>
          </div>

          {/* Checklist de Procedimentos & Agendamento Coordenado */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Checklist de Procedimentos da OCI (Agendamento Coordenado • Bloqueados no BPA-I)
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                Hipótese: {episode.clinicalHypothesis}
              </span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {(episode.items || []).map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-slate-500">{item.sigtapCode}</span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.procedureName}
                      </span>
                      {item.isMandatory && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold">
                          OBRIGATÓRIO
                        </span>
                      )}
                      {item.status === 'AGENDADO' && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-[10px] font-bold">
                          AGENDADO
                        </span>
                      )}
                      {item.status === 'FALTA' && (
                        <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 text-[10px] font-bold">
                          FALTA ({item.absenceCount || 1}x) • BUSCA ATIVA
                        </span>
                      )}
                    </div>
                    {item.scheduledDate && item.status !== 'REALIZADO' && (
                      <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">
                        📅 Agendado para {formatDateShortBR(item.scheduledDate)}
                        {item.scheduledTime ? ` às ${item.scheduledTime}` : ''}
                        {item.executingUnitName ? ` • ${item.executingUnitName}` : ''}
                      </p>
                    )}
                    {item.preparationNotes && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Preparo: {item.preparationNotes}
                      </p>
                    )}
                    {item.performedAt && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">
                        ✓ Realizado em {formatDateShortBR(item.performedAt)}
                        {item.resultSummary ? ` — ${item.resultSummary}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.status !== 'REALIZADO' && (
                      <button
                        type="button"
                        onClick={() => setSchedulingItem(item)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 inline-flex items-center gap-1"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        {item.scheduledDate ? 'Remarcar' : 'Agendar Vaga'}
                      </button>
                    )}
                    {item.status === 'AGENDADO' && (
                      <button
                        type="button"
                        onClick={() => handleRecordAbsence(item.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 inline-flex items-center gap-1"
                        title="Registrar falta e liberar vaga na escala"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        Falta
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleItem(
                          item.id,
                          item.status === 'REALIZADO' ? 'PENDENTE' : 'REALIZADO',
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        item.status === 'REALIZADO'
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-300'
                      }`}
                    >
                      {item.status === 'REALIZADO' ? '✓ Realizado' : 'Marcar Realizado'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Autorização NGR e Conclusão lado a lado em telas grandes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Autorização NGR / APAC */}
            <form
              onSubmit={handleAuthorize}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm"
            >
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Autorização NGR (Nº APAC / SISREG & Validade 2 Competências)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={apacNumber}
                  onChange={(e) => setApacNumber(e.target.value)}
                  placeholder="Nº da Autorização APAC (ex: 2526200014891)"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={sisregKey}
                  onChange={(e) => setSisregKey(e.target.value)}
                  placeholder="Chave / Protocolo SISREG"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={extUnitName}
                  onChange={(e) => setExtUnitName(e.target.value)}
                  placeholder="Unidade Executante (Nome Fantasia)"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={extUnitCnes}
                  onChange={(e) => setExtUnitCnes(e.target.value)}
                  placeholder="CNES Executante (Hab. 38.01)"
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white transition"
                >
                  Salvar Autorização (2 Competências)
                </button>
              </div>
            </form>

            {/* Conclusão & Contrarreferência */}
            <form
              onSubmit={handleConclude}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm"
            >
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Conclusão & Contrarreferência para a UBS
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={outcomeType}
                  onChange={(e) => setOutcomeType(e.target.value as any)}
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ALTA_APS">Alta com retorno à Atenção Primária (APS)</option>
                  <option value="PROGRESSAO_OCI">Progressão para outra OCI</option>
                  <option value="CIRURGICO">Encaminhamento Cirúrgico (Opera Paraíba)</option>
                  <option value="PARAIBA_CONTRA_CANCER">Programa Paraíba Contra o Câncer</option>
                  <option value="AMBULATORIO_ESPECIALIZADO">
                    Acompanhamento em Ambulatório Especializado
                  </option>
                  <option value="OUTRO">Outro desfecho</option>
                </select>

                {outcomeType === 'PROGRESSAO_OCI' ? (
                  <select
                    value={nextOciDefId}
                    onChange={(e) => setNextOciDefId(e.target.value)}
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">(Opcional) Abrir próxima OCI automaticamente...</option>
                    {allDefs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.formattedCode} — {d.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={outcomeDetails}
                    onChange={(e) => setOutcomeDetails(e.target.value)}
                    placeholder="Detalhes do desfecho / encaminhamento"
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                )}
              </div>
              <textarea
                required
                rows={3}
                value={orientations}
                onChange={(e) => setOrientations(e.target.value)}
                placeholder="Orientações para a equipe da UBS (medicações, metas, sinais de alerta e quando reencaminhar)..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition"
                >
                  Concluir Episódio & Emitir Contrarreferência
                </button>
              </div>
            </form>
          </div>

          {/* Auditoria & Fechamento de Lote APAC (Execução Municipal) */}
          {episode.executionScope === 'MUNICIPAL' && (
            <div className="p-5 rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4" />
                  Auditoria Anti-Glosa & Fechamento de Lote APAC (Grupo 09)
                </h2>
                {episode.status === 'FATURADA' && (
                  <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">
                    FATURADA • Comp. {formatCompetencyBR(episode.billingCompetency)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <span
                    className={
                      episode.apacAudit?.hasValidCpf
                        ? 'text-emerald-600 font-bold'
                        : 'text-red-600 font-bold'
                    }
                  >
                    {episode.apacAudit?.hasValidCpf ? '✓ CPF Válido' : '✗ Sem CPF'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <span
                    className={
                      episode.apacAudit?.allMandatoryDone
                        ? 'text-emerald-600 font-bold'
                        : 'text-amber-600 font-bold'
                    }
                  >
                    {episode.apacAudit?.allMandatoryDone
                      ? '✓ Obrigatórios 100%'
                      : `⚠ ${episode.apacAudit?.mandatoryPendingCount} pendente(s)`}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <span
                    className={
                      episode.apacAudit?.hasApacNumber
                        ? 'text-emerald-600 font-bold'
                        : 'text-amber-600 font-bold'
                    }
                  >
                    {episode.apacAudit?.hasApacNumber
                      ? '✓ Nº APAC Informado'
                      : '⚠ Falta Nº APAC'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <span className="text-emerald-600 font-bold">✓ Bloqueado no BPA-I</span>
                </div>
              </div>

              {episode.status !== 'FATURADA' && (
                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                  <input
                    type="text"
                    value={billingNotes}
                    onChange={(e) => setBillingNotes(e.target.value)}
                    placeholder="Observação do faturamento / lote SIA-SUS (opcional)"
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleBillApac}
                    disabled={billingSubmitting || !episode.apacAudit?.readyForBilling}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white shrink-0 transition"
                  >
                    {billingSubmitting ? 'Faturando...' : 'Confirmar Faturamento APAC'}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modais apenas para visualização/impressão A4 e escolha de vaga */}
      <OciApacPrintModal
        isOpen={printModal === 'APAC'}
        onClose={() => setPrintModal('NONE')}
        episode={episode}
      />
      <OciCounterReferralPrintModal
        isOpen={printModal === 'CR'}
        onClose={() => setPrintModal('NONE')}
        episode={episode}
      />
      <OciRequestPrintModal
        isOpen={printModal === 'REQ'}
        onClose={() => setPrintModal('NONE')}
        episode={episode}
      />
      <OciItineraryPrintModal
        isOpen={printModal === 'ITINERARY'}
        onClose={() => setPrintModal('NONE')}
        episode={episode}
      />
      <ScheduleOciItemModal
        isOpen={Boolean(schedulingItem)}
        onClose={() => setSchedulingItem(null)}
        episodeId={episode?.id || ''}
        item={schedulingItem}
        specialtyArea={episode?.definition?.specialtyArea}
        defaultUnitName={
          episode?.executingHealthCenter?.name || episode?.externalExecutingUnitName || ''
        }
        onScheduled={() => {
          if (episode) loadEpisode(episode.id);
        }}
      />
    </div>
  );
};
