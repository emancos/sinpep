import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Building2,
  Save,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useScheduleDependencies,
  useSchedule,
  useCreateSchedule,
  useUpdateSchedule,
  useCheckScheduleConflicts,
} from '../../hooks/useSchedules';
import { useAuthStore } from '../../store/useAuthStore';
import { ScheduleIdentificationSection } from './components/ScheduleIdentificationSection';
import { ScheduleOfferSection } from './components/ScheduleOfferSection';

export const CreateOrEditSchedule: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const user = useAuthStore((state) => state.user);
  const activeProfile = useAuthStore((state) => state.activeProfile);
  const isCoordinator = activeProfile?.name === 'Coordenador de Unidade';

  // Tipo de Escala: CONSULTA | EXAME | PROCEDIMENTO
  const [scheduleType, setScheduleType] = useState<'CONSULTA' | 'EXAME' | 'PROCEDIMENTO'>('CONSULTA');

  // State dos Selects Dependentes
  const [healthCenterId, setHealthCenterId] = useState('');
  const [procedureId, setProcedureId] = useState('');
  const [procedureGroupId, setProcedureGroupId] = useState('');
  const [enabledProcedureIds, setEnabledProcedureIds] = useState<string[]>([]);
  const [doctorId, setDoctorId] = useState('');
  const [cbo, setCbo] = useState('');

  // Vigência & Horários
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  // Oferta: Dias da Semana
  const [selectedDays, setSelectedDays] = useState<string[]>([]);

  // Oferta: Quantidades e Minutos
  const [firstTimeQty, setFirstTimeQty] = useState<number | string>('');
  const [firstTimeMins, setFirstTimeMins] = useState<number | string>('');
  const [returnQty, setReturnQty] = useState<number | string>('');
  const [returnMins, setReturnMins] = useState<number | string>('');
  const [regulatorQty, setRegulatorQty] = useState<number | string>('');
  const [regulatorMins, setRegulatorMins] = useState<number | string>('');

  // Flags
  const [autoSlotSplit, setAutoSlotSplit] = useState(false);
  const [isLocalSchedule, setIsLocalSchedule] = useState(false);
  const [isActive, setIsActive] = useState(true);

  // Observações
  const [notes, setNotes] = useState('');

  // Se for Coordenador de Unidade, trava a unidade no seu healthCenterId
  useEffect(() => {
    if (isCoordinator && user?.healthCenterId && !healthCenterId) {
      setHealthCenterId(user.healthCenterId);
    }
  }, [isCoordinator, user?.healthCenterId, healthCenterId]);

  // Consulta das dependências reativas dos 4 selects
  const {
    data: deps,
    isLoading: isLoadingDeps,
    isFetching: isFetchingDeps,
    isError: isDepsError,
    refetch: refetchDeps,
  } = useScheduleDependencies({
    healthCenterId: healthCenterId || undefined,
    procedureId: procedureId || undefined,
    procedureGroupId: procedureGroupId || undefined,
    doctorId: doctorId || undefined,
    cbo: cbo || undefined,
    scheduleType,
  });

  // Query da escala para edição
  const { data: existingSchedule, isLoading: isLoadingExisting } = useSchedule(id || '');

  // Verificação em tempo real de conflitos no SINPeP e compromissos no e-SUS Regulação
  const selectedDoctorOption = deps?.doctors?.find((d) => d.id === doctorId);
  const { data: conflictData, isLoading: isLoadingConflicts } = useCheckScheduleConflicts({
    doctorId: doctorId || undefined,
    doctorName: selectedDoctorOption?.name || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    startTime: startTime || undefined,
    endTime: endTime || undefined,
    daysOfWeek: selectedDays,
    excludeScheduleId: id || undefined,
  });

  // Popula dados ao editar
  useEffect(() => {
    if (existingSchedule && isEditing) {
      setScheduleType((existingSchedule.scheduleType as any) || 'CONSULTA');
      setHealthCenterId(existingSchedule.executingHealthCenterId);
      setProcedureId(existingSchedule.procedureId || '');
      setProcedureGroupId(existingSchedule.procedureGroupId || '');
      setEnabledProcedureIds(existingSchedule.enabledProcedureIds || []);
      setDoctorId(existingSchedule.doctorId);
      setCbo(existingSchedule.cbo);
      setStartDate(existingSchedule.startDate);
      setEndDate(existingSchedule.endDate);
      setStartTime(existingSchedule.startTime);
      setEndTime(existingSchedule.endTime);
      setSelectedDays(existingSchedule.daysOfWeek || []);
      setFirstTimeQty(existingSchedule.firstTimeQuantity);
      setFirstTimeMins(existingSchedule.firstTimeMinutes);
      setReturnQty(existingSchedule.returnQuantity);
      setReturnMins(existingSchedule.returnMinutes);
      setRegulatorQty(existingSchedule.regulatorReservedQuantity);
      setRegulatorMins(existingSchedule.regulatorReservedMinutes);
      setAutoSlotSplit(existingSchedule.autoSlotSplit);
      setIsLocalSchedule(existingSchedule.isLocalSchedule);
      setIsActive(existingSchedule.isActive);
      setNotes(existingSchedule.notes || '');
    }
  }, [existingSchedule, isEditing]);

  // Grupo selecionado atual
  const selectedGroup = useMemo(() => {
    if (!procedureGroupId || !deps?.procedureGroups) return null;
    return deps.procedureGroups.find((g) => g.id === procedureGroupId) || null;
  }, [procedureGroupId, deps?.procedureGroups]);

  // Reconciliação quando as opções dependentes mudam (somente após o fetch finalizar para evitar race condition)
  useEffect(() => {
    if (!deps || isFetchingDeps || (isEditing && isLoadingExisting)) return;

    // Se o estabelecimento selecionado não for mais válido
    if (healthCenterId && !isCoordinator && !deps.healthCenters.some((c) => c.id === healthCenterId)) {
      setHealthCenterId('');
    }

    // Se o procedimento selecionado não for compatível com as opções filtradas
    if (procedureId && !deps.procedures.some((p) => p.id === procedureId)) {
      setProcedureId('');
    }

    // Se o grupo de procedimento selecionado não for compatível
    if (procedureGroupId && !deps.procedureGroups.some((g) => g.id === procedureGroupId)) {
      setProcedureGroupId('');
      setEnabledProcedureIds([]);
    }

    // Se o médico selecionado não for compatível com as opções filtradas
    if (doctorId && !deps.doctors.some((d) => d.id === doctorId)) {
      setDoctorId('');
    }

    // Se o CBO selecionado não for compatível com as opções filtradas
    if (cbo && !deps.cbos.some((c) => c.cbo === cbo)) {
      setCbo('');
    }
  }, [deps, isFetchingDeps, isEditing, isLoadingExisting, healthCenterId, procedureId, procedureGroupId, doctorId, cbo, isCoordinator]);

  // Se vigência inicial e final forem iguais, seleciona o dia automaticamente
  useEffect(() => {
    if (startDate && endDate && startDate === endDate && selectedDays.length === 0) {
      const dateObj = new Date(`${startDate}T00:00:00`);
      const dayMap: Record<number, string> = {
        0: 'DOMINGO',
        1: 'SEGUNDA',
        2: 'TERCA',
        3: 'QUARTA',
        4: 'QUINTA',
        5: 'SEXTA',
        6: 'SABADO',
      };
      const dayName = dayMap[dateObj.getDay()];
      if (dayName) {
        setSelectedDays([dayName]);
      }
    }
  }, [startDate, endDate, selectedDays.length]);

  const createMutation = useCreateSchedule();
  const updateMutation = useUpdateSchedule();

  // Handlers para troca de tipo e limpeza dinâmica
  const handleScheduleTypeChange = (newType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO') => {
    if (scheduleType === newType) return;
    setScheduleType(newType);
    setProcedureId('');
    setProcedureGroupId('');
    setEnabledProcedureIds([]);
    setDoctorId('');
    setCbo('');
    if (!isCoordinator) {
      setHealthCenterId('');
    }
  };

  const handleClearHealthCenter = () => {
    setHealthCenterId('');
    setProcedureId('');
    setProcedureGroupId('');
    setEnabledProcedureIds([]);
    setDoctorId('');
    setCbo('');
  };

  const handleClearProcedure = () => {
    setProcedureId('');
    setProcedureGroupId('');
    setEnabledProcedureIds([]);
    setDoctorId('');
    setCbo('');
  };

  const handleClearDoctor = () => {
    setDoctorId('');
    setCbo('');
  };

  const handleClearCbo = () => {
    setCbo('');
    setDoctorId('');
  };

  const handleProcedureSelectChange = (val: string) => {
    if (!val) {
      handleClearProcedure();
      return;
    }
    if (val.startsWith('GROUP:')) {
      const gId = val.replace('GROUP:', '');
      setProcedureGroupId(gId);
      setProcedureId('');
      const groupObj = deps?.procedureGroups.find((g) => g.id === gId);
      const procIds = (groupObj?.procedures || []).map((p) => p.id);
      setEnabledProcedureIds(procIds);
    } else {
      const pId = val.replace('PROC:', '');
      setProcedureId(pId);
      setProcedureGroupId('');
      setEnabledProcedureIds([]);
    }
  };

  const handleToggleProcedureItem = (procId: string) => {
    setEnabledProcedureIds((prev) =>
      prev.includes(procId) ? prev.filter((id) => id !== procId) : [...prev, procId],
    );
  };

  const handleSelectAllGroupItems = () => {
    if (!selectedGroup) return;
    setEnabledProcedureIds(selectedGroup.procedures.map((p) => p.id));
  };

  const handleDeselectAllGroupItems = () => {
    setEnabledProcedureIds([]);
  };

  // Cálculo do tempo de turno e vagas em tempo real
  const calculationSummary = useMemo(() => {
    if (!startTime || !endTime) return null;
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    const totalTurnMinutes = (endH * 60 + endM) - (startH * 60 + startM);

    const totalSlotsPerDay = Number(firstTimeQty || 0) + Number(returnQty || 0) + Number(regulatorQty || 0);

    const totalConfiguredMinutes =
      Number(firstTimeQty || 0) * Number(firstTimeMins || 0) +
      Number(returnQty || 0) * Number(returnMins || 0) +
      Number(regulatorQty || 0) * Number(regulatorMins || 0);

    const isOverCapacity = totalTurnMinutes > 0 && totalConfiguredMinutes > totalTurnMinutes;
    const overflowMinutes = isOverCapacity ? totalConfiguredMinutes - totalTurnMinutes : 0;
    const remainingMinutes = totalTurnMinutes > 0 && totalConfiguredMinutes <= totalTurnMinutes ? totalTurnMinutes - totalConfiguredMinutes : 0;

    // Contagem de dias entre startDate e endDate
    let estimatedDatesCount = 0;
    if (startDate && endDate && selectedDays.length > 0) {
      const cur = new Date(`${startDate}T00:00:00`);
      const end = new Date(`${endDate}T00:00:00`);
      const dayMap: Record<number, string> = {
        0: 'DOMINGO', 1: 'SEGUNDA', 2: 'TERCA', 3: 'QUARTA', 4: 'QUINTA', 5: 'SEXTA', 6: 'SABADO'
      };
      while (cur <= end) {
        if (selectedDays.includes(dayMap[cur.getDay()])) {
          estimatedDatesCount++;
        }
        cur.setDate(cur.getDate() + 1);
      }
    }

    return {
      totalTurnMinutes,
      totalSlotsPerDay,
      totalConfiguredMinutes,
      estimatedDatesCount,
      totalEstimatedSlots: estimatedDatesCount * totalSlotsPerDay,
      isOverCapacity,
      overflowMinutes,
      remainingMinutes,
    };
  }, [startTime, endTime, firstTimeQty, firstTimeMins, returnQty, returnMins, regulatorQty, regulatorMins, startDate, endDate, selectedDays]);

  const handleToggleDay = (dayId: string) => {
    setSelectedDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId],
    );
  };

  const handleReset = () => {
    setScheduleType('CONSULTA');
    if (!isCoordinator) {
      setHealthCenterId('');
    }
    setProcedureId('');
    setProcedureGroupId('');
    setEnabledProcedureIds([]);
    setDoctorId('');
    setCbo('');
    setStartDate('');
    setEndDate('');
    setStartTime('');
    setEndTime('');
    setSelectedDays([]);
    setFirstTimeQty('');
    setFirstTimeMins('');
    setReturnQty('');
    setReturnMins('');
    setRegulatorQty('');
    setRegulatorMins('');
    setAutoSlotSplit(false);
    setIsLocalSchedule(false);
    setIsActive(true);
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!healthCenterId) {
      toast.error('Selecione o Estabelecimento de Saúde.');
      return;
    }
    if (!procedureId && !procedureGroupId) {
      toast.error('Selecione o Procedimento ou Grupo de Procedimentos.');
      return;
    }
    if (procedureGroupId && enabledProcedureIds.length === 0) {
      toast.error('Selecione ao menos um procedimento do grupo para ofertar nesta escala.');
      return;
    }
    if (!doctorId) {
      toast.error('Selecione o Profissional.');
      return;
    }
    if (!cbo) {
      toast.error('Selecione o CBO.');
      return;
    }
    if (!startDate || !endDate) {
      toast.error('Preencha a vigência inicial e final da escala.');
      return;
    }
    if (!startTime || !endTime) {
      toast.error('Informe a hora inicial e final do turno de atendimento.');
      return;
    }
    if (selectedDays.length === 0) {
      toast.error('Selecione ao menos um dia da semana para o atendimento.');
      return;
    }

    if (conflictData?.hasBlockingConflict) {
      const blocking = conflictData.conflicts.find((c) => c.severity === 'BLOCKING');
      toast.error(blocking?.message || 'Existe conflito de horário impeditivo com outra escala deste profissional.');
      return;
    }

    if (calculationSummary?.isOverCapacity) {
      toast.error(
        `A soma do tempo de atendimento configurado (${calculationSummary.totalConfiguredMinutes} min) excede o intervalo do turno (${calculationSummary.totalTurnMinutes} min). Aumente o intervalo entre a hora inicial e hora final ou diminua o tempo de atendimento por vaga.`,
        { duration: 7000 }
      );
      return;
    }

    const totalSlots = Number(firstTimeQty || 0) + Number(returnQty || 0) + Number(regulatorQty || 0);
    if (totalSlots === 0) {
      toast.error('Informe a quantidade de ao menos um tipo de vaga (1ª Vez, Retorno ou Reserva para Regulador).');
      return;
    }

    const payload = {
      executingHealthCenterId: healthCenterId,
      scheduleType,
      procedureId: procedureId || undefined,
      procedureGroupId: procedureGroupId || undefined,
      enabledProcedureIds: procedureGroupId ? enabledProcedureIds : undefined,
      doctorId,
      cbo,
      startDate,
      endDate,
      startTime,
      endTime,
      daysOfWeek: selectedDays,
      firstTimeQuantity: Number(firstTimeQty) || 0,
      firstTimeMinutes: Number(firstTimeMins) || 0,
      returnQuantity: Number(returnQty) || 0,
      returnMinutes: Number(returnMins) || 0,
      regulatorReservedQuantity: Number(regulatorQty) || 0,
      regulatorReservedMinutes: Number(regulatorMins) || 0,
      autoSlotSplit,
      isLocalSchedule,
      isActive,
      notes: notes.trim() || undefined,
    };

    try {
      if (isEditing && id) {
        const updated = await updateMutation.mutateAsync({ id, data: payload });
        const rescheduledCount = Number(updated?.rescheduledAppointmentsCount || 0);
        if (rescheduledCount > 0) {
          toast.success(
            `Escala atualizada! ${rescheduledCount} ${rescheduledCount === 1 ? 'agendamento de paciente teve a data atualizada' : 'agendamentos de pacientes tiveram as datas atualizadas'} automaticamente.`,
          );
        } else {
          toast.success('Escala de atendimento atualizada com sucesso!');
        }
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('Escala de atendimento criada com sucesso!');
      }
      navigate('/schedules');
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || 'Falha ao salvar a escala de atendimento. Verifique conflitos de horário.',
      );
    }
  };

  if (isLoadingExisting && isEditing) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // Monta o valor atual do select de procedimento/grupo
  const currentProcedureValue = procedureGroupId
    ? `GROUP:${procedureGroupId}`
    : procedureId
    ? `PROC:${procedureId}`
    : '';

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <Link
            to="/schedules"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isEditing ? 'Editar Escala de Atendimento' : 'Nova Escala de Atendimento'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isEditing
                ? 'Atualize os dados e a vigência da escala'
                : 'Defina a oferta de vagas, horário e profissional da unidade executante'}
            </p>
          </div>
        </div>

        {isCoordinator && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-semibold border border-blue-200 dark:border-blue-800">
            <Building2 className="w-3.5 h-3.5" />
            <span>Perfil: Coordenador de Unidade</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ========================================================================= */}
        {/* BLOCO 1: ESCALA (Tipo de Escala + 4 Selects Dependentes + Vigência e Horas) */}
        {/* ========================================================================= */}
        <ScheduleIdentificationSection
          scheduleType={scheduleType}
          onScheduleTypeChange={handleScheduleTypeChange}
          deps={deps}
          isLoadingDeps={isLoadingDeps}
          isFetchingDeps={isFetchingDeps}
          isDepsError={isDepsError}
          onRefetchDeps={() => refetchDeps()}
          isCoordinator={isCoordinator}
          userHealthCenterId={user?.healthCenterId}
          healthCenterId={healthCenterId}
          setHealthCenterId={setHealthCenterId}
          onClearHealthCenter={handleClearHealthCenter}
          currentProcedureValue={currentProcedureValue}
          onProcedureSelectChange={handleProcedureSelectChange}
          onClearProcedure={handleClearProcedure}
          doctorId={doctorId}
          setDoctorId={setDoctorId}
          onClearDoctor={handleClearDoctor}
          cbo={cbo}
          setCbo={setCbo}
          onClearCbo={handleClearCbo}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          startTime={startTime}
          setStartTime={setStartTime}
          endTime={endTime}
          setEndTime={setEndTime}
          isLoadingConflicts={isLoadingConflicts}
          conflictData={conflictData}
        />

        {/* ========================================================================= */}
        {/* BLOCO 2 & 2.5: OFERTA (Dias da Semana + Quotas + Flags + Itens do Grupo) */}
        {/* ========================================================================= */}
        <ScheduleOfferSection
          selectedDays={selectedDays}
          onToggleDay={handleToggleDay}
          firstTimeQty={firstTimeQty}
          setFirstTimeQty={setFirstTimeQty}
          firstTimeMins={firstTimeMins}
          setFirstTimeMins={setFirstTimeMins}
          returnQty={returnQty}
          setReturnQty={setReturnQty}
          returnMins={returnMins}
          setReturnMins={setReturnMins}
          regulatorQty={regulatorQty}
          setRegulatorQty={setRegulatorQty}
          regulatorMins={regulatorMins}
          setRegulatorMins={setRegulatorMins}
          autoSlotSplit={autoSlotSplit}
          setAutoSlotSplit={setAutoSlotSplit}
          isLocalSchedule={isLocalSchedule}
          setIsLocalSchedule={setIsLocalSchedule}
          isActive={isActive}
          setIsActive={setIsActive}
          calculationSummary={calculationSummary}
          selectedGroup={selectedGroup}
          enabledProcedureIds={enabledProcedureIds}
          onToggleProcedureItem={handleToggleProcedureItem}
          onSelectAllGroupItems={handleSelectAllGroupItems}
          onDeselectAllGroupItems={handleDeselectAllGroupItems}
        />

        {/* ========================================================================= */}
        {/* BLOCO 3: OBSERVAÇÃO */}
        {/* ========================================================================= */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              3. OBSERVAÇÃO
            </span>
          </div>

          <div className="p-5 sm:p-6">
            <textarea
              rows={4}
              placeholder="Digite orientações de preparo, documentos obrigatórios que o paciente deve portar ou instruções para o atendimento..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* ========================================================================= */}
        {/* AÇÕES DE RODAPÉ (SALVAR / LIMPAR / VOLTAR - Padrão do Protótipo) */}
        {/* ========================================================================= */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending || Boolean(calculationSummary?.isOverCapacity)}
              className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-[#28a745] hover:bg-[#218838] text-white font-bold text-sm uppercase tracking-wide shadow-sm hover:shadow transition-all duration-200 cursor-pointer active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              title={
                calculationSummary?.isOverCapacity
                  ? 'Ajuste os tempos de atendimento ou o intervalo do turno para salvar a escala'
                  : 'Salvar escala de atendimento'
              }
            >
              {(createMutation.isPending || updateMutation.isPending) ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>SALVAR</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 font-bold text-sm uppercase tracking-wide transition-colors cursor-pointer"
            >
              LIMPAR
            </button>
          </div>

          <Link
            to="/schedules"
            className="w-full sm:w-auto px-4 py-2.5 text-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-bold text-sm uppercase tracking-wide transition-colors"
          >
            VOLTAR
          </Link>
        </div>
      </form>
    </div>
  );
};
