import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FileCheck,
  FileText,
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { ociService, type OciDefinition, type OciEpisode } from '../../services/oci';
import { OciApacPrintModal } from '../../components/OciPrint/OciApacPrintModal';
import { OciCounterReferralPrintModal } from '../../components/OciPrint/OciCounterReferralPrintModal';
import { OciRequestPrintModal } from '../../components/OciPrint/OciRequestPrintModal';
import { formatCompetencyBR, formatDateShortBR } from '../../components/OciPrint/OciPrintUtils';

interface OciEpisodeDetailModalProps {
  episodeId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export const OciEpisodeDetailModal: React.FC<OciEpisodeDetailModalProps> = ({
  episodeId,
  onClose,
  onUpdated,
}) => {
  const [episode, setEpisode] = useState<OciEpisode | null>(null);
  const [allDefs, setAllDefs] = useState<OciDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form de autorização NGR
  const [apacNumber, setApacNumber] = useState('');
  const [sisregKey, setSisregKey] = useState('');
  const [extUnitName, setExtUnitName] = useState('');
  const [extUnitCnes, setExtUnitCnes] = useState('');

  // Form de conclusão / contrarreferência
  const [outcomeType, setOutcomeType] = useState<
    'ALTA_APS' | 'PROGRESSAO_OCI' | 'CIRURGICO' | 'PARAIBA_CONTRA_CANCER' | 'AMBULATORIO_ESPECIALIZADO' | 'OUTRO'
  >('ALTA_APS');
  const [outcomeDetails, setOutcomeDetails] = useState('');
  const [orientations, setOrientations] = useState('');
  const [nextOciDefId, setNextOciDefId] = useState('');

  // Modais de impressão A4
  const [printModal, setPrintModal] = useState<'NONE' | 'APAC' | 'CR' | 'REQ'>('NONE');

  const loadEpisode = async (id: string) => {
    setLoading(true);
    setError('');
    try {
      const [ep, defs] = await Promise.all([
        ociService.getEpisodeById(id),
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
  };

  useEffect(() => {
    if (episodeId) loadEpisode(episodeId);
  }, [episodeId]);

  if (!episodeId) return null;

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
      onUpdated();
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
      onUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao atualizar procedimento.');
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
        nextOciDefinitionId: outcomeType === 'PROGRESSAO_OCI' && nextOciDefId ? nextOciDefId : undefined,
      });
      setEpisode(updated);
      setSuccessMsg(
        updated.nextEpisode
          ? `OCI concluída e nova OCI de progressão aberta (${updated.nextEpisode.protocolNumber})!`
          : 'OCI concluída com sucesso! Contrarreferência e Laudo APAC prontos para impressão.',
      );
      onUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao concluir episódio OCI.');
    }
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9990] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {episode?.protocolNumber || 'Carregando...'}
                </h2>
                {episode && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      episode.executionScope === 'MUNICIPAL'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {episode.executionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {episode?.definition?.formattedCode} — {episode?.definition?.name}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {episode && (
                <>
                  <button
                    type="button"
                    onClick={() => setPrintModal('REQ')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    Solicitação
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintModal('APAC')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 flex items-center gap-1"
                  >
                    <FileCheck className="w-3.5 h-3.5" />
                    Laudo APAC
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintModal('CR')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Contrarreferência
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {loading && <p className="text-sm text-slate-500">Carregando dados do episódio...</p>}

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {episode && (
              <>
                {/* Resumo Paciente & SLA */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Paciente</p>
                    <p className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {episode.patient?.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      CPF: {episode.patient?.cpf || '—'} • CID: {episode.cid10Primary}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Prazo SLA ({episode.definition?.slaDays}d)</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Clock className="w-4 h-4 text-blue-600" />
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        Limite: {formatDateShortBR(episode.slaDeadlineDate)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {episode.sla.daysRemaining >= 0
                        ? `Restam ${episode.sla.daysRemaining} dias`
                        : `Atrasado há ${Math.abs(episode.sla.daysRemaining)} dias`}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Auditoria APAC</p>
                    <div className="flex items-center gap-1.5 mt-1 text-xs font-semibold">
                      <ShieldCheck
                        className={`w-4 h-4 ${
                          episode.apacAudit?.readyForBilling ? 'text-emerald-600' : 'text-amber-500'
                        }`}
                      />
                      <span className="text-slate-900 dark:text-white">
                        {episode.apacNumber ? `APAC ${episode.apacNumber}` : 'Sem nº APAC'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Validade:{' '}
                      {episode.apacStartCompetency
                        ? `${formatCompetencyBR(episode.apacStartCompetency)} a ${formatCompetencyBR(episode.apacEndCompetency)}`
                        : 'Aguardando autorização'}
                    </p>
                  </div>
                </div>

                {/* Checklist de Procedimentos do Pacote */}
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200">
                      Checklist de Procedimentos da OCI (Secundários APAC • Bloqueados no BPA-I)
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(episode.items || []).map((item) => (
                      <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-slate-500">{item.sigtapCode}</span>
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {item.procedureName}
                            </span>
                            {item.isMandatory && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold">
                                OBRIGATÓRIO
                              </span>
                            )}
                          </div>
                          {item.performedAt && (
                            <p className="text-xs text-slate-500 mt-0.5">
                              Realizado em {formatDateShortBR(item.performedAt)}
                              {item.resultSummary ? ` — ${item.resultSummary}` : ''}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleItem(item.id, item.status === 'REALIZADO' ? 'PENDENTE' : 'REALIZADO')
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
                    ))}
                  </div>
                </div>

                {/* Autorização NGR / APAC */}
                <form
                  onSubmit={handleAuthorize}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200">
                    Autorização NGR (Número APAC / SISREG & Validade 2 Competências)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={apacNumber}
                      onChange={(e) => setApacNumber(e.target.value)}
                      placeholder="Nº da Autorização APAC (ex: 2526200014891)"
                      className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={sisregKey}
                      onChange={(e) => setSisregKey(e.target.value)}
                      placeholder="Chave / Protocolo SISREG"
                      className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={extUnitName}
                      onChange={(e) => setExtUnitName(e.target.value)}
                      placeholder="Unidade Executante (Nome Fantasia)"
                      className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={extUnitCnes}
                      onChange={(e) => setExtUnitCnes(e.target.value)}
                      placeholder="CNES Executante (Hab. 38.01)"
                      className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white"
                    >
                      Salvar Autorização (2 Competências)
                    </button>
                  </div>
                </form>

                {/* Conclusão & Contrarreferência */}
                <form
                  onSubmit={handleConclude}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200">
                    Conclusão & Contrarreferência para a UBS
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <select
                      value={outcomeType}
                      onChange={(e) => setOutcomeType(e.target.value as any)}
                      className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="ALTA_APS">Alta com retorno à Atenção Primária (APS)</option>
                      <option value="PROGRESSAO_OCI">Progressão para outra OCI</option>
                      <option value="CIRURGICO">Encaminhamento Cirúrgico (Opera Paraíba)</option>
                      <option value="PARAIBA_CONTRA_CANCER">Programa Paraíba Contra o Câncer</option>
                      <option value="AMBULATORIO_ESPECIALIZADO">Acompanhamento em Ambulatório Especializado</option>
                      <option value="OUTRO">Outro desfecho</option>
                    </select>

                    {outcomeType === 'PROGRESSAO_OCI' ? (
                      <select
                        value={nextOciDefId}
                        onChange={(e) => setNextOciDefId(e.target.value)}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        <option value="">(Opcional) Abrir automaticamente próxima OCI...</option>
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
                        placeholder="Detalhes do desfecho / especialidade de encaminhamento"
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    )}
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={orientations}
                    onChange={(e) => setOrientations(e.target.value)}
                    placeholder="Orientações para a equipe da UBS (medicações, metas, sinais de alerta e quando reencaminhar)..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      Concluir Episódio & Emitir Contrarreferência
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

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
    </>,
    document.body,
  );
};
