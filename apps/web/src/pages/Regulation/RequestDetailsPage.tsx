import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  AlertTriangle,
  Loader2,
  Lock,
  Unlock,
  Send,
} from 'lucide-react';
import { useRegulationRequest, useResubmitRegulationRequest } from '../../hooks/useRegulation';
import { useAvailableSlots } from '../../hooks/useSchedules';
import { useProcedureGroups, useProcedures } from '../../hooks/useProcedures';
import { useAuthStore } from '../../store/useAuthStore';
import type {
  RegulationAttachment,
  RegulationRequestPriority,
  RegulationRequestType,
} from '../../services/regulation';
import { BookSlotModal } from './BookSlotModal';
import { RegulationRequestPrintModal } from './RegulationRequestPrintModal';
import { AttachmentViewer } from '../MedicalRecords/AttachmentViewer';
import { openAuthenticatedAttachment } from '../../utils/storageUrl';
import {
  EMPTY_ANAMNESIS_FORM,
  RequestAnamnesisCard,
  type AnamnesisFormValues,
} from './components/RequestAnamnesisCard';
import {
  buildRestrictedResubmitFormData,
  getEffectiveReturnEditableFields,
  isReturnFieldEditable,
  type GroupProcedureDraftItem,
  type ReturnEditableField,
} from '../../utils/regulationReturnFields';
import { getUserLinkedHealthCenterIds } from '../../utils/patientPermissions';
import {
  formatCPF,
  formatCNS,
  formatBirthDateAndGender,
  calculateAge,
} from '../../utils/brazilianFormatters';
import { toast } from 'sonner';
import { RequestHeaderSection } from './request-details/RequestHeaderSection';
import { RequestClinicalDataSection } from './request-details/RequestClinicalDataSection';
import { RequestAttachmentsSection } from './request-details/RequestAttachmentsSection';
import { RequestAuditSidebar } from './request-details/RequestAuditSidebar';

function mapPatientAnamnesisToForm(pa?: any): AnamnesisFormValues {
  if (!pa) return { ...EMPTY_ANAMNESIS_FORM };
  return {
    isHypertensive: Boolean(pa.isHypertensive),
    isDiabetic: Boolean(pa.isDiabetic),
    isSmoker: Boolean(pa.isSmoker),
    otherDiseases: pa.otherDiseases || '',
    isOncological: Boolean(pa.isOncological),
    oncologicalStage: pa.oncologicalStage || '',
    allergies: pa.allergies || '',
    isPcd: Boolean(pa.isPcd),
    pcdDescription: pa.pcdDescription || '',
    continuousMedications: Array.isArray(pa.continuousMedications)
      ? pa.continuousMedications.map((m: any) =>
          typeof m === 'string' ? m : m?.name || m?.medication || String(m),
        )
      : [],
    bloodPressure: pa.bloodPressure || '',
    glycemia: pa.glycemia || '',
    weight: pa.weight || '',
    height: pa.height || '',
  };
}

export const RequestDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [copiedToken, setCopiedToken] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; type: string; name: string } | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  // Estados de correção inline para solicitação devolvida
  const [draftType, setDraftType] = useState<RegulationRequestType>('CONSULTA');
  const [draftProcedureGroupId, setDraftProcedureGroupId] = useState<string>('');
  const [draftProcedureId, setDraftProcedureId] = useState<string>('');
  const [draftGroupProcedures, setDraftGroupProcedures] = useState<GroupProcedureDraftItem[]>([]);
  const [draftProcedureFilter, setDraftProcedureFilter] = useState('');
  const [draftPriority, setDraftPriority] = useState<RegulationRequestPriority>('ELETIVO');
  const [draftCid10, setDraftCid10] = useState('');
  const [draftClinicalJustification, setDraftClinicalJustification] = useState('');
  const [draftClinicalHistory, setDraftClinicalHistory] = useState('');
  const [draftAnamnesis, setDraftAnamnesis] = useState<AnamnesisFormValues>(EMPTY_ANAMNESIS_FORM);
  const [removeAttachmentIds, setRemoveAttachmentIds] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [resubmitJustification, setResubmitJustification] = useState('');

  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const permissions = useAuthStore((state) => state.permissions);
  const activeProfile = useAuthStore((state) => state.activeProfile);

  const { data: request, isLoading, isError, refetch } = useRegulationRequest(id || null);
  const resubmitMutation = useResubmitRegulationRequest();

  const { data: procedureGroupsData } = useProcedureGroups();
  const { data: proceduresData } = useProcedures({
    page: 1,
    limit: 500,
    ...(draftProcedureGroupId ? { procedureGroupId: draftProcedureGroupId } : {}),
  });

  const procedureGroups = useMemo(() => procedureGroupsData || [], [procedureGroupsData]);
  const proceduresList = useMemo(() => proceduresData?.data || [], [proceduresData]);
  const filteredProceduresList = useMemo(() => {
    const term = draftProcedureFilter.trim().toLowerCase();
    if (!term) return proceduresList;
    return proceduresList.filter(
      (proc) =>
        proc.name.toLowerCase().includes(term) ||
        (proc.code || '').toLowerCase().includes(term),
    );
  }, [proceduresList, draftProcedureFilter]);

  const isGroupProcedureMode = Boolean(draftProcedureGroupId || draftGroupProcedures.length > 0);

  const procedureId = request?.procedureId || request?.procedure?.id || undefined;
  const procedureGroupId = request?.procedureGroupId || request?.procedureGroup?.id || undefined;
  const { data: availableSlots = [] } = useAvailableSlots(procedureId, { procedureGroupId });
  const hasAvailableSlots = availableSlots.length > 0;

  const isAdmin = permissions.includes('admin:access');
  const linkedHealthCenterIds = useMemo(() => getUserLinkedHealthCenterIds(user), [user]);

  const canEditReturned = useMemo(() => {
    if (!request || request.status !== 'DEVOLVIDA') return false;
    const hasPerm = permissions.includes('regulation-solicitor:edit_returned') || isAdmin;
    if (!hasPerm) return false;
    if (isAdmin) return true;
    return linkedHealthCenterIds.includes(request.requestingHealthCenterId);
  }, [request, permissions, isAdmin, linkedHealthCenterIds]);

  const syncDraftFromRequest = (reqData: typeof request) => {
    if (!reqData) return;
    const initialGroupProcedures: GroupProcedureDraftItem[] =
      Array.isArray(reqData.groupProcedures) && reqData.groupProcedures.length > 0
        ? reqData.groupProcedures.map((gp) => ({
            ...(gp.procedureId ? { procedureId: gp.procedureId } : {}),
            code: gp.code || '',
            ...(gp.sigtapCode ? { sigtapCode: gp.sigtapCode } : {}),
            name: gp.name || '',
          }))
        : reqData.procedureGroupId && reqData.procedure
          ? [
              {
                procedureId: reqData.procedure.id,
                code: reqData.procedure.code || '',
                name: reqData.procedure.name,
              },
            ]
          : [];
    const hasGroupContext = Boolean(reqData.procedureGroupId || initialGroupProcedures.length > 0);

    setDraftType(reqData.type);
    setDraftProcedureGroupId(reqData.procedureGroupId || '');
    setDraftGroupProcedures(initialGroupProcedures);
    setDraftProcedureId(hasGroupContext ? '' : reqData.procedureId || '');
    setDraftProcedureFilter('');
    setDraftPriority(reqData.priority);
    setDraftCid10(reqData.cid10 || '');
    setDraftClinicalJustification(reqData.clinicalJustification || '');
    setDraftClinicalHistory(reqData.clinicalHistory || '');
    setDraftAnamnesis(mapPatientAnamnesisToForm(reqData.patient?.patientAnamnesis));
    setRemoveAttachmentIds([]);
    setNewFiles([]);
    setResubmitJustification('');
  };

  useEffect(() => {
    if (request) {
      syncDraftFromRequest(request);
      if (canEditReturned && searchParams.get('edit') === 'true') {
        setIsEditMode(true);
      } else if (request.status !== 'DEVOLVIDA') {
        setIsEditMode(false);
      }
    }
  }, [request, canEditReturned, searchParams]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Carregando detalhes da solicitação...</p>
      </div>
    );
  }

  if (isError || !request) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center space-y-4">
        <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-white">
          Solicitação não encontrada
        </h2>
        <p className="text-xs text-slate-500">
          Não foi possível carregar os dados desta solicitação de regulação.
        </p>
        <button
          onClick={() => navigate(-1)}
          className="px-4 py-2 bg-slate-800 text-white rounded-md text-xs font-semibold hover:bg-slate-700 transition"
        >
          Voltar
        </button>
      </div>
    );
  }

  const isRegulator =
    activeProfile?.name === 'Regulador (Central de Regulação)' ||
    permissions.includes('regulation-operator:read');
  const isCoordinator = activeProfile?.name === 'Coordenador de Unidade';
  const isSolicitor =
    activeProfile?.name?.includes('Solicitante') ||
    permissions.includes('regulation-solicitor:read');

  const requiresRegulation = request.procedure?.requiresRegulation ?? true;
  const canBook =
    (request.status === 'PENDENTE_REGULACAO' || request.status === 'PENDENTE_AGENDAMENTO') &&
    (isAdmin || isRegulator || isCoordinator || (!requiresRegulation && isSolicitor));

  const canChangeProcedure =
    (isAdmin || isRegulator) &&
    request.status !== 'CANCELADA' &&
    request.status !== 'NEGADA';

  const effectiveEditableFields = getEffectiveReturnEditableFields(request.returnEditableFields);
  const canEditField = (field: ReturnEditableField) =>
    isEditMode && isReturnFieldEditable(request.returnEditableFields, field);

  const renderFieldBadge = (field: ReturnEditableField) => {
    if (!isEditMode) return null;
    const unlocked = isReturnFieldEditable(request.returnEditableFields, field);
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
          unlocked
            ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
        }`}
      >
        {unlocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
        <span>{unlocked ? 'Liberado para correção' : 'Bloqueado'}</span>
      </span>
    );
  };

  const latestReturnEntry = request.statusHistory?.find((h) => h.newStatus === 'DEVOLVIDA');

  const startEditMode = () => {
    syncDraftFromRequest(request);
    setIsEditMode(true);
    setSearchParams({ edit: 'true' });
  };

  const cancelEditMode = () => {
    syncDraftFromRequest(request);
    setIsEditMode(false);
    setSearchParams({});
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const selectedFiles = Array.from(e.target.files);
    const validFiles = selectedFiles.filter(
      (f) =>
        f.type === 'application/pdf' ||
        f.type === 'image/jpeg' ||
        f.type === 'image/png' ||
        f.type === 'image/jpg',
    );
    if (validFiles.length < selectedFiles.length) {
      toast.warning('Apenas arquivos PDF ou imagens (JPG/PNG) são permitidos.');
    }
    setNewFiles((prev) => [...prev, ...validFiles]);
    e.target.value = '';
  };

  const toggleRemoveExistingAttachment = (attId: string) => {
    setRemoveAttachmentIds((prev) =>
      prev.includes(attId) ? prev.filter((item) => item !== attId) : [...prev, attId],
    );
  };

  const isProcedureAlreadySelected = (
    proc: { id: string; code?: string | null; name: string },
    list: GroupProcedureDraftItem[],
  ) =>
    list.some(
      (item) =>
        (item.procedureId && item.procedureId === proc.id) ||
        (item.name.trim().toUpperCase() === proc.name.trim().toUpperCase() &&
          (item.code || '').trim().toUpperCase() === (proc.code || '').trim().toUpperCase()),
    );

  const handleAddGroupProcedure = () => {
    if (!draftProcedureId) return;
    const selectedProc = proceduresList.find((p) => p.id === draftProcedureId);
    if (!selectedProc) return;
    if (isProcedureAlreadySelected(selectedProc, draftGroupProcedures)) {
      toast.info('Este exame/procedimento já está na lista selecionada.');
      setDraftProcedureId('');
      return;
    }
    setDraftGroupProcedures((prev) => [
      ...prev,
      {
        procedureId: selectedProc.id,
        code: selectedProc.code || '',
        name: selectedProc.name,
      },
    ]);
    setDraftProcedureId('');
  };

  const handleRemoveGroupProcedure = (indexToRemove: number) => {
    setDraftGroupProcedures((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitJustification || resubmitJustification.trim().length < 5) {
      toast.error('Informe a justificativa/descrição das correções realizadas (mínimo 5 caracteres).');
      return;
    }

    if (canEditField('CID10') && !draftCid10.trim()) {
      toast.error('Informe um CID-10 válido antes de reenviar.');
      return;
    }

    if (canEditField('CLINICAL_JUSTIFICATION') && draftClinicalJustification.trim().length < 5) {
      toast.error('A justificativa clínica deve conter pelo menos 5 caracteres.');
      return;
    }

    let effectiveGroupProcedures = draftGroupProcedures;
    if (canEditField('PROCEDURE') && isGroupProcedureMode) {
      if (draftProcedureId) {
        const pendingProc = proceduresList.find((p) => p.id === draftProcedureId);
        if (pendingProc && !isProcedureAlreadySelected(pendingProc, effectiveGroupProcedures)) {
          effectiveGroupProcedures = [
            ...effectiveGroupProcedures,
            {
              procedureId: pendingProc.id,
              code: pendingProc.code || '',
              name: pendingProc.name,
            },
          ];
        }
      }
      if (effectiveGroupProcedures.length === 0) {
        toast.error('Adicione pelo menos um exame/procedimento à lista antes de reenviar.');
        return;
      }
    }

    const resolvedPrimaryProcedureId = isGroupProcedureMode
      ? effectiveGroupProcedures.find((item) => item.procedureId)?.procedureId || null
      : draftProcedureId || null;

    const formData = buildRestrictedResubmitFormData(request.returnEditableFields, {
      justification: resubmitJustification,
      type: draftType,
      specialtyId: request.specialtyId || null,
      procedureGroupId: draftProcedureGroupId || null,
      procedureId: resolvedPrimaryProcedureId,
      groupProcedures: isGroupProcedureMode ? effectiveGroupProcedures : [],
      priority: draftPriority,
      cid10: draftCid10,
      clinicalJustification: draftClinicalJustification,
      clinicalHistory: draftClinicalHistory,
      anamnesis: draftAnamnesis,
      removeAttachmentIds,
      newFiles,
    });

    try {
      await resubmitMutation.mutateAsync({ id: request.id, formData });
      setIsEditMode(false);
      setSearchParams({});
      refetch();
    } catch {
      // Handled by hook
    }
  };

  const copyToken = () => {
    if (request.confirmationToken) {
      navigator.clipboard.writeText(request.confirmationToken);
      setCopiedToken(true);
      toast.success('Chave de confirmação copiada!');
      setTimeout(() => setCopiedToken(false), 2000);
    }
  };

  const handleProcedureGroupChange = (nextGroupId: string) => {
    setDraftProcedureGroupId(nextGroupId);
    setDraftProcedureId('');
    setDraftProcedureFilter('');
    if (nextGroupId !== draftProcedureGroupId) {
      setDraftGroupProcedures([]);
    }
  };

  const handleAttachmentAction = async (
    att: RegulationAttachment,
    mode: 'view' | 'download',
  ) => {
    try {
      await openAuthenticatedAttachment(att.fileUrl, token, att.fileName, mode);
    } catch {
      toast.error('Não foi possível abrir ou baixar o anexo.');
    }
  };

  const patientAge = calculateAge(request.patient?.birthDate);
  const currentAnamnesisForm = isEditMode
    ? draftAnamnesis
    : mapPatientAnamnesisToForm(request.patient?.patientAnamnesis);

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <RequestHeaderSection
        request={request}
        isEditMode={isEditMode}
        canEditReturned={canEditReturned}
        canChangeProcedure={canChangeProcedure}
        canBook={canBook}
        hasAvailableSlots={hasAvailableSlots}
        effectiveEditableFields={effectiveEditableFields}
        latestReturnEntry={latestReturnEntry}
        isEditSearchParam={searchParams.get('edit') === 'true'}
        onBack={() => navigate(-1)}
        onStartEditMode={startEditMode}
        onCancelEditMode={cancelEditMode}
        onOpenBooking={() => setBookingOpen(true)}
        onOpenPrintModal={() => setPrintModalOpen(true)}
      />

      <form onSubmit={handleSubmitCorrection} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Principal (Esquerda - 2/3) */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. DADOS DO PACIENTE */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Identificação do Paciente
                </h2>
              </div>
              {isEditMode && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  <Lock className="w-3 h-3" />
                  <span>Somente leitura</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase block">Nome Completo:</span>
                <span className="text-base font-bold text-slate-900 dark:text-white uppercase block">
                  {request.patient?.name}
                </span>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block">CPF:</span>
                <span className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">
                  {formatCPF(request.patient?.cpf)}
                </span>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block">Cartão SUS (CNS):</span>
                <span className="text-sm font-mono font-bold text-blue-600 dark:text-blue-400">
                  {formatCNS(request.patient?.cns)}
                </span>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block">Nascimento / Sexo:</span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {formatBirthDateAndGender(request.patient?.birthDate, request.patient?.gender)}
                  {patientAge && ` • ${patientAge}`}
                </span>
              </div>

              {request.patient?.address && (
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase block">Endereço:</span>
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    {request.patient.address}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 2. DADOS CLÍNICOS E PROCEDIMENTO */}
          <RequestClinicalDataSection
            request={request}
            isEditMode={isEditMode}
            canEditField={canEditField}
            renderFieldBadge={renderFieldBadge}
            draftType={draftType}
            setDraftType={setDraftType}
            draftProcedureGroupId={draftProcedureGroupId}
            onProcedureGroupChange={handleProcedureGroupChange}
            draftProcedureId={draftProcedureId}
            setDraftProcedureId={setDraftProcedureId}
            draftGroupProcedures={draftGroupProcedures}
            onClearGroupProcedures={() => setDraftGroupProcedures([])}
            onAddGroupProcedure={handleAddGroupProcedure}
            onRemoveGroupProcedure={handleRemoveGroupProcedure}
            draftProcedureFilter={draftProcedureFilter}
            setDraftProcedureFilter={setDraftProcedureFilter}
            procedureGroups={procedureGroups}
            proceduresList={proceduresList}
            filteredProceduresList={filteredProceduresList}
            isGroupProcedureMode={isGroupProcedureMode}
            draftPriority={draftPriority}
            setDraftPriority={setDraftPriority}
            draftCid10={draftCid10}
            setDraftCid10={setDraftCid10}
            draftClinicalJustification={draftClinicalJustification}
            setDraftClinicalJustification={setDraftClinicalJustification}
            draftClinicalHistory={draftClinicalHistory}
            setDraftClinicalHistory={setDraftClinicalHistory}
          />

          {/* 3. ANAMNESE DO PACIENTE */}
          {(request.patient?.patientAnamnesis || isEditMode) && (
            <RequestAnamnesisCard
              values={currentAnamnesisForm}
              onChange={setDraftAnamnesis}
              editable={canEditField('ANAMNESIS')}
              showLockBadge={isEditMode}
            />
          )}

          {/* 4. DOCUMENTOS E ANEXOS COM PRÉ-VISUALIZAÇÃO E EDIÇÃO CONDICIONAL */}
          <RequestAttachmentsSection
            attachments={request.attachments}
            canEditAttachments={canEditField('ATTACHMENTS')}
            fieldBadge={renderFieldBadge('ATTACHMENTS')}
            removeAttachmentIds={removeAttachmentIds}
            newFiles={newFiles}
            onPreviewAttachment={setPreviewAttachment}
            onAttachmentAction={handleAttachmentAction}
            onToggleRemoveAttachment={toggleRemoveExistingAttachment}
            onFileChange={handleFileChange}
            onRemoveNewFile={(idx) => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
          />

          {/* 5. CONFIRMAÇÃO E REENVIO DA CORREÇÃO */}
          {isEditMode && (
            <div className="bg-orange-50/70 dark:bg-orange-950/25 border-2 border-orange-300 dark:border-orange-700 rounded-xl p-5 shadow-xs space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-orange-900 dark:text-orange-200 flex items-center gap-2">
                  <Send className="w-4 h-4 text-orange-600" />
                  <span>Confirmar Correção & Reenviar para Regulação</span>
                </h2>
                <p className="text-xs text-orange-800/80 dark:text-orange-300/80">
                  Descreva resumidamente o que foi corrigido para registrar na trilha de auditoria.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Observação / Justificativa da Correção <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={resubmitJustification}
                  onChange={(e) => setResubmitJustification(e.target.value)}
                  placeholder="Ex: Justificativa clínica complementada conforme parecer do regulador e novo exame anexado."
                  className="w-full p-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelEditMode}
                  disabled={resubmitMutation.isPending}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resubmitMutation.isPending}
                  className="px-4 py-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-md shadow-md transition disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {resubmitMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Reenviando...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Reenviar Solicitação Corrigida</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Coluna Lateral (Direita - 1/3) */}
        <RequestAuditSidebar
          request={request}
          copiedToken={copiedToken}
          onCopyToken={copyToken}
        />
      </form>

      {/* Visualizador autenticado para imagens ampliadas e documentos PDF */}
      {previewAttachment && (
        <AttachmentViewer
          file={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      )}

      {/* Modal de Agendamento em Vagas da Escala */}
      {bookingOpen && hasAvailableSlots && (
        <BookSlotModal
          isOpen={bookingOpen}
          onClose={() => setBookingOpen(false)}
          request={request}
          onSuccess={() => {
            setBookingOpen(false);
            refetch();
          }}
        />
      )}

      {/* Modal de Impressão da Ficha de Solicitação */}
      {printModalOpen && (
        <RegulationRequestPrintModal
          isOpen={printModalOpen}
          onClose={() => setPrintModalOpen(false)}
          request={request}
        />
      )}
    </div>
  );
};
