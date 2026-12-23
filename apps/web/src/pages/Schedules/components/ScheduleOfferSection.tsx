import React from 'react';
import { Activity, Layers, HelpCircle, Info, AlertTriangle } from 'lucide-react';
import type { ProcedureGroupItem } from '../../../hooks/useSchedules';

const DAYS_OF_WEEK = [
  { id: 'DOMINGO', label: 'DOMINGO' },
  { id: 'SEGUNDA', label: 'SEGUNDA-FEIRA' },
  { id: 'TERCA', label: 'TERÇA-FEIRA' },
  { id: 'QUARTA', label: 'QUARTA-FEIRA' },
  { id: 'QUINTA', label: 'QUINTA-FEIRA' },
  { id: 'SEXTA', label: 'SEXTA-FEIRA' },
  { id: 'SABADO', label: 'SÁBADO' },
];

export interface ScheduleCalculationSummary {
  totalTurnMinutes: number;
  totalSlotsPerDay: number;
  totalConfiguredMinutes: number;
  estimatedDatesCount: number;
  totalEstimatedSlots: number;
  isOverCapacity: boolean;
  overflowMinutes: number;
  remainingMinutes: number;
}

interface ScheduleOfferSectionProps {
  selectedDays: string[];
  onToggleDay: (dayId: string) => void;
  firstTimeQty: number | string;
  setFirstTimeQty: (val: number | string) => void;
  firstTimeMins: number | string;
  setFirstTimeMins: (val: number | string) => void;
  returnQty: number | string;
  setReturnQty: (val: number | string) => void;
  returnMins: number | string;
  setReturnMins: (val: number | string) => void;
  regulatorQty: number | string;
  setRegulatorQty: (val: number | string) => void;
  regulatorMins: number | string;
  setRegulatorMins: (val: number | string) => void;
  autoSlotSplit: boolean;
  setAutoSlotSplit: (val: boolean) => void;
  isLocalSchedule: boolean;
  setIsLocalSchedule: (val: boolean) => void;
  isActive: boolean;
  setIsActive: (val: boolean) => void;
  calculationSummary: ScheduleCalculationSummary | null;
  selectedGroup: ProcedureGroupItem | null;
  enabledProcedureIds: string[];
  onToggleProcedureItem: (procId: string) => void;
  onSelectAllGroupItems: () => void;
  onDeselectAllGroupItems: () => void;
}

export const ScheduleOfferSection: React.FC<ScheduleOfferSectionProps> = ({
  selectedDays,
  onToggleDay,
  firstTimeQty,
  setFirstTimeQty,
  firstTimeMins,
  setFirstTimeMins,
  returnQty,
  setReturnQty,
  returnMins,
  setReturnMins,
  regulatorQty,
  setRegulatorQty,
  regulatorMins,
  setRegulatorMins,
  autoSlotSplit,
  setAutoSlotSplit,
  isLocalSchedule,
  setIsLocalSchedule,
  isActive,
  setIsActive,
  calculationSummary,
  selectedGroup,
  enabledProcedureIds,
  onToggleProcedureItem,
  onSelectAllGroupItems,
  onDeselectAllGroupItems,
}) => {
  return (
    <>
      {/* ========================================================================= */}
      {/* BLOCO 2: OFERTA (Dias da Semana + Quotas por Tipo de Vaga + Flags) */}
      {/* ========================================================================= */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            2. OFERTA
          </span>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Coluna Esquerda: DIAS DA SEMANA */}
          <div className="lg:col-span-4 space-y-3">
            <span className="text-xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block pb-1 border-b border-slate-100 dark:border-slate-800">
              Dia da Semana
            </span>

            <div className="space-y-2 pt-1">
              {DAYS_OF_WEEK.map((day) => {
                const isChecked = selectedDays.includes(day.id);
                return (
                  <label
                    key={day.id}
                    className={`flex items-center gap-3 p-2.5 rounded-lg border transition-all cursor-pointer ${
                      isChecked
                        ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-900/20 text-blue-900 dark:text-blue-100 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleDay(day.id)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                    />
                    <span className="text-xs tracking-wide">{day.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Coluna Direita: TIPO DE OFERTA / CONSUMO POR PROCEDIMENTO & FLAGS */}
          <div className="lg:col-span-8 space-y-6">
            <div>
              <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-slate-800 mb-3">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  Tipo de Oferta
                </span>
                <span className="text-xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  Consumo por Procedimento
                </span>
              </div>

              <div className="space-y-3">
                {/* Linha 1: 1ª Vez */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <div className="w-40 shrink-0">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      1ª Vez
                    </span>
                    <span className="text-2xs text-slate-400 block">Primeira consulta/exame</span>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="flex-1 sm:w-32">
                      <label className="text-2xs text-slate-400 block mb-0.5">Quantidade</label>
                      <input
                        type="number"
                        min="0"
                        value={firstTimeQty}
                        onChange={(e) => setFirstTimeQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="0"
                        className="w-full px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-center font-semibold"
                      />
                    </div>
                    <div className="flex-1 sm:w-32">
                      <label className="text-2xs text-slate-400 block mb-0.5">Minutos</label>
                      <input
                        type="number"
                        min="0"
                        value={firstTimeMins}
                        onChange={(e) => setFirstTimeMins(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="0"
                        className="w-full px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
                      />
                    </div>
                  </div>
                </div>

                {/* Linha 2: Retorno */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <div className="w-40 shrink-0">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Retorno
                    </span>
                    <span className="text-2xs text-slate-400 block">Retorno médico ambulatorial</span>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="flex-1 sm:w-32">
                      <label className="text-2xs text-slate-400 block mb-0.5">Quantidade</label>
                      <input
                        type="number"
                        min="0"
                        value={returnQty}
                        onChange={(e) => setReturnQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="0"
                        className="w-full px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-center font-semibold"
                      />
                    </div>
                    <div className="flex-1 sm:w-32">
                      <label className="text-2xs text-slate-400 block mb-0.5">Minutos</label>
                      <input
                        type="number"
                        min="0"
                        value={returnMins}
                        onChange={(e) => setReturnMins(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="0"
                        className="w-full px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
                      />
                    </div>
                  </div>
                </div>

                {/* Linha 3: Reservada Regulador */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <div className="w-40 shrink-0">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Reservada Regulador
                    </span>
                    <span className="text-2xs text-slate-400 block">Urgência e encaixes clínicos</span>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="flex-1 sm:w-32">
                      <label className="text-2xs text-slate-400 block mb-0.5">Quantidade</label>
                      <input
                        type="number"
                        min="0"
                        value={regulatorQty}
                        onChange={(e) => setRegulatorQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="0"
                        className="w-full px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-center font-semibold"
                      />
                    </div>
                    <div className="flex-1 sm:w-32">
                      <label className="text-2xs text-slate-400 block mb-0.5">Minutos</label>
                      <input
                        type="number"
                        min="0"
                        value={regulatorMins}
                        onChange={(e) => setRegulatorMins(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="0"
                        className="w-full px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Checkboxes de Configuração */}
            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSlotSplit}
                  onChange={(e) => setAutoSlotSplit(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  Quebra automática
                  <span
                    title="Divide o intervalo de horas gerando horários fracionados individuais em blocos contínuos (1ª Vez, Retorno, Regulador)"
                    className="text-slate-400 hover:text-slate-600 cursor-help"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </span>
                </span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLocalSchedule}
                  onChange={(e) => setIsLocalSchedule(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  Agenda local
                  <span
                    title="Fica disponível apenas para reguladores e coordenadores vinculados à própria unidade executante ofertante"
                    className="text-slate-400 hover:text-slate-600 cursor-help"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </span>
                </span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tracking-wide uppercase">
                  ATIVA
                </span>
              </label>
            </div>

            {/* Card Resumo do Turno / Preview do Cálculo e Alerta de Capacidade */}
            {calculationSummary && (
              <div
                className={`p-4 rounded-xl border space-y-3 text-xs transition-colors ${
                  calculationSummary.isOverCapacity
                    ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-900/60'
                    : 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200/60 dark:border-blue-900/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex items-center gap-2 font-bold ${
                      calculationSummary.isOverCapacity
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-blue-900 dark:text-blue-200'
                    }`}
                  >
                    {calculationSummary.isOverCapacity ? (
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    ) : (
                      <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                    <span>Cálculo do Turno & Capacidade Assistencial</span>
                  </div>

                  {calculationSummary.isOverCapacity && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-200 text-rose-800 dark:bg-rose-900/70 dark:text-rose-300">
                      Tempo Excedido
                    </span>
                  )}
                </div>

                {/* Banner de Notificação de Alerta quando a soma do tempo ultrapassa o turno */}
                {calculationSummary.isOverCapacity && (
                  <div className="p-3 rounded-lg bg-rose-100/90 dark:bg-rose-900/40 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100 text-xs flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-bold block">
                        A soma do tempo de atendimento configurado por vaga ultrapassa a duração do turno!
                      </span>
                      <p className="leading-relaxed">
                        Tempo total configurado: <strong>{calculationSummary.totalConfiguredMinutes} min</strong>{' '}
                        ({Math.floor(calculationSummary.totalConfiguredMinutes / 60)}h{' '}
                        {calculationSummary.totalConfiguredMinutes % 60}min) &gt; Duração do turno:{' '}
                        <strong>{calculationSummary.totalTurnMinutes} min</strong>{' '}
                        ({Math.floor(calculationSummary.totalTurnMinutes / 60)}h{' '}
                        {calculationSummary.totalTurnMinutes % 60}min).
                      </p>
                      <p className="font-semibold text-rose-700 dark:text-rose-300 pt-0.5">
                        Excedente de <strong>+{calculationSummary.overflowMinutes} minutos</strong>. É necessário{' '}
                        <strong>aumentar o intervalo entre a hora inicial e final</strong> ou{' '}
                        <strong>diminuir o tempo de atendimento por vaga</strong>.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-2xs">Tempo de Turno</span>
                    <strong className="text-slate-800 dark:text-slate-100 font-semibold">
                      {Math.floor(calculationSummary.totalTurnMinutes / 60)}h{' '}
                      {calculationSummary.totalTurnMinutes % 60}min ({calculationSummary.totalTurnMinutes} min)
                    </strong>
                  </div>

                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-2xs">Tempo Configurado</span>
                    <strong
                      className={`font-semibold ${
                        calculationSummary.isOverCapacity
                          ? 'text-rose-600 dark:text-rose-400 font-bold'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {Math.floor(calculationSummary.totalConfiguredMinutes / 60)}h{' '}
                      {calculationSummary.totalConfiguredMinutes % 60}min ({calculationSummary.totalConfiguredMinutes} min)
                    </strong>
                  </div>

                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-2xs">Vagas / Dia</span>
                    <strong className="text-blue-600 dark:text-blue-400 font-semibold">
                      {calculationSummary.totalSlotsPerDay} vagas
                    </strong>
                  </div>

                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-2xs">Total Geral Estimado</span>
                    <strong className="text-emerald-600 dark:text-emerald-400 font-bold">
                      {calculationSummary.totalEstimatedSlots} atendimentos
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BLOCO 2.5: ITENS DO GRUPO OFERTADOS (Aparece se for selecionado um grupo) */}
      {/* ========================================================================= */}
      {selectedGroup && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-blue-200 dark:border-blue-900/50 shadow-sm overflow-hidden animate-in fade-in duration-200">
          <div className="px-5 py-3.5 bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Itens do Grupo Ofertados Nesta Escala ({selectedGroup.name})
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                {enabledProcedureIds.length} de {selectedGroup.procedures.length} selecionados
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onSelectAllGroupItems}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
              >
                Selecionar Todos
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={onDeselectAllGroupItems}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold cursor-pointer"
              >
                Desmarcar Todos
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Marque os procedimentos deste grupo que farão parte desta escala. Caso uma solicitação seja de um procedimento desmarcado, ela não poderá ser agendada nesta escala e o regulador será devidamente alertado.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto p-1">
              {selectedGroup.procedures.map((proc) => {
                const isChecked = enabledProcedureIds.includes(proc.id);
                return (
                  <label
                    key={proc.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition select-none ${
                      isChecked
                        ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/60 text-slate-900 dark:text-white'
                        : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleProcedureItem(proc.id)}
                      className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400 block">
                        {proc.code}
                      </span>
                      <span className="truncate block font-medium">
                        {proc.name}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
