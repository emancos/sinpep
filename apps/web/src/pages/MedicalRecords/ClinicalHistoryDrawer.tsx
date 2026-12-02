import React from 'react';
import { X, History, Pill, Copy, Loader2, Calendar } from 'lucide-react';
import { useMedicalRecords } from '../../hooks/useMedicalRecords';
import { formatDateBR } from '../../utils/brazilianFormatters';

interface ClinicalHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  patientId: string;
  onRepeatPrescription: (meds: { name: string; dosage: string }[]) => void;
}

export const ClinicalHistoryDrawer: React.FC<ClinicalHistoryDrawerProps> = ({
  isOpen,
  onClose,
  patientId,
  onRepeatPrescription,
}) => {
  const { data, isLoading } = useMedicalRecords(patientId, { enabled: isOpen });
  const records = data?.data || [];

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Timeline Clínica do Paciente"
    >
      <aside
        className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Timeline Clínica Anterior
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Consulte evoluções e repita prescrições em 1 clique
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            </div>
          ) : records.length === 0 ? (
            <div className="text-center py-12 text-slate-500 dark:text-slate-400">
              Nenhum atendimento anterior registrado para este paciente.
            </div>
          ) : (
            records.map((rec) => {
              const meds = Array.isArray(rec.medications)
                ? rec.medications
                    .map((m: any) =>
                      typeof m === 'string'
                        ? { name: m, dosage: '' }
                        : { name: m?.name || '', dosage: m?.dosage || '' },
                    )
                    .filter((m) => m.name)
                : [];

              return (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-100">
                      <Calendar className="w-3.5 h-3.5 text-blue-500" />
                      <span>{formatDateBR(rec.recordDate)}</span>
                    </span>
                    <span className="text-[11px] text-slate-500 truncate">
                      Dr(a). {rec.doctor?.name || 'Médico'}
                    </span>
                  </div>

                  {rec.cid10 && (
                    <div className="inline-block px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold">
                      CID: {rec.cid10}
                    </div>
                  )}

                  {rec.observation && (
                    <p className="text-slate-700 dark:text-slate-300 line-clamp-4 whitespace-pre-line">
                      {rec.observation}
                    </p>
                  )}

                  {meds.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 text-[11px]">
                          <Pill className="w-3.5 h-3.5" />
                          <span>Prescrição ({meds.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onRepeatPrescription(meds)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Repetir Prescrição</span>
                        </button>
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {meds.map((m, idx) => (
                          <li key={idx}>
                            • <strong>{m.name}</strong>
                            {m.dosage ? ` — ${m.dosage}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
