import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Activity,
  User,
  FileText,
  Send,
  Check,
  Loader,
} from 'lucide-react';
import { useProcedures, useProcedureGroups } from '../../hooks/useProcedures';
import { useCreateRegulationRequest } from '../../hooks/useRegulation';
import { useAuthStore } from '../../store/useAuthStore';
import { BookSlotModal } from './BookSlotModal';
import { RegulationRequestPrintModal } from './RegulationRequestPrintModal';
import api from '../../services/api';
import type { RegulationRequest } from '../../services/regulation';
import { toast } from 'sonner';

import {
  type AnamnesisState,
  INITIAL_ANAMNESIS as initialAnamnesis,
  isDiagnosticGroup,
} from './create-request/regulationRequestUtils';
import { Step1PatientAnamnesis } from './create-request/Step1PatientAnamnesis';
import { Step2TypeProcedure } from './create-request/Step2TypeProcedure';
import { Step3DiagnosisAttachments } from './create-request/Step3DiagnosisAttachments';
import { Step4ReviewSubmit } from './create-request/Step4ReviewSubmit';
import { PatientDetailsVerificationModal } from './create-request/PatientDetailsVerificationModal';
import { RequestSuccessModal } from './create-request/RequestSuccessModal';

export const CreateRegulationRequest: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const activeProfile = useAuthStore((state) => state.activeProfile);

  // Stepper state (1 a 4)
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [createdRequestForBooking, setCreatedRequestForBooking] = useState<RegulationRequest | null>(null);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [completedRequest, setCompletedRequest] = useState<RegulationRequest | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // =========================================================================
  // ETAPA 1: Paciente & Anamnese
  // =========================================================================
  const defaultPatientFromState = location.state?.defaultPatient;
  const [selectedPatient, setSelectedPatient] = useState<any>(defaultPatientFromState || null);
  const [patientSearchTerm, setPatientSearchTerm] = useState('');
  const [isSearchingPatient, setIsSearchingPatient] = useState(false);
  const [searchExecuted, setSearchExecuted] = useState(false);
  const [patientSearchResults, setPatientSearchResults] = useState<any[]>([]);
  const [showPatientDetailsModal, setShowPatientDetailsModal] = useState(false);

  // Anamnese State
  const [anamnesis, setAnamnesis] = useState<AnamnesisState>(initialAnamnesis);
  const [newMedicationInput, setNewMedicationInput] = useState('');

  // Carrega anamnese quando o paciente é selecionado
  useEffect(() => {
    if (selectedPatient) {
      if (selectedPatient.patientAnamnesis) {
        const pa = selectedPatient.patientAnamnesis;
        setAnamnesis({
          isHypertensive: pa.isHypertensive || false,
          isDiabetic: pa.isDiabetic || false,
          isSmoker: pa.isSmoker || false,
          otherDiseases: pa.otherDiseases || '',
          isOncological: pa.isOncological || false,
          oncologicalStage: pa.oncologicalStage || '',
          allergies: pa.allergies || '',
          isPcd: pa.isPcd || false,
          pcdDescription: pa.pcdDescription || '',
          continuousMedications: pa.continuousMedications || [],
          bloodPressure: pa.bloodPressure || '',
          glycemia: pa.glycemia || '',
          weight: pa.weight || '',
          height: pa.height || '',
        });
      }
    }
  }, [selectedPatient]);

  // Função de busca manual de paciente
  const handleSearchPatient = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = patientSearchTerm.trim();
    if (!query) {
      toast.warning('Digite o Nome, CPF ou Cartão SUS para buscar.');
      return;
    }

    setIsSearchingPatient(true);
    setSearchExecuted(true);
    try {
      const response = await api.get('/patients', {
        params: { search: query, limit: 10, page: 1 },
      });
      const results = response.data?.data || [];
      setPatientSearchResults(results);

      if (results.length === 1) {
        setSelectedPatient(results[0]);
        toast.success(`Paciente "${results[0].name}" selecionado.`);
      } else if (results.length === 0) {
        toast.info('Nenhum paciente cadastrado encontrado.');
      }
    } catch (err: any) {
      console.error('Erro ao pesquisar paciente:', err);
      toast.error('Erro ao pesquisar paciente no sistema.');
    } finally {
      setIsSearchingPatient(false);
    }
  };

  const handleAddMedication = () => {
    const med = newMedicationInput.trim();
    if (!med) return;
    if (anamnesis.continuousMedications.includes(med)) {
      toast.warning('Este medicamento já foi adicionado.');
      return;
    }
    setAnamnesis((prev) => ({
      ...prev,
      continuousMedications: [...prev.continuousMedications, med],
    }));
    setNewMedicationInput('');
  };

  const handleRemoveMedication = (index: number) => {
    setAnamnesis((prev) => ({
      ...prev,
      continuousMedications: prev.continuousMedications.filter((_, i) => i !== index),
    }));
  };


  // =========================================================================
  // ETAPA 2: Tipo de Solicitação, Procedimento & Prioridade (Cards 2 e 3)
  // =========================================================================
  const [requestType, setRequestType] = useState<'CONSULTA' | 'EXAME' | 'PROCEDIMENTO'>('CONSULTA');
  const [procedureGroupId, setProcedureGroupId] = useState('');
  const [procedureId, setProcedureId] = useState(''); // Usado para Consulta Médica
  const [selectedProcedures, setSelectedProcedures] = useState<any[]>([]); // Múltiplos exames/procedimentos do mesmo grupo
  const [priority, setPriority] = useState<'ELETIVO' | 'PRIORITARIO' | 'URGENCIA'>('ELETIVO');
  const [consultaFilterTerm, setConsultaFilterTerm] = useState('');
  const [groupFilterTerm, setGroupFilterTerm] = useState('');
  const [groupChangeNotice, setGroupChangeNotice] = useState('');

  // Busca de consultas médicas (procedimentos da tabela SIGTAP de consulta especializada)
  const { data: consultationsData, isLoading: isLoadingConsultations } = useProcedures({
    page: 1,
    limit: 300,
    search: 'consulta',
    sortBy: 'name',
    sortOrder: 'asc',
    requestingHealthCenterId: user?.healthCenterId,
  });
  const consultationProcedures = consultationsData?.data || [];

  const { data: procedureGroups } = useProcedureGroups();
  const [proceduresInGroup, setProceduresInGroup] = useState<any[]>([]);
  const [isLoadingProcedures, setIsLoadingProcedures] = useState(false);
  const [procedureFilterTerm, setProcedureFilterTerm] = useState('');

  useEffect(() => {
    if (!procedureGroupId) {
      setProceduresInGroup([]);
      setProcedureId('');
      setProcedureFilterTerm('');
      return;
    }

    setIsLoadingProcedures(true);
    api
      .get('/procedures', {
        params: { procedureGroupId, limit: 500, includeInactive: 'false', requestingHealthCenterId: user?.healthCenterId },
      })
      .then((res) => {
        let procs = res.data.data || [];
        // Sempre remover consultas especializadas (0301010072) pois possuem aba própria
        procs = procs.filter(
          (p: any) => p.code !== '0301010072' && !p.name?.toLowerCase().startsWith('consulta ')
        );

        // Se estiver em Exame Diagnóstico e for grupo genérico, remover cirurgias
        if (requestType === 'EXAME') {
          procs = procs.filter((p: any) => !p.code?.startsWith('04'));
        }
        setProceduresInGroup(procs);
      })
      .catch((err) => {
        console.error('Erro ao buscar procedimentos do grupo:', err);
        setProceduresInGroup([]);
      })
      .finally(() => {
        setIsLoadingProcedures(false);
      });
  }, [procedureGroupId, requestType, token]);

  // Altera a modalidade e reinicia os campos de procedimento relacionados
  const handleModalityChange = (nextType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO') => {
    if (nextType === requestType) return;
    if (selectedProcedures.length > 0) {
      toast.info('Modalidade alterada. Os itens selecionados anteriormente foram reiniciados.');
    }
    setRequestType(nextType);
    setProcedureId('');
    setProcedureGroupId('');
    setSelectedProcedures([]);
    setConsultaFilterTerm('');
    setGroupFilterTerm('');
    setProcedureFilterTerm('');
    setGroupChangeNotice('');
  };

  // Altera o grupo de procedimento e reinicia os itens selecionados caso o grupo mude
  const handleGroupChange = (newGroupId: string) => {
    const hadItems = selectedProcedures.length > 0 && newGroupId !== procedureGroupId;
    if (hadItems) {
      setSelectedProcedures([]);
      const msg = 'Grupo alterado. Os itens selecionados do grupo anterior foram reiniciados.';
      setGroupChangeNotice(msg);
      toast.info(msg);
    } else {
      setGroupChangeNotice('');
    }
    setProcedureGroupId(newGroupId);
    setProcedureId('');
    setProcedureFilterTerm('');
  };

  // Alterna (adiciona ou remove com 1 clique) um procedimento/exame do grupo na lista da solicitação
  const handleToggleProcedure = (item: any) => {
    if (!item) return;
    setGroupChangeNotice('');
    setSelectedProcedures((prev) =>
      prev.some((p: any) => p.id === item.id)
        ? prev.filter((p: any) => p.id !== item.id)
        : [...prev, item],
    );
  };

  // Remove um procedimento/exame da lista
  const handleRemoveProcedure = (id: string) => {
    setSelectedProcedures((prev) => prev.filter((p: any) => p.id !== id));
  };

  // =========================================================================
  // ETAPA 3: CID-10, Justificativa & Anexos (Cards 4 e 5)
  // =========================================================================
  const [cidSearchTerm, setCidSearchTerm] = useState('');
  const [cidResults, setCidResults] = useState<Array<{ code: string; description: string }>>([]);
  const [selectedCid, setSelectedCid] = useState<{ code: string; description: string } | null>(null);
  const [isSearchingCid, setIsSearchingCid] = useState(false);
  const [clinicalJustification, setClinicalJustification] = useState('');
  const [clinicalHistory, setClinicalHistory] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  // Debounce busca CID-10
  useEffect(() => {
    if (!cidSearchTerm || cidSearchTerm.trim().length < 2) {
      setCidResults([]);
      return;
    }

    const handler = setTimeout(async () => {
      setIsSearchingCid(true);
      try {
        const res = await api.get(`/cid10/search?q=${encodeURIComponent(cidSearchTerm.trim())}`);
        setCidResults(res.data || []);
      } catch (err) {
        console.error('Erro ao buscar CID-10:', err);
      } finally {
        setIsSearchingCid(false);
      }
    }, 300);

    return () => clearTimeout(handler);
  }, [cidSearchTerm, token]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const selectedFiles = Array.from(e.target.files);
    const validFiles = selectedFiles.filter(
      (file) =>
        file.type === 'application/pdf' ||
        file.type === 'image/jpeg' ||
        file.type === 'image/png' ||
        file.type === 'image/jpg',
    );

    if (validFiles.length < selectedFiles.length) {
      toast.warning('Apenas arquivos PDF e imagens (PNG/JPEG) são aceitos.');
    }

    setFiles((prev) => [...prev, ...validFiles]);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // =========================================================================
  // NAVEGAÇÃO E VALIDAÇÃO DAS ETAPAS
  // =========================================================================
  const canNavigateToStep = (targetStep: number): boolean => {
    if (targetStep === currentStep) return true;
    if (targetStep < currentStep) return true; // Sempre pode voltar

    // Validações para avançar da Etapa 1
    if (targetStep >= 2 && !selectedPatient) {
      toast.warning('Pesquise e selecione um paciente na Etapa 1 para prosseguir.');
      return false;
    }

    // Validações para avançar da Etapa 2
    if (targetStep >= 3) {
      if (requestType === 'CONSULTA') {
        if (!procedureId) {
          toast.warning('Selecione a Consulta Médica na Etapa 2.');
          return false;
        }
      } else {
        if (!procedureGroupId) {
          toast.warning(`Selecione o Grupo de ${requestType === 'EXAME' ? 'Exame' : 'Procedimento'} na Etapa 2.`);
          return false;
        }

        if (selectedProcedures.length === 0) {
          toast.warning(`Adicione pelo menos um ${requestType === 'EXAME' ? 'exame' : 'procedimento'} na Etapa 2.`);
          return false;
        }
      }
    }

    // Validações para avançar da Etapa 3
    if (targetStep >= 4) {
      if (!selectedCid) {
        toast.warning('Selecione a Hipótese Diagnóstica (CID-10) na Etapa 3.');
        return false;
      }
      if (!clinicalJustification || clinicalJustification.trim().length < 5) {
        toast.warning('Informe a Justificativa Clínica detalhada na Etapa 3 (mínimo 5 caracteres).');
        return false;
      }
    }

    return true;
  };

  const handleStepClick = (stepNumber: number) => {
    if (canNavigateToStep(stepNumber)) {
      setCurrentStep(stepNumber);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNextStep = () => {
    if (canNavigateToStep(currentStep + 1)) {
      setCurrentStep((prev) => Math.min(prev + 1, 4));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // SUBMISSÃO FINAL (ETAPA 4)
  // =========================================================================
  const createRequestMutation = useCreateRegulationRequest();

  const handleSubmit = async () => {
    if (!canNavigateToStep(4)) return;

    const formData = new FormData();
    formData.append('patientId', selectedPatient.id);
    formData.append('type', requestType);
    formData.append('priority', priority);
    formData.append('cid10', `${selectedCid!.code} - ${selectedCid!.description}`);
    formData.append('clinicalJustification', clinicalJustification.trim());
    if (clinicalHistory) formData.append('clinicalHistory', clinicalHistory.trim());

    const effectiveItems = selectedProcedures;

    if (requestType === 'CONSULTA') {
      if (procedureId) formData.append('procedureId', procedureId);
      if (procedureGroupId) formData.append('procedureGroupId', procedureGroupId);
    } else {
      if (procedureGroupId) formData.append('procedureGroupId', procedureGroupId);

      const pIds = effectiveItems.map((p: any) => p.id);
      const groupProceduresPayload = effectiveItems.map((p: any) => ({
        procedureId: p.id,
        code: p.code || '',
        name: p.name || '',
      }));
      formData.append('procedureIds', JSON.stringify(pIds));
      formData.append('groupProcedures', JSON.stringify(groupProceduresPayload));
      if (pIds.length > 0) {
        formData.append('procedureId', pIds[0]);
      }
    }

    // Anamnese sincronizada
    formData.append('anamnesis', JSON.stringify(anamnesis));

    // Anexos
    files.forEach((file) => {
      formData.append('attachments', file);
    });

    try {
      const created = await createRequestMutation.mutateAsync(formData);

      const isAdmin = permissions.includes('admin:access');
      const isRegulator =
        activeProfile?.name === 'Regulador (Central de Regulação)' ||
        permissions.includes('regulation-operator:read');
      const isCoordinator = activeProfile?.name === 'Coordenador de Unidade';
      const isSolicitor =
        activeProfile?.name?.includes('Solicitante') ||
        permissions.includes('regulation-solicitor:read');

      const requiresRegulation =
        requestType === 'CONSULTA'
          ? selectedProcedureObj?.requiresRegulation ?? true
          : effectiveItems.length > 0
            ? effectiveItems.some((p: any) => p.requiresRegulation !== false)
            : true;
      const canScheduleDirectly =
        isAdmin || isRegulator || isCoordinator || (!requiresRegulation && isSolicitor);

      // Verifica se existem escalas/vagas abertas disponíveis para o procedimento solicitado
      const targetProcId = created?.procedureId || effectiveItems[0]?.id || undefined;
      const targetGroupId = created?.procedureGroupId || procedureGroupId || undefined;
      let hasAvailableSlots = false;

      if (targetProcId || targetGroupId) {
        try {
          const slotsRes = await api.get('/schedules/available-slots', {
            params: {
              procedureId: targetProcId || undefined,
              procedureGroupId: targetGroupId || undefined,
            },
          });
          hasAvailableSlots = Array.isArray(slotsRes.data) && slotsRes.data.length > 0;
        } catch {
          hasAvailableSlots = false;
        }
      }

      if (canScheduleDirectly && hasAvailableSlots && created) {
        setCreatedRequestForBooking(created);
        setShowBookingModal(true);
      } else if (created) {
        // Se NÃO existirem agendas disponíveis: exibe tela de sucesso apenas com a opção de impressão da ficha!
        setCompletedRequest(created);
        setShowSuccessModal(true);
      } else {
        navigate('/regulation/solicitor');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Falha ao protocolar solicitação';
      toast.error(msg);
    }
  };

  // Configuração das etapas para o Stepper / Paginação
  const STEPS = [
    { number: 1, title: 'Paciente & Anamnese', shortTitle: 'Paciente', icon: User },
    { number: 2, title: 'Tipo & Prioridade', shortTitle: 'Procedimento', icon: Activity },
    { number: 3, title: 'Diagnóstico & Anexos', shortTitle: 'Diagnóstico', icon: FileText },
    { number: 4, title: 'Revisão & Protocolo', shortTitle: 'Revisão', icon: Check },
  ];


  const filteredProcedureGroups = useMemo(() => {
    if (!procedureGroups || !Array.isArray(procedureGroups)) return [];

    if (requestType === 'EXAME') {
      return procedureGroups
        .filter((grp: any) => isDiagnosticGroup(grp.name) || grp.name === 'PROCEDIMENTOS SEM GRUPO')
        .map((grp: any) => ({
          ...grp,
          displayName:
            grp.name === 'PROCEDIMENTOS SEM GRUPO'
              ? 'OUTROS EXAMES DIAGNÓSTICOS (ENDOSCOPIA, COLONOSCOPIA, ETC.)'
              : grp.name,
        }))
        .sort((a: any, b: any) => a.displayName.localeCompare(b.displayName));
    }

    if (requestType === 'PROCEDIMENTO') {
      return procedureGroups
        .filter((grp: any) => !isDiagnosticGroup(grp.name))
        .map((grp: any) => ({
          ...grp,
          displayName:
            grp.name === 'PROCEDIMENTOS SEM GRUPO'
              ? 'OUTROS PROCEDIMENTOS (CLÍNICOS / CIRÚRGICOS)'
              : grp.name,
        }))
        .sort((a: any, b: any) => a.displayName.localeCompare(b.displayName));
    }

    return procedureGroups.map((grp: any) => ({ ...grp, displayName: grp.name }));
  }, [procedureGroups, requestType]);

  const allAvailableProcedures = requestType === 'CONSULTA' ? consultationProcedures : proceduresInGroup;
  const selectedProcedureObj = allAvailableProcedures.find((p: any) => p.id === procedureId);
  const selectedGroupObj = filteredProcedureGroups.find((g: any) => g.id === procedureGroupId);
  const selectedGroupName =
    selectedGroupObj?.displayName || procedureGroups?.find((g: any) => g.id === procedureGroupId)?.name;

  const filteredConsultations = useMemo(() => {
    const term = consultaFilterTerm.trim().toLowerCase();
    let list = consultationProcedures;
    if (term) {
      list = list.filter((p: any) =>
        p.name?.toLowerCase().includes(term) || (p.code && p.code.includes(term))
      );
    }
    if (procedureId && selectedProcedureObj && !list.some((p: any) => p.id === procedureId)) {
      list = [selectedProcedureObj, ...list];
    }
    return list;
  }, [consultationProcedures, consultaFilterTerm, procedureId, selectedProcedureObj]);

  const visibleProcedureGroups = useMemo(() => {
    const term = groupFilterTerm.trim().toLowerCase();
    if (!term) return filteredProcedureGroups;
    return filteredProcedureGroups.filter(
      (grp: any) =>
        grp.id === procedureGroupId ||
        grp.displayName?.toLowerCase().includes(term) ||
        grp.name?.toLowerCase().includes(term),
    );
  }, [filteredProcedureGroups, groupFilterTerm, procedureGroupId]);

  const filteredProceduresInGroup = useMemo(() => {
    const term = procedureFilterTerm.trim().toLowerCase();
    if (!term) return proceduresInGroup;
    return proceduresInGroup.filter(
      (p: any) => p.name?.toLowerCase().includes(term) || (p.code && p.code.includes(term)),
    );
  }, [proceduresInGroup, procedureFilterTerm]);

  const effectiveSelectedProcedures = selectedProcedures;

  return (
    <div className="space-y-4 lg:space-y-6 max-w-5xl mx-auto pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 lg:p-5 shadow-sm">
        <div className="flex items-start sm:items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/regulation/solicitor')}
            className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-md transition cursor-pointer"
            title="Voltar para a lista"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
                Atenção Primária / UBS
              </span>
              <span className="text-xs text-slate-400">Regulação Municipal</span>
            </div>
            <h1 className="text-xl lg:text-2xl font-bold text-slate-900 dark:text-white mt-1 tracking-tight">
              Nova Solicitação de Regulação
            </h1>
            <p className="text-xs lg:text-sm text-slate-500 dark:text-slate-400">
              Formulário guiado em 4 etapas para encaminhamento a consultas, exames ou procedimentos.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/regulation/solicitor')}
          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-md transition self-start sm:self-auto cursor-pointer"
        >
          Cancelar
        </button>
      </div>

      {/* STEPPER / ÍNDICE DE ETAPAS (PAGINAÇÃO INTERATIVA) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 lg:p-4 shadow-sm">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 lg:gap-3">
          {STEPS.map((step) => {
            const isCompleted = step.number < currentStep;
            const isActive = step.number === currentStep;
            const Icon = step.icon;

            return (
              <button
                key={step.number}
                type="button"
                onClick={() => handleStepClick(step.number)}
                className={`flex items-center gap-2.5 p-2.5 lg:p-3 rounded-md border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500 ring-2 ring-blue-500/20 shadow-sm'
                    : isCompleted
                    ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 opacity-75 hover:opacity-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : step.number}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span
                      className={`text-xs font-bold truncate ${
                        isActive
                          ? 'text-blue-900 dark:text-blue-200'
                          : isCompleted
                          ? 'text-emerald-900 dark:text-emerald-200'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {step.number === 1
                      ? 'Identificação'
                      : step.number === 2
                      ? 'Procedimento & Risco'
                      : step.number === 3
                      ? 'CID-10 & Justificativa'
                      : 'Revisão Final'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ETAPA 1: PESQUISA DE PACIENTE E ANAMNESE */}
      {/* ========================================================================= */}
      {currentStep === 1 && (
        <Step1PatientAnamnesis
          selectedPatient={selectedPatient}
          setSelectedPatient={setSelectedPatient}
          patientSearchTerm={patientSearchTerm}
          setPatientSearchTerm={setPatientSearchTerm}
          isSearchingPatient={isSearchingPatient}
          searchExecuted={searchExecuted}
          setSearchExecuted={setSearchExecuted}
          patientSearchResults={patientSearchResults}
          setPatientSearchResults={setPatientSearchResults}
          onSearchPatient={handleSearchPatient}
          onShowPatientDetails={() => setShowPatientDetailsModal(true)}
          anamnesis={anamnesis}
          setAnamnesis={setAnamnesis}
          newMedicationInput={newMedicationInput}
          setNewMedicationInput={setNewMedicationInput}
          onAddMedication={handleAddMedication}
          onRemoveMedication={handleRemoveMedication}
        />
      )}

      {/* ========================================================================= */}
      {/* ETAPA 2: TIPO DE SOLICITAÇÃO, PROCEDIMENTO & PRIORIDADE CLÍNICA (CARDS 2 E 3) */}
      {/* ========================================================================= */}
      {currentStep === 2 && (
        <Step2TypeProcedure
          requestType={requestType}
          onModalityChange={handleModalityChange}
          consultationProcedures={consultationProcedures}
          filteredConsultations={filteredConsultations}
          consultaFilterTerm={consultaFilterTerm}
          setConsultaFilterTerm={setConsultaFilterTerm}
          isLoadingConsultations={isLoadingConsultations}
          procedureId={procedureId}
          setProcedureId={setProcedureId}
          procedureGroupId={procedureGroupId}
          setProcedureGroupId={setProcedureGroupId}
          selectedProcedureObj={selectedProcedureObj}
          visibleProcedureGroups={visibleProcedureGroups}
          groupFilterTerm={groupFilterTerm}
          setGroupFilterTerm={setGroupFilterTerm}
          onGroupChange={handleGroupChange}
          groupChangeNotice={groupChangeNotice}
          setGroupChangeNotice={setGroupChangeNotice}
          proceduresInGroup={proceduresInGroup}
          filteredProceduresInGroup={filteredProceduresInGroup}
          procedureFilterTerm={procedureFilterTerm}
          setProcedureFilterTerm={setProcedureFilterTerm}
          isLoadingProcedures={isLoadingProcedures}
          selectedProcedures={selectedProcedures}
          setSelectedProcedures={setSelectedProcedures}
          onToggleProcedure={handleToggleProcedure}
          onRemoveProcedure={handleRemoveProcedure}
          selectedGroupName={selectedGroupName}
          priority={priority}
          setPriority={setPriority}
        />
      )}

      {/* ========================================================================= */}
      {/* ETAPA 3: DIAGNÓSTICO CID-10, JUSTIFICATIVA & ANEXOS (CARDS 4 E 5) */}
      {/* ========================================================================= */}
      {currentStep === 3 && (
        <Step3DiagnosisAttachments
          selectedCid={selectedCid}
          setSelectedCid={setSelectedCid}
          cidSearchTerm={cidSearchTerm}
          setCidSearchTerm={setCidSearchTerm}
          isSearchingCid={isSearchingCid}
          cidResults={cidResults}
          setCidResults={setCidResults}
          clinicalJustification={clinicalJustification}
          setClinicalJustification={setClinicalJustification}
          clinicalHistory={clinicalHistory}
          setClinicalHistory={setClinicalHistory}
          files={files}
          onFileChange={handleFileChange}
          onRemoveFile={removeFile}
        />
      )}

      {currentStep === 4 && (
        <Step4ReviewSubmit
          selectedPatient={selectedPatient}
          anamnesis={anamnesis}
          requestType={requestType}
          selectedProcedureObj={selectedProcedureObj}
          selectedGroupName={selectedGroupName}
          effectiveSelectedProcedures={effectiveSelectedProcedures}
          priority={priority}
          selectedCid={selectedCid}
          clinicalJustification={clinicalJustification}
          clinicalHistory={clinicalHistory}
          files={files}
          onEditStep={setCurrentStep}
        />
      )}

      {/* ========================================================================= */}
      {/* BARRA INFERIOR DE NAVEGAÇÃO E AÇÃO */}
      {/* ========================================================================= */}
      <div className="flex items-center justify-between p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
        {currentStep === 1 ? (
          <button
            type="button"
            onClick={() => navigate('/regulation/solicitor')}
            className="px-4 py-2 text-xs lg:text-sm font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-md transition cursor-pointer"
          >
            ← Cancelar
          </button>
        ) : (
          <button
            type="button"
            onClick={handlePrevStep}
            className="px-4 py-2 text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar Etapa</span>
          </button>
        )}

        {currentStep < 4 ? (
          <button
            type="button"
            onClick={handleNextStep}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs lg:text-sm rounded-md shadow-md transition flex items-center gap-2 cursor-pointer active:scale-98"
          >
            <span>
              {currentStep === 1
                ? 'Avançar para Tipo & Prioridade'
                : currentStep === 2
                ? 'Avançar para Diagnóstico & Anexos'
                : 'Avançar para Revisão Final'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={createRequestMutation.isPending}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs lg:text-sm rounded-md shadow-lg transition flex items-center gap-2 cursor-pointer active:scale-98"
          >
            {createRequestMutation.isPending ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                <span>Protocolando Solicitação...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Protocolar Solicitação na Regulação</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL DE CONFERÊNCIA DE DADOS DO PACIENTE */}
      {/* ========================================================================= */}
      {showPatientDetailsModal && selectedPatient && (
        <PatientDetailsVerificationModal
          patient={selectedPatient}
          onClose={() => setShowPatientDetailsModal(false)}
        />
      )}

      {/* Modal de Agendamento em Vaga de Escala Aberta (Apenas se houver vagas disponíveis) */}
      {showBookingModal && createdRequestForBooking && (
        <BookSlotModal
          isOpen={showBookingModal}
          onClose={() => {
            setShowBookingModal(false);
            setCompletedRequest(createdRequestForBooking);
            setShowSuccessModal(true);
          }}
          request={createdRequestForBooking}
          onSuccess={() => {
            setShowBookingModal(false);
            setCompletedRequest(createdRequestForBooking);
            setShowSuccessModal(true);
          }}
        />
      )}

      {/* Modal de Conclusão / Protocolo Realizado (exibido quando não há vagas ou após agendamento) */}
      {showSuccessModal && completedRequest && (
        <RequestSuccessModal
          completedRequest={completedRequest}
          onPrint={() => setShowPrintModal(true)}
          onFinish={() => {
            setShowSuccessModal(false);
            navigate('/regulation/solicitor');
          }}
        />
      )}

      {/* Modal de Impressão da Ficha de Solicitação */}
      {showPrintModal && (completedRequest || createdRequestForBooking) && (
        <RegulationRequestPrintModal
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
          request={completedRequest || createdRequestForBooking}
        />
      )}
    </div>
  );
};
