import React from 'react';
import { Loader2, AlertTriangle, AlertCircle } from 'lucide-react';
import type { ScheduleConflictCheckResult } from '../../../hooks/useSchedules';
import { formatDateBR } from '../../../utils/brazilianFormatters';

interface ScheduleConflictAlertsProps {
  isLoadingConflicts: boolean;
  conflictData?: ScheduleConflictCheckResult;
}

export const ScheduleConflictAlerts: React.FC<ScheduleConflictAlertsProps> = ({
  isLoadingConflicts,
  conflictData,
}) => {
  return (
    <>
      {isLoadingConflicts && (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-2 animate-pulse">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
          <span>Verificando disponibilidade e possíveis conflitos no SINPeP e e-SUS Regulação...</span>
        </div>
      )}

      {conflictData && (conflictData.hasBlockingConflict || conflictData.hasWarning) && (
        <div className="space-y-3 pt-2">
          {conflictData.conflicts.map((conflict, idx) => {
            const isBlocking = conflict.severity === 'BLOCKING';
            return (
              <div
                key={idx}
                className={`p-4 rounded-xl border flex items-start gap-3 animate-in fade-in ${
                  isBlocking
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                }`}
              >
                <div className="p-1 rounded-lg shrink-0 mt-0.5">
                  {isBlocking ? (
                    <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  )}
                </div>
                <div className="flex-1 text-xs">
                  <div className="font-bold text-sm mb-1 flex items-center gap-2">
                    <span>{conflict.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isBlocking
                          ? 'bg-rose-200 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                          : 'bg-amber-200 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                      }`}
                    >
                      {conflict.source === 'ESUS' ? 'e-SUS Regulação' : 'SINPeP'}
                    </span>
                  </div>
                  <p className="leading-relaxed opacity-90">{conflict.message}</p>
                  {conflict.details?.sampleDates && conflict.details.sampleDates.length > 0 && (
                    <div className="mt-2 text-[11px] opacity-80 flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Datas coincidentes:</span>
                      {conflict.details.sampleDates.map((d: string) => (
                        <span key={d} className="px-1.5 py-0.5 bg-black/5 dark:bg-white/10 rounded font-mono">
                          {formatDateBR(d)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
