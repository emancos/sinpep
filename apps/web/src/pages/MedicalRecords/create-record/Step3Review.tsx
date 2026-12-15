import React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { MedicalDocumentDropdown } from '../../../components/MedicalDocumentDropdown';

interface Step3ReviewProps {
  observation: string;
  selectedCids: string[];
  hasReturn: boolean;
  returnValue: string;
  returnUnit: string;
  returnPriority: string;
  isOci: boolean;
  medications: Array<{ name: string; dosage: string }>;
  medicationsJustification: string;
  requestedExams: string[];
  examsJustification: string;
  files: File[];
  isPending: boolean;
  onBack: () => void;
  onSelectPrescription: () => void;
  onSelectCertificate: () => void;
  onSelectAttendanceDeclaration: () => void;
  onSelectMedicalReport: () => void;
  onSelectApacReport: () => void;
}

export const Step3Review: React.FC<Step3ReviewProps> = ({
  observation,
  selectedCids,
  hasReturn,
  returnValue,
  returnUnit,
  returnPriority,
  isOci,
  medications,
  medicationsJustification,
  requestedExams,
  examsJustification,
  files,
  isPending,
  onBack,
  onSelectPrescription,
  onSelectCertificate,
  onSelectAttendanceDeclaration,
  onSelectMedicalReport,
  onSelectApacReport,
}) => (
  <div className="space-y-6">
    <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 flex items-center gap-3">
        <CheckCircle2 className="w-6 h-6 text-green-500" />
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Revisão Final do Atendimento</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Verifique se todos os dados estão corretos antes de salvar.</p>
        </div>
      </div>
      <div className="p-6 space-y-8">
        <div>
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">História Clínica / Prescrição</h4>
          <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap bg-slate-50 dark:bg-slate-900/50 p-4 rounded-md border border-slate-200 dark:border-slate-700">
            {observation}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">CIDs Diagnosticados</h4>
            <ul className="space-y-2">
              {selectedCids.map((cid, i) => {
                const badgeLabel = i === 0 ? 'CID Primário' : i === 1 ? 'CID Secundário' : 'CID Causas Associadas';
                const badgeColor = i === 0
                  ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800'
                  : i === 1
                  ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800';
                return (
                  <li key={i} className="flex flex-col p-2.5 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700">
                    <span className={`text-[10px] font-bold uppercase w-fit px-1.5 py-0.5 rounded border mb-1 ${badgeColor}`}>
                      {badgeLabel}
                    </span>
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{cid}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Retorno Agendado</h4>
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-md flex flex-wrap items-center gap-2">
              <span>{hasReturn ? `${returnValue} ${returnUnit}` : 'Nenhum retorno agendado'}</span>
              {hasReturn && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    returnPriority === 'URGENCIA'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                      : returnPriority === 'PRIORITARIO'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  }`}
                >
                  {returnPriority === 'URGENCIA' ? 'Urgência' : returnPriority === 'PRIORITARIO' ? 'Prioritário' : 'Eletivo'}
                </span>
              )}
            </div>
            {isOci && (
              <p className="mt-3 text-sm font-bold text-orange-600 bg-orange-50 dark:bg-orange-900/30 dark:text-orange-400 p-2 rounded-md">Atendimento OCI</p>
            )}
          </div>
        </div>

        {(medications.length > 0 || requestedExams.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-slate-200 dark:border-slate-700 pt-6">
            {medications.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Medicações</h4>
                <ul className="space-y-2 mb-3">
                  {medications.filter(m => m.name).map((m, i) => (
                    <li key={i} className="text-sm bg-slate-50 dark:bg-slate-900/50 p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                      <span className="font-bold">{m.name}</span> - {m.dosage}
                    </li>
                  ))}
                </ul>
                <div className="text-xs bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 p-2 rounded-md">
                  <strong>Justificativa:</strong> {medicationsJustification}
                </div>
              </div>
            )}
            {requestedExams.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Exames e Procedimentos Solicitados ({requestedExams.length})
                  </h4>
                </div>
                <div className="max-h-48 overflow-y-auto pr-1 space-y-1.5 mb-3 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700">
                  {requestedExams.filter(e => e).map((e, i) => {
                    const [code, ...rest] = e.split(' - ');
                    const name = rest.join(' - ');
                    return (
                      <div key={i} className="flex items-center gap-2 p-1.5 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 text-xs">
                        <span className="font-mono font-bold text-blue-700 dark:text-blue-400 shrink-0">
                          {code}
                        </span>
                        <span className="text-slate-700 dark:text-slate-200 font-medium truncate" title={name || e}>
                          {name || e}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="text-xs bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 p-2.5 rounded-md border border-amber-200 dark:border-amber-800">
                  <strong>Justificativa:</strong> {examsJustification}
                </div>
              </div>
            )}
          </div>
        )}

        {files.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-700 pt-6">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Arquivos Anexados ({files.length})</h4>
            <div className="flex gap-2 flex-wrap">
              {files.map((f, i) => (
                <span key={i} className="text-xs bg-slate-100 dark:bg-slate-900 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                  {f.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>

    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        className="px-6 py-2.5 rounded-md font-medium text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
      >
        Voltar e Editar
      </button>
      <div className="flex items-center gap-3">
        <MedicalDocumentDropdown
          label="Emitir Documentos"
          buttonClassName="px-5 py-2.5 rounded-md font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 transition-colors flex items-center gap-2 cursor-pointer shadow-sm text-sm"
          onSelectPrescription={onSelectPrescription}
          onSelectCertificate={onSelectCertificate}
          onSelectAttendanceDeclaration={onSelectAttendanceDeclaration}
          onSelectMedicalReport={onSelectMedicalReport}
          onSelectApacReport={onSelectApacReport}
        />
        <button
          type="submit"
          disabled={isPending}
          className="px-8 py-2.5 rounded-md font-bold text-white bg-green-600 hover:bg-green-700 transition-colors flex items-center gap-2 disabled:opacity-50 shadow-md"
        >
          {isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
          Salvar Atendimento
        </button>
      </div>
    </div>
  </div>
);
