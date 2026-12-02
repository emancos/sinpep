import React from 'react';
import {
  AlertTriangle,
  History,
  Save,
  Trash2,
  ShieldAlert,
  User,
} from 'lucide-react';

interface StickyClinicalHeaderProps {
  patient: {
    name?: string;
    birthDate?: string;
    cns?: string;
  };
  anamnesis: {
    allergies?: string;
    isHypertensive?: boolean;
    isDiabetic?: boolean;
    isOncological?: boolean;
    isPcd?: boolean;
  };
  lastSavedAt?: string | null;
  onClearDraft?: () => void;
  onToggleHistory: () => void;
}

function getAgeText(birthDate?: string): string | null {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return `${age} anos`;
}

export const StickyClinicalHeader: React.FC<StickyClinicalHeaderProps> = ({
  patient,
  anamnesis,
  lastSavedAt,
  onClearDraft,
  onToggleHistory,
}) => {
  const ageText = getAgeText(patient.birthDate);
  const hasAllergies = Boolean(anamnesis.allergies && anamnesis.allergies.trim().length > 0);
  const hasCriticalFlags =
    hasAllergies ||
    anamnesis.isOncological ||
    anamnesis.isDiabetic ||
    anamnesis.isHypertensive ||
    anamnesis.isPcd;

  return (
    <div
      className="sticky top-0 z-20 mb-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-md px-4 py-3 space-y-2"
      role="region"
      aria-label="Barra de Segurança do Paciente"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
            <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{patient.name}</span>
          </span>
          {ageText && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              {ageText}
            </span>
          )}
          {patient.cns && (
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              CNS: {patient.cns}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastSavedAt && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <Save className="w-3.5 h-3.5" />
              <span>Rascunho salvo às {lastSavedAt}</span>
              {onClearDraft && (
                <button
                  type="button"
                  onClick={onClearDraft}
                  className="ml-1 text-emerald-600 hover:text-red-600 dark:text-emerald-400 dark:hover:text-red-400 cursor-pointer"
                  title="Descartar rascunho local"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold transition cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>Histórico Clínico</span>
          </button>
        </div>
      </div>

      {/* Alertas Críticos de Segurança do Paciente */}
      {hasCriticalFlags && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {hasAllergies && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-red-600 text-white shadow-xs">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>ALERGIA: {anamnesis.allergies}</span>
            </span>
          )}
          {anamnesis.isOncological && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
              <AlertTriangle className="w-3 h-3" />
              <span>Oncológico</span>
            </span>
          )}
          {anamnesis.isDiabetic && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
              Diabético
            </span>
          )}
          {anamnesis.isHypertensive && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-orange-800 border border-orange-300 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800">
              Hipertenso
            </span>
          )}
          {anamnesis.isPcd && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-300 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800">
              PCD
            </span>
          )}
        </div>
      )}
    </div>
  );
};
