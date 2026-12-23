import React from 'react';
import { CheckCircle2, Copy, Check, Building2, History } from 'lucide-react';
import type { RegulationRequest } from '../../../services/regulation';
import { getReturnFieldLabel } from '../../../utils/regulationReturnFields';
import {
  getRegulationStatusMeta,
  getStatusHistoryEventLabel,
} from '../../../utils/regulationStatus';
import { formatDateBR, formatDateTimeBR } from '../../../utils/brazilianFormatters';

interface RequestAuditSidebarProps {
  request: RegulationRequest;
  copiedToken: boolean;
  onCopyToken: () => void;
}

export const RequestAuditSidebar: React.FC<RequestAuditSidebarProps> = ({
  request,
  copiedToken,
  onCopyToken,
}) => {
  return (
    <div className="space-y-6">
      {/* Card Se Estiver Agendada */}
      {(request.status === 'AGENDADA' || Boolean(request.confirmationToken)) && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>Atendimento Agendado</span>
          </div>

          <div className="space-y-2 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Data do Atendimento:</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {formatDateBR(request.scheduledDate)}
              </span>
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Horário:</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {request.scheduledTime || 'A partir do início da escala'}
              </span>
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Unidade Executante:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                {request.executingHealthCenter?.name || 'Policlínica Municipal'}
              </span>
            </div>

            {request.confirmationToken && (
              <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/80">
                <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">
                  Chave de Confirmação:
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-black bg-white dark:bg-slate-900 px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 tracking-wider">
                    {request.confirmationToken}
                  </span>
                  <button
                    type="button"
                    onClick={onCopyToken}
                    className="p-1 text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 hover:bg-emerald-100 rounded transition cursor-pointer"
                    title="Copiar Chave"
                  >
                    {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dados de Origem */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3 text-xs">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <Building2 className="w-4 h-4 text-slate-500" />
          <h3 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
            Unidade Solicitante & Origem
          </h3>
        </div>

        <div className="space-y-2">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Unidade:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 block">
              {request.requestingHealthCenter?.name || 'UBS Solicitante'}
            </span>
            {request.requestingHealthCenter?.cnes && (
              <span className="text-[10px] text-slate-400">
                CNES: {request.requestingHealthCenter.cnes}
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Profissional Solicitante:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 block">
              {request.attendingDoctor?.name || request.requestingUser?.name || 'Profissional Solicitante'}
            </span>
          </div>
        </div>
      </div>

      {/* Trilha de Auditoria & Histórico de Trocas de Status */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <History className="w-4 h-4 text-blue-600" />
          <h3 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
            Trilha de Auditoria & Histórico
          </h3>
        </div>

        {!request.statusHistory || request.statusHistory.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhum evento histórico registrado.</p>
        ) : (
          <div className="space-y-3 relative before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
            {request.statusHistory.map((hist, idx) => {
              const isProcChange = hist.justification.startsWith('ALTERAÇÃO DE PROCEDIMENTO:');
              const statusMeta = getRegulationStatusMeta(hist.newStatus);

              return (
                <div key={hist.id || idx} className="relative pl-6 text-xs">
                  <div
                    className={`absolute left-0.5 top-1.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                      isProcChange ? 'bg-indigo-600' : statusMeta.dotClass
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded font-semibold text-[11px] ${
                        isProcChange
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                          : statusMeta.badgeClass
                      }`}
                    >
                      {getStatusHistoryEventLabel(hist)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatDateTimeBR(hist.createdAt)}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5 whitespace-pre-wrap leading-relaxed">
                    {hist.justification}
                  </p>
                  {hist.editableFields && hist.editableFields.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {hist.editableFields.map((field) => (
                        <span
                          key={field}
                          className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[10px] font-semibold"
                        >
                          {getReturnFieldLabel(field)}
                        </span>
                      ))}
                    </div>
                  )}
                  {hist.actionByUser && (
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      Por: {hist.actionByUser.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
