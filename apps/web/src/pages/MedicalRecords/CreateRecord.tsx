import React, { useState, useMemo } from 'react';
import { Step1Anamnesis } from './create-record/Step1Anamnesis';
import { Step2ClinicalCare } from './create-record/Step2ClinicalCare';
import { Step3Review } from './create-record/Step3Review';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useCreateMedicalRecord } from '../../hooks/useMedicalRecords';
import { usePatient } from '../../hooks/usePatients';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useDoctors } from '../../hooks/useDoctors';
import { Loader2, ArrowLeft, Activity, ChevronRight, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import imageCompression from 'browser-image-compression';
import { PrescriptionPrintModal } from '../../components/PrescriptionPrintModal';
import { MedicalCertificateModal } from '../../components/MedicalCertificateModal';
import { MedicalReportModal } from '../../components/MedicalReportModal';
import { ApacReportModal } from '../../components/ApacReportModal';
import { StickyClinicalHeader } from './StickyClinicalHeader';
import { ClinicalHistoryDrawer } from './ClinicalHistoryDrawer';
import { resolveExecutingUnit } from '../../utils/executingUnit';
import { ociService, type OciEpisode } from '../../services/oci';

export const CreateRecord: React.FC = () => {
  const { id: patientId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { appointment?: any; executingUnit?: { name: string; cnes: string } } | undefined;
  const createMutation = useCreateMedicalRecord();
  const { user, permissions } = useAuthStore();
  const isAdmin = permissions.includes('admin:access');
  const { data: patient } = usePatient(patientId!);

  // Unidade Executante vinculada no agendamento (e-SUS) ou armazenamento
  const executingUnit = useMemo(() => {
    return resolveExecutingUnit([
      locationState?.executingUnit,
      locationState?.appointment,
      patient?.healthCenter,
    ]);
  }, [locationState, patient]);
  
  const { data: doctorsData } = useDoctors(isAdmin ? { limit: 1000 } : { userId: user?.id });
  const doctors = doctorsData?.data || [];
  
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const currentDoctor = isAdmin ? doctors.find(d => d.userId === selectedDoctorId) : doctors[0];
  
  const [currentStep, setCurrentStep] = useState(1);
  const [isAnamnesisEditing, setIsAnamnesisEditing] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isCertificateModalOpen, setIsCertificateModalOpen] = useState(false);
  const [isMedicalReportModalOpen, setIsMedicalReportModalOpen] = useState(false);
  const [isApacModalOpen, setIsApacModalOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(null);
  const [certificateDocType, setCertificateDocType] = useState<'atestado' | 'declaracao'>('atestado');

  const [observation, setObservation] = useState('');
  const [selectedCids, setSelectedCids] = useState<string[]>([]);
  const [cidSearchTerm, setCidSearchTerm] = useState('');
  const [modalCidSearchTerm, setModalCidSearchTerm] = useState('');
  const [debouncedModalCidSearchTerm, setDebouncedModalCidSearchTerm] = useState('');
  const [isCidDropdownOpen, setIsCidDropdownOpen] = useState(false);
  const [procSearchTerm, setProcSearchTerm] = useState('');
  const [modalProcSearchTerm, setModalProcSearchTerm] = useState('');
  const [debouncedModalProcSearchTerm, setDebouncedModalProcSearchTerm] = useState('');
  const [isProcDropdownOpen, setIsProcDropdownOpen] = useState(false);

  React.useEffect(() => {
    const handler = setTimeout(() => setDebouncedModalCidSearchTerm(modalCidSearchTerm), 400);
    return () => clearTimeout(handler);
  }, [modalCidSearchTerm]);

  const { data: cidResults, isLoading: isSearchingCid, isFetching: isFetchingCid } = useQuery({
    queryKey: ['cid-search', debouncedModalCidSearchTerm],
    queryFn: async () => {
      const res = await api.get(`/cid10/search?q=${debouncedModalCidSearchTerm}`);
      return res.data;
    },
    enabled: isCidDropdownOpen,
    placeholderData: keepPreviousData,
  });

  React.useEffect(() => {
    const handler = setTimeout(() => setDebouncedModalProcSearchTerm(modalProcSearchTerm), 400);
    return () => clearTimeout(handler);
  }, [modalProcSearchTerm]);

  const { data: procResults, isLoading: isSearchingProc, isFetching: isFetchingProc } = useQuery({
    queryKey: ['proc-search', debouncedModalProcSearchTerm],
    queryFn: async () => {
      const res = await api.get(`/procedures?search=${debouncedModalProcSearchTerm}&limit=20`);
      return res.data.data;
    },
    enabled: isProcDropdownOpen,
    placeholderData: keepPreviousData,
  });

  const [hasReturn, setHasReturn] = useState(false);
  const [returnValue, setReturnValue] = useState('');
  const [returnUnit, setReturnUnit] = useState('DIAS');
  const [returnPriority, setReturnPriority] = useState<'ELETIVO' | 'PRIORITARIO' | 'URGENCIA'>('ELETIVO');
  
  const [medications, setMedications] = useState<{name: string, dosage: string}[]>([]);
  const [requestedExams, setRequestedExams] = useState<string[]>([]);
  
  const addCid = (cidString: string) => {
    const code = cidString.split(' - ')[0]?.trim().toLowerCase();
    const isDuplicate = selectedCids.some(c => c.split(' - ')[0]?.trim().toLowerCase() === code);
    if (isDuplicate) {
      toast.warning('Este CID já foi adicionado.');
      return;
    }
    if (selectedCids.length >= 3) {
      toast.error('Você pode adicionar no máximo 3 CIDs.');
      return;
    }
    setSelectedCids(prev => [...prev, cidString]);
  };

  const removeCid = (index: number) => {
    setSelectedCids(prev => prev.filter((_, i) => i !== index));
  };

  // Auto-complete CID
  React.useEffect(() => {
    if (cidSearchTerm.length >= 3) {
      const timeoutId = setTimeout(async () => {
        try {
          const res = await api.get(`/cid10/search?q=${cidSearchTerm}`);
          const exactMatch = res.data.find((item: any) => 
            item.code.replace('.', '').toLowerCase() === cidSearchTerm.replace('.', '').toLowerCase()
          );
          if (exactMatch) {
            addCid(`${exactMatch.code} - ${exactMatch.description}`);
            setCidSearchTerm('');
          }
        } catch (err) {
          console.error(err);
        }
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [cidSearchTerm, selectedCids]);

  // Auto-complete procedures
  React.useEffect(() => {
    if (procSearchTerm.length >= 3) {
      const timeoutId = setTimeout(async () => {
        try {
          const res = await api.get(`/procedures?search=${procSearchTerm}&limit=20`);
          const exactMatch = res.data.data.find((item: any) => 
            item.code.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === procSearchTerm.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
          );
          if (exactMatch) {
            const formatted = `${exactMatch.code} - ${exactMatch.name}`;
            addExam(formatted);
            setProcSearchTerm(''); // clear to allow new searches
          }
        } catch (err) {
          console.error(err);
        }
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [procSearchTerm, requestedExams]);

  const [medicationsJustification, setMedicationsJustification] = useState('');
  const [examsJustification, setExamsJustification] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isOci, setIsOci] = useState(false);
  const [activeOciEpisodes, setActiveOciEpisodes] = useState<OciEpisode[]>([]);
  const [selectedOciEpisodeId, setSelectedOciEpisodeId] = useState<string>('');

  const loadActiveOcis = React.useCallback(async () => {
    if (!patientId) return;
    try {
      const list = await ociService.getActiveForPatient(patientId);
      setActiveOciEpisodes(list);
      if (list.length > 0 && !selectedOciEpisodeId) {
        setSelectedOciEpisodeId(list[0].id);
        setIsOci(true);
      }
    } catch {
      // silencioso caso não haja permissão ou episódios
    }
  }, [patientId, selectedOciEpisodeId]);

  React.useEffect(() => {
    loadActiveOcis();
  }, [patientId]);
  
  const [anamnesis, setAnamnesis] = useState({
    isHypertensive: false,
    isDiabetic: false,
    isSmoker: false,
    otherDiseases: '',
    isOncological: false,
    oncologicalStage: '',
    allergies: '',
    isPcd: false,
    pcdDescription: '',
    continuousMedications: [] as string[],
    bloodPressure: '',
    glycemia: '',
    weight: '',
    height: ''
  });
  const [clinicalDataReviewed, setClinicalDataReviewed] = useState(false);
  const [hasAnamnesis, setHasAnamnesis] = useState(true);

  React.useEffect(() => {
    if (patient) {
      if (patient.patientAnamnesis) {
        setAnamnesis({
        isHypertensive: patient.patientAnamnesis.isHypertensive || false,
        isDiabetic: patient.patientAnamnesis.isDiabetic || false,
        isSmoker: patient.patientAnamnesis.isSmoker || false,
        otherDiseases: patient.patientAnamnesis.otherDiseases || '',
        isOncological: patient.patientAnamnesis.isOncological || false,
        oncologicalStage: patient.patientAnamnesis.oncologicalStage || '',
        allergies: patient.patientAnamnesis.allergies || '',
        isPcd: patient.patientAnamnesis.isPcd || false,
        pcdDescription: patient.patientAnamnesis.pcdDescription || '',
        continuousMedications: patient.patientAnamnesis.continuousMedications || [],
        bloodPressure: patient.patientAnamnesis.bloodPressure || '',
        glycemia: patient.patientAnamnesis.glycemia || '',
        weight: patient.patientAnamnesis.weight || '',
        height: patient.patientAnamnesis.height || '',
        });
        setHasAnamnesis(true);
        setIsAnamnesisEditing(false);
      } else {
        setHasAnamnesis(false);
        setIsAnamnesisEditing(true);
      }
    }
  }, [patient]);

  const addMed = () => setMedications([...medications, { name: '', dosage: '' }]);
  const removeMed = (index: number) => setMedications(medications.filter((_, i) => i !== index));
  const updateMed = (index: number, field: string, val: string) => {
    const newMeds = [...medications];
    newMeds[index] = { ...newMeds[index], [field]: val };
    setMedications(newMeds);
  };

  const addExam = (examName: string) => {
    const code = examName.split(' - ')[0]?.trim().toLowerCase();
    const isDuplicate = requestedExams.some(e => e.split(' - ')[0]?.trim().toLowerCase() === code);
    if (isDuplicate) {
      toast.warning('Este procedimento já foi adicionado.');
      return;
    }
    setRequestedExams(prev => [...prev, examName]);
  };
  const removeExam = (index: number) => setRequestedExams(requestedExams.filter((_, i) => i !== index));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      const processedFiles: File[] = [];

      for (const file of selectedFiles) {
        if (file.type.startsWith('image/')) {
          try {
            const options = {
              maxSizeMB: 1,
              maxWidthOrHeight: 1920,
              useWebWorker: true,
              initialQuality: 0.8
            };
            const compressedBlob = await imageCompression(file, options);
            const compressedFile = new File([compressedBlob], file.name, {
              type: file.type,
              lastModified: Date.now(),
            });
            processedFiles.push(compressedFile);
          } catch (error) {
            console.error('Error compressing image:', error);
            processedFiles.push(file); // fallback
          }
        } else {
          processedFiles.push(file);
        }
      }

      setFiles(prev => [...prev, ...processedFiles]);
    }
  };

  const removeFile = (index: number) => setFiles(files.filter((_, i) => i !== index));

  const validateStep2 = () => {
    if (isAdmin && !selectedDoctorId) {
      toast.error('Selecione o médico responsável pelo atendimento.');
      return false;
    }
    if (!observation.trim()) {
      toast.error('O prontuário precisa de uma observação clínica.');
      return false;
    }
    if (selectedCids.length === 0) {
      toast.error('O CID Primário é obrigatório.');
      return false;
    }
    const validMeds = medications.filter(m => m.name.trim() !== '');
    if (validMeds.length > 0 && !medicationsJustification.trim()) {
      toast.error('A justificativa da prescrição médica é obrigatória.');
      return false;
    }
    const validExams = requestedExams.filter(e => e.trim() !== '');
    if (validExams.length > 0 && !examsJustification.trim()) {
      toast.error('A justificativa do exame/procedimento é obrigatória.');
      return false;
    }
    if (hasReturn && !returnValue) {
      toast.error('O tempo de retorno é obrigatório quando solicitado.');
      return false;
    }
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicalDataReviewed) {
      toast.error('A revisão e confirmação dos dados clínicos da anamnese é obrigatória.');
      setCurrentStep(1);
      return;
    }
    if (!validateStep2()) {
      setCurrentStep(2);
      return;
    }
    if (!patientId) return;

    const formData = new FormData();
    if (isAdmin && selectedDoctorId) {
      formData.append('doctorId', selectedDoctorId);
    }
    formData.append('observation', observation);
    if (selectedCids[0]) formData.append('cid10', selectedCids[0].split(' - ')[0]);
    if (selectedCids[1]) formData.append('cid10Secondary', selectedCids[1].split(' - ')[0]);
    if (selectedCids[2]) formData.append('cid10AssociatedCauses', selectedCids[2].split(' - ')[0]);
    
    if (hasReturn && returnValue) {
      formData.append('returnRequestedValue', returnValue);
      formData.append('returnRequestedUnit', returnUnit);
      formData.append('returnPriority', returnPriority);
    }
    formData.append('isOci', (isOci || Boolean(selectedOciEpisodeId)).toString());
    if (selectedOciEpisodeId) {
      formData.append('ociEpisodeId', selectedOciEpisodeId);
    }

    const validMeds = medications.filter(m => m.name.trim() !== '');
    if (validMeds.length > 0) {
      formData.append('medications', JSON.stringify(validMeds));
      formData.append('medicationsJustification', medicationsJustification);
    }

    const validExams = requestedExams.filter(e => e.trim() !== '');
    if (validExams.length > 0) {
      formData.append('requestedExams', JSON.stringify(validExams));
      formData.append('examsJustification', examsJustification);
    }

    if (executingUnit.name) {
      formData.append('executingUnitName', executingUnit.name);
    }
    if (executingUnit.cnes) {
      formData.append('executingUnitCnes', executingUnit.cnes);
    }

    files.forEach(file => {
      formData.append('attachments', file);
    });

    formData.append('clinicalDataReviewed', clinicalDataReviewed.toString());
    formData.append('anamnesis', JSON.stringify(anamnesis));

    createMutation.mutate({
      patientId,
      formData 
    }, {
      onSuccess: () => {
        try {
          localStorage.removeItem(`sinpep_record_draft_${patientId}`);
        } catch {
          // ignore
        }
        toast.success('Atendimento salvo com sucesso!');
        navigate(`/medical-records/${patientId}`);
      },
      onError: (err: any) => {
        toast.error(err.response?.data?.message || 'Erro ao salvar atendimento');
      }
    });
  };

  // Auto-save de rascunho local (previne perda de evolução clínica)
  const draftStorageKey = patientId ? `sinpep_record_draft_${patientId}` : null;

  React.useEffect(() => {
    if (!draftStorageKey) return;
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.observation) setObservation(parsed.observation);
        if (Array.isArray(parsed.selectedCids)) setSelectedCids(parsed.selectedCids);
        if (Array.isArray(parsed.medications)) setMedications(parsed.medications);
        if (Array.isArray(parsed.requestedExams)) setRequestedExams(parsed.requestedExams);
        if (parsed.medicationsJustification) setMedicationsJustification(parsed.medicationsJustification);
        if (parsed.examsJustification) setExamsJustification(parsed.examsJustification);
        if (parsed.savedAt) setLastDraftSavedAt(parsed.savedAt);
        toast.info('Rascunho anterior deste atendimento foi restaurado automaticamente.');
      }
    } catch {
      // ignore corrupted draft
    }
  }, [draftStorageKey]);

  React.useEffect(() => {
    if (!draftStorageKey) return;
    const hasContent =
      observation.trim().length > 0 ||
      selectedCids.length > 0 ||
      medications.length > 0 ||
      requestedExams.length > 0;
    if (!hasContent) return;

    const timer = setTimeout(() => {
      try {
        const savedAt = new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            observation,
            selectedCids,
            medications,
            requestedExams,
            medicationsJustification,
            examsJustification,
            savedAt,
          }),
        );
        setLastDraftSavedAt(savedAt);
      } catch {
        // ignore storage quota
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [
    draftStorageKey,
    observation,
    selectedCids,
    medications,
    requestedExams,
    medicationsJustification,
    examsJustification,
  ]);

  const handleClearDraft = () => {
    if (draftStorageKey) {
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
    }
    setLastDraftSavedAt(null);
    toast.info('Rascunho local removido.');
  };

  const handleRepeatPrescription = (meds: { name: string; dosage: string }[]) => {
    setMedications((prev) => [...prev, ...meds]);
    setIsHistoryDrawerOpen(false);
    toast.success(`${meds.length} medicamento(s) copiado(s) para a prescrição atual!`);
  };

  if (!patient) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6 lg:p-8 max-w-5xl">
      {/* Barra Fixa de Segurança do Paciente + Auto-Save + Histórico Lateral */}
      <StickyClinicalHeader
        patient={patient}
        anamnesis={anamnesis}
        lastSavedAt={lastDraftSavedAt}
        onClearDraft={handleClearDraft}
        onToggleHistory={() => setIsHistoryDrawerOpen(true)}
      />

      <ClinicalHistoryDrawer
        isOpen={isHistoryDrawerOpen}
        onClose={() => setIsHistoryDrawerOpen(false)}
        patientId={patientId!}
        onRepeatPrescription={handleRepeatPrescription}
      />
      
      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors text-slate-500"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-6 h-6 text-blue-500" /> Novo Atendimento
            </h1>
          </div>
          <div className="text-slate-600 dark:text-slate-400 pl-11 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Paciente: <strong className="text-slate-800 dark:text-slate-200">{patient.name}</strong>
            </span>
            {executingUnit.name && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                <Building2 className="w-3.5 h-3.5" />
                <span>{executingUnit.name}</span>
                {executingUnit.cnes && (
                  <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">({executingUnit.cnes})</span>
                )}
              </span>
            )}
          </div>
        </div>
        
        {/* Stepper */}
        <div className="flex items-center gap-1 sm:gap-2 text-sm font-medium">
          {/* STEP 1 */}
          <div className={`flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-full ${currentStep === 1 ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400' : currentStep > 1 ? 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white ${currentStep === 1 ? 'bg-blue-600 dark:bg-blue-500' : currentStep > 1 ? 'bg-green-600 dark:bg-green-500' : 'bg-slate-400 dark:bg-slate-500'}`}>1</span>
            <span className={currentStep === 1 ? 'inline' : 'hidden sm:inline'}>Anamnese</span>
          </div>

          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
          
          {/* STEP 2 */}
          <div className={`flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-full ${currentStep === 2 ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400' : currentStep > 2 ? 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white ${currentStep === 2 ? 'bg-blue-600 dark:bg-blue-500' : currentStep > 2 ? 'bg-green-600 dark:bg-green-500' : 'bg-slate-400 dark:bg-slate-500'}`}>2</span>
            <span className={currentStep === 2 ? 'inline' : 'hidden sm:inline'}>Atendimento</span>
          </div>

          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
          
          {/* STEP 3 */}
          <div className={`flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-full ${currentStep === 3 ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white ${currentStep === 3 ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-400 dark:bg-slate-500'}`}>3</span>
            <span className={currentStep === 3 ? 'inline' : 'hidden sm:inline'}>Revisão</span>
          </div>
        </div>
      </div>

      <form id="record-form" onSubmit={handleSubmit}>
        
        {/* STEP 1: ANAMNESE */}
        {currentStep === 1 && (
          <Step1Anamnesis
            anamnesis={anamnesis}
            setAnamnesis={setAnamnesis}
            hasAnamnesis={hasAnamnesis}
            isAnamnesisEditing={isAnamnesisEditing}
            setIsAnamnesisEditing={setIsAnamnesisEditing}
            clinicalDataReviewed={clinicalDataReviewed}
            setClinicalDataReviewed={setClinicalDataReviewed}
            onNext={() => setCurrentStep(2)}
          />
        )}

        {/* STEP 2: ATENDIMENTO */}
        {currentStep === 2 && (
          <Step2ClinicalCare
            isAdmin={isAdmin}
            doctors={doctors}
            selectedDoctorId={selectedDoctorId}
            setSelectedDoctorId={setSelectedDoctorId}
            currentDoctor={currentDoctor}
            userName={user?.name}
            isOci={isOci}
            setIsOci={setIsOci}
            activeOciEpisodes={activeOciEpisodes}
            selectedOciEpisodeId={selectedOciEpisodeId}
            setSelectedOciEpisodeId={setSelectedOciEpisodeId}
            onOpenNewOci={() =>
              navigate('/oci/new', {
                state: {
                  preselectedPatient: patient || null,
                  returnTo: location.pathname,
                },
              })
            }
            observation={observation}
            setObservation={setObservation}
            selectedCids={selectedCids}
            cidSearchTerm={cidSearchTerm}
            setCidSearchTerm={setCidSearchTerm}
            modalCidSearchTerm={modalCidSearchTerm}
            setModalCidSearchTerm={setModalCidSearchTerm}
            isCidDropdownOpen={isCidDropdownOpen}
            setIsCidDropdownOpen={setIsCidDropdownOpen}
            isSearchingCid={isSearchingCid}
            isFetchingCid={isFetchingCid}
            cidResults={cidResults}
            onAddCid={addCid}
            onRemoveCid={removeCid}
            medications={medications}
            onAddMed={addMed}
            onUpdateMed={updateMed}
            onRemoveMed={removeMed}
            medicationsJustification={medicationsJustification}
            setMedicationsJustification={setMedicationsJustification}
            requestedExams={requestedExams}
            setRequestedExams={setRequestedExams}
            procSearchTerm={procSearchTerm}
            setProcSearchTerm={setProcSearchTerm}
            modalProcSearchTerm={modalProcSearchTerm}
            setModalProcSearchTerm={setModalProcSearchTerm}
            isProcDropdownOpen={isProcDropdownOpen}
            setIsProcDropdownOpen={setIsProcDropdownOpen}
            isSearchingProc={isSearchingProc}
            isFetchingProc={isFetchingProc}
            procResults={procResults}
            onAddExam={addExam}
            onRemoveExam={removeExam}
            examsJustification={examsJustification}
            setExamsJustification={setExamsJustification}
            hasReturn={hasReturn}
            setHasReturn={setHasReturn}
            returnValue={returnValue}
            setReturnValue={setReturnValue}
            returnUnit={returnUnit}
            setReturnUnit={setReturnUnit}
            returnPriority={returnPriority}
            setReturnPriority={setReturnPriority}
            files={files}
            onFileChange={handleFileChange}
            onRemoveFile={removeFile}
            onBack={() => setCurrentStep(1)}
            onNext={() => {
              if (validateStep2()) setCurrentStep(3);
            }}
          />
        )}

        {/* STEP 3: REVISÃO */}
        {currentStep === 3 && (
          <Step3Review
            observation={observation}
            selectedCids={selectedCids}
            hasReturn={hasReturn}
            returnValue={returnValue}
            returnUnit={returnUnit}
            returnPriority={returnPriority}
            isOci={isOci}
            medications={medications}
            medicationsJustification={medicationsJustification}
            requestedExams={requestedExams}
            examsJustification={examsJustification}
            files={files}
            isPending={createMutation.isPending}
            onBack={() => setCurrentStep(2)}
            onSelectPrescription={() => setIsPrintModalOpen(true)}
            onSelectCertificate={() => {
              setCertificateDocType('atestado');
              setIsCertificateModalOpen(true);
            }}
            onSelectAttendanceDeclaration={() => {
              setCertificateDocType('declaracao');
              setIsCertificateModalOpen(true);
            }}
            onSelectMedicalReport={() => setIsMedicalReportModalOpen(true)}
            onSelectApacReport={() => setIsApacModalOpen(true)}
          />
        )}
      </form>

      {isPrintModalOpen && (
        <PrescriptionPrintModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          patient={patient}
          currentDoctor={currentDoctor}
          executingUnit={executingUnit}
          record={{
            observation,
            selectedCids,
            medications: medications.filter(m => m.name.trim()),
            medicationsJustification,
            requestedExams: requestedExams.filter(e => e.trim()),
            examsJustification,
            hasReturn,
            returnRequestedValue: returnValue,
            returnRequestedUnit: returnUnit,
            executingUnitName: executingUnit.name,
            executingUnitCnes: executingUnit.cnes,
            doctor: currentDoctor
          }}
        />
      )}

      {isCertificateModalOpen && (
        <MedicalCertificateModal
          isOpen={isCertificateModalOpen}
          onClose={() => setIsCertificateModalOpen(false)}
          initialDocType={certificateDocType}
          patient={patient}
          currentDoctor={currentDoctor}
          executingUnit={executingUnit}
          record={{
            cid10: selectedCids[0]?.split(' - ')[0],
            cid10Secondary: selectedCids[1]?.split(' - ')[0],
            cid10AssociatedCauses: selectedCids[2]?.split(' - ')[0],
            selectedCids,
            executingUnitName: executingUnit.name,
            executingUnitCnes: executingUnit.cnes,
            doctor: currentDoctor
          }}
        />
      )}

      {isMedicalReportModalOpen && (
        <MedicalReportModal
          isOpen={isMedicalReportModalOpen}
          onClose={() => setIsMedicalReportModalOpen(false)}
          patient={patient}
          currentDoctor={currentDoctor}
          executingUnit={executingUnit}
          record={{
            observation,
            cid10: selectedCids[0]?.split(' - ')[0],
            cid10Secondary: selectedCids[1]?.split(' - ')[0],
            cid10AssociatedCauses: selectedCids[2]?.split(' - ')[0],
            selectedCids,
            medications: medications.filter(m => m.name.trim()),
            executingUnitName: executingUnit.name,
            executingUnitCnes: executingUnit.cnes,
            doctor: currentDoctor,
          }}
        />
      )}

      {isApacModalOpen && (
        <ApacReportModal
          isOpen={isApacModalOpen}
          onClose={() => setIsApacModalOpen(false)}
          patient={patient}
          currentDoctor={currentDoctor}
          executingUnit={executingUnit}
          record={{
            cid10: selectedCids[0]?.split(' - ')[0],
            cid10Secondary: selectedCids[1]?.split(' - ')[0],
            cid10AssociatedCauses: selectedCids[2]?.split(' - ')[0],
            selectedCids,
            requestedExams: requestedExams.filter(e => e.trim()),
            examsJustification,
            observation,
            executingUnitName: executingUnit.name,
            executingUnitCnes: executingUnit.cnes,
            doctor: currentDoctor
          }}
        />
      )}
    </div>
  );
};
