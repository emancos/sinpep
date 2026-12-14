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
  Pencil,
  Paperclip,
  Upload,
  Trash2,
  Eye,
  Download,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ociService,
  formatOciStatus,
  type OciAttachment,
  type OciAttachmentCategory,
  type OciDefinition,
  type OciEpisode,
  type OciEpisodeItem,
} from '../../services/oci';
import { useAuthStore } from '../../store/useAuthStore';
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
  const { activeProfile, permissions } = useAuthStore();
  const normProfile = String(activeProfile?.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const isAdmin = Boolean(
    permissions?.includes('admin:access') || normProfile.includes('administrador'),
  );
  const canManageApac = Boolean(
    isAdmin || normProfile.includes('regulador') || normProfile.includes('coordenador'),
  );

  const [episode, setEpisode] = useState<OciEpisode | null>(null);
  const [allDefs, setAllDefs] = useState<OciDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form de autorização NGR (principal + múltiplas dinâmicas)
  const [apacNumber, setApacNumber] = useState('');
  const [sisregKey, setSisregKey] = useState('');
  const [extUnitName, setExtUnitName] = useState('');
  const [extUnitCnes, setExtUnitCnes] = useState('');
  const [showAddAuthForm, setShowAddAuthForm] = useState(false);
  const [newAuthItemId, setNewAuthItemId] = useState('');
  const [newAuthProcedureLabel, setNewAuthProcedureLabel] = useState('');
  const [newAuthApac, setNewAuthApac] = useState('');
  const [newAuthSisreg, setNewAuthSisreg] = useState('');
  const [newAuthUnitName, setNewAuthUnitName] = useState('');
  const [newAuthUnitCnes, setNewAuthUnitCnes] = useState('');
  const [newAuthNotes, setNewAuthNotes] = useState('');
  const [savingExtraAuth, setSavingExtraAuth] = useState(false);

  // Anexos da OCI
  const [attachmentCategory, setAttachmentCategory] = useState<OciAttachmentCategory>('LAUDO_EXAME');
  const [attachmentDesc, setAttachmentDesc] = useState('');
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<{
    att: OciAttachment;
    url: string;
  } | null>(null);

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

  const isLocked = Boolean(
    episode &&
      (episode.isLocked ||
        ['FATURADA', 'CANCELADA', 'EXPIRADA', 'NEGADA'].includes(episode.status)),
  );

  const canDeleteEpisode = Boolean(
    episode && isAdmin && !['FATURADA', 'CONCLUIDA'].includes(episode.status),
  );

  const handleDeleteEpisode = async () => {
    if (!episode) return;
    const confirmed = window.confirm(
      `Tem certeza que deseja excluir permanentemente a OCI ${episode.protocolNumber}?\n\n` +
        `Todos os procedimentos, anexos e autorizações vinculadas serão removidos` +
        (episode.apacNumber
          ? ` e o número de APAC ${episode.apacNumber} será devolvido para a lista de disponíveis.`
          : '.'),
    );
    if (!confirmed) return;
    setError('');
    try {
      await ociService.deleteEpisode(episode.id);
      navigate('/oci', { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível excluir a OCI.');
    }
  };

  const handleAssignNextApac = async () => {
    if (!episode) return;
    setError('');
    setSuccessMsg('');
    try {
      const updated = await ociService.assignEpisodeApacNumber(episode.id);
      setEpisode(updated);
      setApacNumber(updated.apacNumber || '');
      setSuccessMsg(`Número de APAC ${updated.apacNumber} vinculado automaticamente a esta OCI.`);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao atribuir próximo número de APAC.');
    }
  };

  const handleAddExtraAuthorization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!episode) return;
    if (!newAuthSisreg.trim() && !newAuthApac.trim() && !newAuthUnitName.trim()) {
      setError('Informe ao menos a Chave SISREG, Nº APAC ou Unidade Executante.');
      return;
    }
    setSavingExtraAuth(true);
    setError('');
    setSuccessMsg('');
    try {
      const selectedItem = (episode.items || []).find((i) => i.id === newAuthItemId);
      const updated = await ociService.addEpisodeAuthorization(episode.id, {
        episodeItemId: newAuthItemId || undefined,
        procedureLabel: newAuthProcedureLabel.trim() || selectedItem?.procedureName || undefined,
        apacNumber: canManageApac && newAuthApac.trim() ? newAuthApac.trim() : undefined,
        sisregKey: newAuthSisreg.trim() || undefined,
        executingUnitName: newAuthUnitName.trim() || undefined,
        executingUnitCnes: newAuthUnitCnes.trim() || undefined,
        notes: newAuthNotes.trim() || undefined,
      });
      setEpisode(updated);
      setApacNumber(updated.apacNumber || '');
      setShowAddAuthForm(false);
      setNewAuthItemId('');
      setNewAuthProcedureLabel('');
      setNewAuthApac('');
      setNewAuthSisreg('');
      setNewAuthUnitName('');
      setNewAuthUnitCnes('');
      setNewAuthNotes('');
      setSuccessMsg('Autorização NGR / SISREG adicionada com validade de 2 competências.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao adicionar autorização NGR.');
    } finally {
      setSavingExtraAuth(false);
    }
  };

  const handleDeleteExtraAuthorization = async (authId: string) => {
    if (!episode || !window.confirm('Remover este registro de autorização NGR?')) return;
    setError('');
    try {
      const updated = await ociService.deleteEpisodeAuthorization(episode.id, authId);
      setEpisode(updated);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao remover autorização.');
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !episode) return;
    setUploadingAttachment(true);
    setError('');
    setSuccessMsg('');
    try {
      await ociService.uploadEpisodeAttachment(
        episode.id,
        file,
        attachmentCategory,
        attachmentDesc || undefined,
      );
      setAttachmentDesc('');
      const refreshed = await ociService.getEpisodeById(episode.id);
      setEpisode(refreshed);
      setSuccessMsg(`Anexo "${file.name}" enviado com sucesso.`);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao enviar anexo da OCI.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleViewAttachment = async (att: OciAttachment, download = false) => {
    if (!episode) return;
    setError('');
    try {
      const blob = await ociService.fetchEpisodeAttachmentBlob(episode.id, att.id);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = att.fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } else {
        if (previewAttachment?.url) URL.revokeObjectURL(previewAttachment.url);
        setPreviewAttachment({ att, url });
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao carregar arquivo anexo.');
    }
  };

  const handleDeleteAttachment = async (attId: string) => {
    if (!episode || !window.confirm('Excluir este anexo da OCI?')) return;
    setError('');
    try {
      await ociService.deleteEpisodeAttachment(episode.id, attId);
      const refreshed = await ociService.getEpisodeById(episode.id);
      setEpisode(refreshed);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao excluir anexo.');
    }
  };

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
                    {formatOciStatus(episode.status)}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {episode?.definition?.formattedCode} — {episode?.definition?.name}
            </p>
          </div>
        </div>

        {/* Barra de Documentos Oficiais A4 e Edição */}
        {episode && (
          <div className="flex flex-wrap items-center gap-2">
            {!isLocked && (
              <button
                type="button"
                onClick={() => navigate(`/oci/${episode.id}/edit`)}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 flex items-center gap-1.5 shadow-xs transition"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar OCI
              </button>
            )}
            {canDeleteEpisode && (
              <button
                type="button"
                onClick={handleDeleteEpisode}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-red-950/40 dark:hover:bg-red-950/70 dark:text-red-300 dark:border-red-900 flex items-center gap-1.5 shadow-xs transition"
                title="Excluir OCI e liberar número APAC (apenas Administrador)"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir OCI
              </button>
            )}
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
              {canManageApac && !isLocked && !episode.apacNumber && (
                <button
                  type="button"
                  onClick={handleAssignNextApac}
                  className="mt-2 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1 transition"
                >
                  <Sparkles className="w-3 h-3" />
                  Atribuir Próximo Nº APAC
                </button>
              )}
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
            {/* Autorização NGR / APAC (Principal + Múltiplas Dinâmicas para Exames Externos) */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  Autorização NGR (Nº APAC / SISREG & Validade 2 Competências)
                </h2>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => setShowAddAuthForm((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 inline-flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showAddAuthForm ? 'Fechar' : 'Adicionar SISREG / Exame Externo'}
                  </button>
                )}
              </div>

              <form onSubmit={handleAuthorize} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={apacNumber}
                    onChange={(e) => setApacNumber(e.target.value)}
                    disabled={isLocked || !canManageApac}
                    placeholder={
                      canManageApac
                        ? 'Nº da Autorização APAC (ex: 252670087701-9)'
                        : 'Nº APAC (restrito a Regulador/Coord./Admin)'
                    }
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                  <input
                    type="text"
                    value={sisregKey}
                    onChange={(e) => setSisregKey(e.target.value)}
                    disabled={isLocked}
                    placeholder="Chave / Protocolo SISREG (Principal)"
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                  <input
                    type="text"
                    value={extUnitName}
                    onChange={(e) => setExtUnitName(e.target.value)}
                    disabled={isLocked}
                    placeholder="Unidade Executante (Nome Fantasia)"
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                  <input
                    type="text"
                    value={extUnitCnes}
                    onChange={(e) => setExtUnitCnes(e.target.value)}
                    disabled={isLocked}
                    placeholder="CNES Executante (Hab. 38.01)"
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isLocked}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white transition"
                  >
                    Salvar Autorização Principal (2 Competências)
                  </button>
                </div>
              </form>

              {/* Formulário dinâmico para adicionar autorizações SISREG/APAC complementares */}
              {showAddAuthForm && !isLocked && (
                <form
                  onSubmit={handleAddExtraAuthorization}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-blue-200 dark:border-blue-900 space-y-2.5"
                >
                  <p className="text-[11px] font-bold uppercase text-blue-700 dark:text-blue-300">
                    Nova Autorização Complementar (Exame / Procedimento Externo)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={newAuthItemId}
                      onChange={(e) => setNewAuthItemId(e.target.value)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    >
                      <option value="">Vincular a exame/procedimento (opcional)</option>
                      {(episode.items || []).map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.sigtapCode} — {it.procedureName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newAuthProcedureLabel}
                      onChange={(e) => setNewAuthProcedureLabel(e.target.value)}
                      placeholder="Descrição / Exame (opcional)"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={newAuthSisreg}
                      onChange={(e) => setNewAuthSisreg(e.target.value)}
                      placeholder="Chave / Código SISREG *"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    {canManageApac && (
                      <input
                        type="text"
                        value={newAuthApac}
                        onChange={(e) => setNewAuthApac(e.target.value)}
                        placeholder="Nº APAC (opcional)"
                        className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    )}
                    <input
                      type="text"
                      value={newAuthUnitName}
                      onChange={(e) => setNewAuthUnitName(e.target.value)}
                      placeholder="Unidade Executante Externa"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={newAuthUnitCnes}
                      onChange={(e) => setNewAuthUnitCnes(e.target.value)}
                      placeholder="CNES Executante"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={newAuthNotes}
                    onChange={(e) => setNewAuthNotes(e.target.value)}
                    placeholder="Observações (opcional)"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddAuthForm(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingExtraAuth}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white"
                    >
                      {savingExtraAuth ? 'Salvando...' : 'Adicionar Autorização'}
                    </button>
                  </div>
                </form>
              )}

              {/* Lista de Autorizações NGR / SISREG cadastradas */}
              {episode.authorizations && episode.authorizations.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    Autorizações NGR / SISREG Vinculadas ({episode.authorizations.length})
                  </p>
                  {episode.authorizations.map((auth) => (
                    <div
                      key={auth.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {auth.procedureLabel || 'Autorização NGR / Exame Externo'}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          {auth.sisregKey && <span className="mr-3">SISREG: <strong>{auth.sisregKey}</strong></span>}
                          {auth.apacNumber && <span className="mr-3">APAC: <strong>{auth.apacNumber}</strong></span>}
                          {auth.startCompetency && (
                            <span>
                              Validade: {formatCompetencyBR(auth.startCompetency)} a{' '}
                              {formatCompetencyBR(auth.endCompetency)}
                            </span>
                          )}
                        </p>
                        {(auth.executingUnitName || auth.executingUnitCnes) && (
                          <p className="text-slate-500 dark:text-slate-400">
                            Executante: {auth.executingUnitName || '—'}
                            {auth.executingUnitCnes ? ` (CNES ${auth.executingUnitCnes})` : ''}
                          </p>
                        )}
                        {auth.notes && <p className="text-slate-500 italic">{auth.notes}</p>}
                      </div>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => handleDeleteExtraAuthorization(auth.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title="Remover autorização"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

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

          {/* Anexos da OCI (Laudos, Solicitações, APAC Assinada, Documentos) */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-blue-600" />
                  Anexos da OCI ({episode.attachments?.length ?? 0})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Envie laudos de exames, fichas assinadas, autorizações SISREG ou documentos do paciente (PDF, JPG, PNG ou WebP até 15 MB).
                </p>
              </div>
            </div>

            {!isLocked && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 items-center p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <select
                  value={attachmentCategory}
                  onChange={(e) => setAttachmentCategory(e.target.value as OciAttachmentCategory)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="LAUDO_EXAME">Laudo de Exame</option>
                  <option value="SOLICITACAO">Ficha de Solicitação</option>
                  <option value="APAC_ASSINADA">APAC / SISREG Assinada</option>
                  <option value="CONTRARREFERENCIA">Contrarreferência</option>
                  <option value="DOCUMENTO_PACIENTE">Documento do Paciente</option>
                  <option value="OUTRO">Outro Anexo</option>
                </select>
                <input
                  type="text"
                  value={attachmentDesc}
                  onChange={(e) => setAttachmentDesc(e.target.value)}
                  placeholder="Descrição / observação do anexo (opcional)"
                  className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <label className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-1.5 cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingAttachment ? 'Enviando...' : 'Anexar Arquivo'}
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={handleUploadAttachment}
                    disabled={uploadingAttachment}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {!episode.attachments || episode.attachments.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                Nenhum anexo enviado para esta OCI até o momento.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {episode.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                          {att.category.replace(/_/g, ' ')}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {att.fileName}
                        </span>
                        <span className="text-slate-400">
                          ({Math.max(1, Math.round(att.fileSize / 1024))} KB)
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">
                        Enviado em {formatDateShortBR(att.createdAt)}
                        {att.uploadedByUser?.name ? ` por ${att.uploadedByUser.name}` : ''}
                        {att.description ? ` — ${att.description}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleViewAttachment(att, false)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Visualizar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleViewAttachment(att, true)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar
                      </button>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title="Excluir anexo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal de Visualização de Anexo (PDF / Imagem) */}
      {previewAttachment && (
        <div
          className="fixed inset-0 z-50 !mt-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            URL.revokeObjectURL(previewAttachment.url);
            setPreviewAttachment(null);
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewAttachment.att.fileName}
                </p>
                {previewAttachment.att.description && (
                  <p className="text-xs text-slate-500 truncate">{previewAttachment.att.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewAttachment.url}
                  download={previewAttachment.att.fileName}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar
                </a>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewAttachment.url);
                    setPreviewAttachment(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-auto p-2">
              {previewAttachment.att.mimeType.startsWith('image/') ? (
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.att.fileName}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-sm"
                />
              ) : (
                <iframe
                  title={previewAttachment.att.fileName}
                  src={previewAttachment.url}
                  className="w-full h-full border-0 rounded-lg bg-white"
                />
              )}
            </div>
          </div>
        </div>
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
