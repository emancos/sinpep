import React from 'react';
import {
  Calendar,
  Stethoscope,
  Scissors,
  Activity,
  Loader2,
  X,
  AlertTriangle,
  AlertCircle,
} from 'lucide-react';
import type {
  ScheduleConflictCheckResult,
  ScheduleDependencies,
} from '../../../hooks/useSchedules';
import { ScheduleConflictAlerts } from './ScheduleConflictAlerts';

interface ScheduleIdentificationSectionProps {
  scheduleType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO';
  onScheduleTypeChange: (newType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO') => void;
  deps?: ScheduleDependencies;
  isLoadingDeps: boolean;
  isFetchingDeps: boolean;
  isDepsError: boolean;
  onRefetchDeps: () => void;
  isCoordinator: boolean;
  userHealthCenterId?: string | null;
  healthCenterId: string;
  setHealthCenterId: (val: string) => void;
  onClearHealthCenter: () => void;
  currentProcedureValue: string;
  onProcedureSelectChange: (val: string) => void;
  onClearProcedure: () => void;
  doctorId: string;
  setDoctorId: (val: string) => void;
  onClearDoctor: () => void;
  cbo: string;
  setCbo: (val: string) => void;
  onClearCbo: () => void;
  startDate: string;
  setStartDate: (val: string) => void;
  endDate: string;
  setEndDate: (val: string) => void;
  startTime: string;
  setStartTime: (val: string) => void;
  endTime: string;
  setEndTime: (val: string) => void;
  isLoadingConflicts: boolean;
  conflictData?: ScheduleConflictCheckResult;
}

export const ScheduleIdentificationSection: React.FC<ScheduleIdentificationSectionProps> = ({
  scheduleType,
  onScheduleTypeChange,
  deps,
  isLoadingDeps,
  isFetchingDeps,
  isDepsError,
  onRefetchDeps,
  isCoordinator,
  userHealthCenterId,
  healthCenterId,
  setHealthCenterId,
  onClearHealthCenter,
  currentProcedureValue,
  onProcedureSelectChange,
  onClearProcedure,
  doctorId,
  setDoctorId,
  onClearDoctor,
  cbo,
  setCbo,
  onClearCbo,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  startTime,
  setStartTime,
  endTime,
  setEndTime,
  isLoadingConflicts,
  conflictData,
}) => {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
          <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          1. ESCALA
        </span>
        {(isLoadingDeps || isFetchingDeps) && (
          <span className="text-xs text-blue-600 dark:text-blue-400 flex items-center gap-1 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Atualizando opções...
          </span>
        )}
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {isDepsError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Não foi possível carregar as opções dos selects de escala.</span>
            </div>
            <button
              type="button"
              onClick={onRefetchDeps}
              className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shrink-0"
            >
              Recarregar opções
            </button>
          </div>
        )}

        {/* Seletor do Tipo de Escala: CONSULTA | EXAME | PROCEDIMENTO */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700/60">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <span>Tipo de Escala:</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => onScheduleTypeChange('CONSULTA')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                scheduleType === 'CONSULTA'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              CONSULTA
            </button>
            <button
              type="button"
              onClick={() => onScheduleTypeChange('EXAME')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                scheduleType === 'EXAME'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              EXAME
            </button>
            <button
              type="button"
              onClick={() => onScheduleTypeChange('PROCEDIMENTO')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                scheduleType === 'PROCEDIMENTO'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              PROCEDIMENTO
            </button>
          </div>
        </div>

        {/* Linha 1: 4 Selects Dependentes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Estabelecimento */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Estabelecimento *
            </label>
            <div className="relative">
              <select
                required
                disabled={isCoordinator && Boolean(userHealthCenterId)}
                value={healthCenterId}
                onChange={(e) => setHealthCenterId(e.target.value)}
                className="w-full pl-3 pr-12 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-75 disabled:cursor-not-allowed truncate"
              >
                <option value="">Selecione o Estabelecimento...</option>
                {deps?.healthCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              {healthCenterId && !isCoordinator && (
                <button
                  type="button"
                  onClick={onClearHealthCenter}
                  className="absolute right-7 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Limpar seleção"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Procedimento / Grupo */}
          <div>
            <label htmlFor="procedureSelect" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {scheduleType === 'CONSULTA' ? 'Procedimento *' : 'Procedimento / Grupo *'}
            </label>
            <div className="relative">
              <select
                id="procedureSelect"
                required
                value={currentProcedureValue}
                onChange={(e) => onProcedureSelectChange(e.target.value)}
                className="w-full pl-3 pr-12 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 truncate"
              >
                <option value="">
                  {scheduleType === 'CONSULTA'
                    ? deps && deps.procedures.length === 0 && (healthCenterId || doctorId)
                      ? 'Nenhum procedimento com cota disponível'
                      : 'Selecione o Procedimento...'
                    : deps && deps.procedures.length === 0 && (deps.procedureGroups?.length || 0) === 0 && (healthCenterId || doctorId)
                      ? 'Nenhum procedimento com cota disponível'
                      : 'Selecione o Procedimento ou Grupo...'}
                </option>

                {/* Se não for consulta e existirem grupos, lista os grupos primeiro */}
                {scheduleType !== 'CONSULTA' && deps?.procedureGroups && deps.procedureGroups.length > 0 && (
                  <optgroup label="Grupos de Procedimentos">
                    {deps.procedureGroups.map((g) => (
                      <option key={`GROUP:${g.id}`} value={`GROUP:${g.id}`}>
                        {g.label} ({g.procedures.length} procedimentos)
                      </option>
                    ))}
                  </optgroup>
                )}

                {/* Procedimentos Individuais */}
                {deps?.procedures && deps.procedures.length > 0 && (
                  <optgroup label={scheduleType !== 'CONSULTA' ? 'Procedimentos Individuais' : 'Consultas'}>
                    {deps.procedures.map((p) => (
                      <option key={`PROC:${p.id}`} value={`PROC:${p.id}`}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {currentProcedureValue && (
                <button
                  type="button"
                  onClick={onClearProcedure}
                  className="absolute right-7 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Limpar seleção"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {healthCenterId && (deps?.procedures?.some((p) => p.hasQuota) || deps?.procedureGroups?.some((g) => g.hasQuota)) ? (
              <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Exibindo procedimentos com cotas pactuadas nesta unidade executante.
              </p>
            ) : healthCenterId && deps && deps.procedures.length === 0 && (deps.procedureGroups?.length || 0) === 0 ? (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                Nenhum procedimento com cota configurada para esta unidade ou profissional selecionado.
              </p>
            ) : null}
          </div>

          {/* Profissional */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Profissional *
            </label>
            <div className="relative">
              <select
                required
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full pl-3 pr-12 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 truncate"
              >
                <option value="">Selecione o Profissional...</option>
                {deps?.doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
              {doctorId && (
                <button
                  type="button"
                  onClick={onClearDoctor}
                  className="absolute right-7 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Limpar seleção"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* CBO */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              CBO *
            </label>
            <div className="relative">
              <select
                required
                value={cbo}
                onChange={(e) => setCbo(e.target.value)}
                className="w-full pl-3 pr-12 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 truncate"
              >
                <option value="">Selecione o CBO...</option>
                {deps?.cbos.map((c) => (
                  <option key={c.cbo} value={c.cbo}>
                    {c.label}
                  </option>
                ))}
              </select>
              {cbo && (
                <button
                  type="button"
                  onClick={onClearCbo}
                  className="absolute right-7 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Limpar seleção"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Linha 2: Vigência e Horários */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          {/* Vigência Inicial */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Vigência inicial *
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Vigência Final */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Vigência final *
            </label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              min={startDate}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <span className="text-[11px] text-slate-400 mt-0.5 block">Limite máx. 6 meses</span>
          </div>

          {/* Hora Inicial */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Hora inicial *
            </label>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Hora Final */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Hora final *
            </label>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Alerta de Conflito de Horário e Verificação do e-SUS Regulação */}
        <ScheduleConflictAlerts
          isLoadingConflicts={isLoadingConflicts}
          conflictData={conflictData}
        />
      </div>
    </div>
  );
};
