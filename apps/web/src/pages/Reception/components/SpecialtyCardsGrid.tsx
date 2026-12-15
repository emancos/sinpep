import React from 'react';
import { DoorOpen, AlertCircle, Users } from 'lucide-react';
import type { SpecialtyScheduleMeta } from '../../../services/reception';

interface SpecialtyCardsGridProps {
  entries: Array<[string, any]>;
  roomAllocationsMap: Record<string, any>;
  specialtyMetaMap: Record<string, SpecialtyScheduleMeta>;
  isDoctor: boolean;
  onSelectSpecialty: (specialty: string) => void;
}

export const SpecialtyCardsGrid: React.FC<SpecialtyCardsGridProps> = ({
  entries,
  roomAllocationsMap,
  specialtyMetaMap,
  isDoctor,
  onSelectSpecialty,
}) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {entries.map(([specialty, patients]) => {
      const queuedCount = (patients as any[]).filter((p: any) => p.isQueued).length;
      const specAllocation = roomAllocationsMap[specialty.trim().toUpperCase()];
      const specMeta: SpecialtyScheduleMeta | undefined = specialtyMetaMap[specialty];
      const sources = specMeta?.sources || [];
      const hasEsus = sources.includes('ESUS') || (patients as any[]).some((p: any) => p.source !== 'SINPEP');
      const hasSinpep = sources.includes('SINPEP') || (patients as any[]).some((p: any) => p.source === 'SINPEP');
      const availableSlots = specMeta?.sinpepAvailableSlots || 0;
      const sinpepSchedules = specMeta?.sinpepSchedules || [];

      return (
        <button
          key={specialty}
          onClick={() => onSelectSpecialty(specialty)}
          className="flex flex-col justify-between p-6 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md hover:border-blue-300 transition-all text-left group min-h-[155px]"
        >
          <div>
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {hasEsus && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  e-SUS
                </span>
              )}
              {hasSinpep && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  SINPeP
                </span>
              )}
            </div>

            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {specialty}
            </h3>

            {sinpepSchedules.length > 0 && (
              <div className="mt-1.5 space-y-0.5">
                {sinpepSchedules.slice(0, 2).map((sch) => (
                  <p key={sch.scheduleId} className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">{sch.doctorName}</span>
                    {sch.startTime && sch.endTime ? ` • ${sch.startTime} - ${sch.endTime}` : ''}
                  </p>
                ))}
              </div>
            )}

            <div className="mt-3">
              {specAllocation?.room ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <DoorOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Sala {specAllocation.room.number} • {specAllocation.room.name}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                  <span>Ambulatório pendente</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mt-5 pt-3 border-t border-slate-100 dark:border-slate-700/60 text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span className="font-medium text-xs">
                {isDoctor
                  ? `${queuedCount} na fila (${patients.length} agendados)`
                  : `${patients.length} ${patients.length === 1 ? 'paciente' : 'pacientes'}`}
              </span>
            </div>
            {availableSlots > 0 && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {availableSlots} {availableSlots === 1 ? 'vaga livre' : 'vagas livres'}
              </span>
            )}
          </div>
        </button>
      );
    })}
  </div>
);
