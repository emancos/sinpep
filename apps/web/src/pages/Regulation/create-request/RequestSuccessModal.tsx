import React from 'react';
import { Check, AlertCircle, Printer } from 'lucide-react';
import type { RegulationRequest } from '../../../services/regulation';

interface RequestSuccessModalProps {
  completedRequest: RegulationRequest;
  onPrint: () => void;
  onFinish: () => void;
}

export const RequestSuccessModal: React.FC<RequestSuccessModalProps> = ({
  completedRequest,
  onPrint,
  onFinish,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
    <div className="bg-white dark:bg-slate-900 rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-center space-y-4">
      <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
        <Check className="w-8 h-8 stroke-[3]" />
      </div>

      <div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Solicitação Protocolada com Sucesso!
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          A solicitação foi registrada no sistema de regulação municipal.
        </p>
      </div>

      <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-800 text-left text-xs space-y-1.5">
        <div className="flex justify-between items-center pb-1.5 border-b border-slate-200 dark:border-slate-700">
          <span className="text-slate-500 font-semibold">Protocolo:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
            #{completedRequest.protocolNumber}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-500 font-semibold">Paciente:</span>
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[240px]">
            {completedRequest.patient?.name}
          </span>
        </div>
        {completedRequest.groupProcedures && completedRequest.groupProcedures.length > 0 ? (
          <div className="space-y-1">
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-500 font-semibold">Grupo / Procedimentos:</span>
              {completedRequest.procedureGroup && (
                <span className="font-semibold text-blue-600 dark:text-blue-400 truncate max-w-[240px]">
                  {completedRequest.procedureGroup.name}
                </span>
              )}
            </div>
            <div className="pl-2.5 border-l-2 border-blue-500 space-y-0.5 max-h-28 overflow-y-auto">
              {completedRequest.groupProcedures.map((gp, idx) => (
                <div key={idx} className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {idx + 1}. {gp.name}{' '}
                  {gp.sigtapCode || gp.code ? `(${gp.sigtapCode || gp.code})` : ''}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex justify-between items-center">
            <span className="text-slate-500 font-semibold">Procedimento:</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400 truncate max-w-[240px]">
              {completedRequest.procedure
                ? `${completedRequest.procedure.code} - ${completedRequest.procedure.name}`
                : completedRequest.specialty?.name}
            </span>
          </div>
        )}
        <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
          <span className="text-slate-500 font-semibold">Situação:</span>
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
            {completedRequest.status === 'AGENDADA'
              ? 'AGENDADA NA ESCALA'
              : 'AGUARDANDO ABERTURA DE VAGAS / REGULAÇÃO'}
          </span>
        </div>
      </div>

      {completedRequest.status !== 'AGENDADA' && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-lg text-left text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            Não há vagas ou agendas abertas disponíveis para este procedimento no momento.
            A solicitação permanecerá na fila de regulação para agendamento oportuno.
          </span>
        </div>
      )}

      <div className="pt-2 flex flex-col sm:flex-row items-center gap-2 justify-center">
        <button
          type="button"
          onClick={onPrint}
          className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-98"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir Ficha de Solicitação</span>
        </button>

        <button
          type="button"
          onClick={onFinish}
          className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition cursor-pointer"
        >
          Concluir
        </button>
      </div>
    </div>
  </div>
);
