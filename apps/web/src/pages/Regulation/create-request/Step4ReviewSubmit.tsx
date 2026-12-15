import React from 'react';
import { Check, User, Activity, FileText, Paperclip } from 'lucide-react';
import { formatCPF, formatCNS, formatDateBR } from '../../../utils/brazilianFormatters';
import type { AnamnesisState } from './regulationRequestUtils';

interface Step4ReviewSubmitProps {
  selectedPatient: any;
  anamnesis: AnamnesisState;
  requestType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO';
  selectedProcedureObj: any;
  selectedGroupName: string;
  effectiveSelectedProcedures: any[];
  priority: string;
  selectedCid: { code: string; description: string } | null;
  clinicalJustification: string;
  clinicalHistory: string;
  files: File[];
  onEditStep: (step: number) => void;
}

export const Step4ReviewSubmit: React.FC<Step4ReviewSubmitProps> = ({
  selectedPatient,
  anamnesis,
  requestType,
  selectedProcedureObj,
  selectedGroupName,
  effectiveSelectedProcedures,
  priority,
  selectedCid,
  clinicalJustification,
  clinicalHistory,
  files,
  onEditStep,
}) => (
  <div className="space-y-4 lg:space-y-6 animate-in fade-in duration-200">
    {/* Header de Revisão */}
    <div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-lg p-4 lg:p-5 shadow-md flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-white/20 rounded-md backdrop-blur-sm">
          <Check className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base lg:text-lg font-bold">Revisão Final da Solicitação</h2>
          <p className="text-xs text-blue-100">
            Confira atentamente os dados antes de encaminhar para a Regulação Municipal.
          </p>
        </div>
      </div>
      <span className="hidden sm:inline-block px-3 py-1 bg-white/20 text-white text-xs font-bold rounded-full">
        Etapa 4 de 4
      </span>
    </div>

    {/* Bloco 1: Paciente e Anamnese */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 lg:p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-blue-600" />
          <h3 className="font-bold text-xs lg:text-sm text-slate-900 dark:text-white uppercase tracking-wider">
            1. Paciente &amp; Condições Clínicas
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onEditStep(1)}
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
        >
          Editar Etapa 1
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div>
          <span className="text-slate-400 block">Nome do Paciente:</span>
          <strong className="text-slate-800 dark:text-slate-200 text-sm">{selectedPatient?.name}</strong>
          <div className="flex flex-wrap gap-x-3 text-slate-500 mt-0.5">
            <span>CPF: <strong>{formatCPF(selectedPatient?.cpf)}</strong></span>
            <span>CNS: <strong>{formatCNS(selectedPatient?.cns)}</strong></span>
            {selectedPatient?.birthDate && <span>Nasc: {formatDateBR(selectedPatient.birthDate)}</span>}
          </div>
        </div>

        <div>
          <span className="text-slate-400 block">Condições Clínicas / Anamnese:</span>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {anamnesis.isHypertensive && <span className="px-2 py-0.5 bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 rounded font-semibold text-[10px]">Hipertenso</span>}
            {anamnesis.isDiabetic && <span className="px-2 py-0.5 bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 rounded font-semibold text-[10px]">Diabético</span>}
            {anamnesis.isSmoker && <span className="px-2 py-0.5 bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300 rounded font-semibold text-[10px]">Fumante</span>}
            {anamnesis.isOncological && <span className="px-2 py-0.5 bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 rounded font-semibold text-[10px]">Oncológico ({anamnesis.oncologicalStage || 'Sim'})</span>}
            {anamnesis.isPcd && <span className="px-2 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 rounded font-semibold text-[10px]">PcD ({anamnesis.pcdDescription || 'Sim'})</span>}
            {!anamnesis.isHypertensive && !anamnesis.isDiabetic && !anamnesis.isSmoker && !anamnesis.isOncological && !anamnesis.isPcd && (
              <span className="text-slate-400 italic">Sem comorbidades crônicas declaradas</span>
            )}
          </div>
          {(anamnesis.bloodPressure || anamnesis.weight) && (
            <div className="text-[11px] text-slate-500 mt-1">
              {anamnesis.bloodPressure && <span>PA: {anamnesis.bloodPressure} • </span>}
              {anamnesis.weight && <span>Peso: {anamnesis.weight}kg • </span>}
              {anamnesis.height && <span>Alt: {anamnesis.height}m</span>}
            </div>
          )}
        </div>
      </div>
    </div>

    {/* Bloco 2: Tipo de Solicitação, Procedimento & Prioridade */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 lg:p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-600" />
          <h3 className="font-bold text-xs lg:text-sm text-slate-900 dark:text-white uppercase tracking-wider">
            2. Tipo de Solicitação &amp; Prioridade
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onEditStep(2)}
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
        >
          Editar Etapa 2
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div>
          <span className="text-slate-400 block">Modalidade:</span>
          <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
            {requestType === 'CONSULTA' ? '🩺 Consulta Médica' : requestType === 'EXAME' ? '🧪 Exame Diagnóstico' : '⚡ Procedimento'}
          </span>
        </div>

        <div>
          <span className="text-slate-400 block">
            {requestType === 'CONSULTA'
              ? 'Consulta Médica:'
              : `${requestType === 'EXAME' ? 'Exames Solicitados' : 'Procedimentos Solicitados'} (${effectiveSelectedProcedures.length}):`}
          </span>
          {requestType === 'CONSULTA' ? (
            <strong className="text-slate-800 dark:text-slate-200 block">
              {selectedProcedureObj
                ? `${selectedProcedureObj.code ? `[${selectedProcedureObj.code}] ` : ''}${selectedProcedureObj.name}`
                : 'Não selecionado'}
            </strong>
          ) : (
            <div>
              {selectedGroupName && (
                <span className="text-slate-600 dark:text-slate-300 font-semibold block text-[11px] mb-1">
                  Grupo: {selectedGroupName}
                </span>
              )}
              {effectiveSelectedProcedures.length === 0 ? (
                <span className="text-slate-400 italic">Nenhum selecionado</span>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  {effectiveSelectedProcedures.map((p: any, idx: number) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 text-[11px] bg-slate-50 dark:bg-slate-800/50 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/60"
                    >
                      <span className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center text-[9px] font-bold shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                        {p.code ? `[${p.code}]` : ''}
                      </span>
                      <span className="truncate">{p.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <span className="text-slate-400 block">Classificação de Risco:</span>
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold mt-0.5 ${
              priority === 'URGENCIA'
                ? 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                : priority === 'PRIORITARIO'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {priority === 'URGENCIA' ? '🔴 Urgência Ambulatorial' : priority === 'PRIORITARIO' ? '🟡 Prioritário' : '🟢 Eletivo'}
          </span>
        </div>
      </div>
    </div>

    {/* Bloco 3: Diagnóstico, Justificativa & Anexos */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 lg:p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-purple-600" />
          <h3 className="font-bold text-xs lg:text-sm text-slate-900 dark:text-white uppercase tracking-wider">
            3. Diagnóstico (CID-10), Justificativa &amp; Anexos
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onEditStep(3)}
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
        >
          Editar Etapa 3
        </button>
      </div>

      <div className="space-y-3 text-xs">
        <div>
          <span className="text-slate-400 block">Diagnóstico Principal (CID-10):</span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="px-2 py-0.5 rounded bg-purple-600 text-white font-mono font-bold text-xs">
              {selectedCid?.code}
            </span>
            <strong className="text-slate-800 dark:text-slate-200">{selectedCid?.description}</strong>
          </div>
        </div>

        <div>
          <span className="text-slate-400 block">Justificativa Clínica:</span>
          <p className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md text-slate-800 dark:text-slate-200 mt-1 whitespace-pre-wrap leading-relaxed">
            {clinicalJustification}
          </p>
        </div>

        {clinicalHistory && (
          <div>
            <span className="text-slate-400 block">Histórico Clínico na UBS:</span>
            <p className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md text-slate-800 dark:text-slate-200 mt-1 whitespace-pre-wrap">
              {clinicalHistory}
            </p>
          </div>
        )}

        <div>
          <span className="text-slate-400 block">Documentos e Laudos Anexados:</span>
          {files.length > 0 ? (
            <div className="flex flex-wrap gap-2 mt-1">
              {files.map((f, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded text-xs text-indigo-700 dark:text-indigo-300"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{f.name}</span>
                  <span className="text-[10px] text-slate-400">({(f.size / 1024).toFixed(0)} KB)</span>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-slate-400 italic">Nenhum anexo adicionado (opcional).</span>
          )}
        </div>
      </div>
    </div>
  </div>
);
