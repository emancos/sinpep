import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  CalendarCheck,
  ArrowRightLeft,
  Printer,
  AlertTriangle,
  X,
} from 'lucide-react';
import type { RegulationRequest, RegulationStatusHistory } from '../../../services/regulation';
import {
  getReturnFieldLabel,
  type ReturnEditableField,
} from '../../../utils/regulationReturnFields';
import { formatDateTimeBR } from '../../../utils/brazilianFormatters';

export const getRegulationStatusBadge = (status: string) => {
  switch (status) {
    case 'PENDENTE_REGULACAO':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> PENDENTE NA REGULAÇÃO
        </span>
      );
    case 'PENDENTE_AGENDAMENTO':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> AUTORIZADA (AGUARDANDO AGENDAMENTO)
        </span>
      );
    case 'AGENDADA':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> AGENDADA
        </span>
      );
    case 'DEVOLVIDA':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300 flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> DEVOLVIDA PARA CORREÇÃO
        </span>
      );
    case 'NEGADA':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 flex items-center gap-1.5">
          <XCircle className="w-3.5 h-3.5" /> INDEFERIDA / NEGADA
        </span>
      );
    case 'AGENDAMENTO_CANCELADO':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <XCircle className="w-3.5 h-3.5" /> AGENDAMENTO CANCELADO
        </span>
      );
    case 'CANCELADA':
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 flex items-center gap-1.5">
          <XCircle className="w-3.5 h-3.5" /> CANCELADA
        </span>
      );
    default:
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
          {status}
        </span>
      );
  }
};

export const getRegulationPriorityBadge = (priority: string) => {
  switch (priority) {
    case 'URGENCIA':
    case 'URGENTE':
      return (
        <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 border border-red-200 dark:border-red-800">
          URGÊNCIA
        </span>
      );
    case 'PRIORITARIO':
      return (
        <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          PRIORITÁRIO
        </span>
      );
    default:
      return (
        <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          ELETIVO
        </span>
      );
  }
};

interface RequestHeaderSectionProps {
  request: RegulationRequest;
  isEditMode: boolean;
  canEditReturned: boolean;
  canChangeProcedure: boolean;
  canBook: boolean;
  hasAvailableSlots: boolean;
  effectiveEditableFields: ReturnEditableField[];
  latestReturnEntry?: RegulationStatusHistory;
  isEditSearchParam: boolean;
  onBack: () => void;
  onStartEditMode: () => void;
  onCancelEditMode: () => void;
  onOpenBooking: () => void;
  onOpenPrintModal: () => void;
}

export const RequestHeaderSection: React.FC<RequestHeaderSectionProps> = ({
  request,
  isEditMode,
  canEditReturned,
  canChangeProcedure,
  canBook,
  hasAvailableSlots,
  effectiveEditableFields,
  latestReturnEntry,
  isEditSearchParam,
  onBack,
  onStartEditMode,
  onCancelEditMode,
  onOpenBooking,
  onOpenPrintModal,
}) => {
  return (
    <>
      {/* Barra de Navegação Superior */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Voltar"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Solicitação #{request.protocolNumber}
              </h1>
              {getRegulationStatusBadge(request.status)}
              {getRegulationPriorityBadge(request.priority)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Protocolada em {formatDateTimeBR(request.createdAt)}
            </p>
          </div>
        </div>

        {/* Ações da Solicitação */}
        <div className="flex items-center gap-2 flex-wrap">
          {canEditReturned && !isEditMode && (
            <button
              type="button"
              onClick={onStartEditMode}
              className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Corrigir & Reenviar</span>
            </button>
          )}

          {canEditReturned && isEditMode && (
            <button
              type="button"
              onClick={onCancelEditMode}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Cancelar Correção</span>
            </button>
          )}

          {canChangeProcedure && (
            <Link
              to={`/regulation/requests/${request.id}/change-procedure`}
              className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-md text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-98"
              title="Alterar Procedimento"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Alterar Procedimento</span>
            </Link>
          )}

          {canBook && hasAvailableSlots && (
            <button
              type="button"
              onClick={onOpenBooking}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-98"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>Agendar Vaga na Escala</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPrintModal}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-98"
          >
            <Printer className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Imprimir Ficha</span>
          </button>
        </div>
      </div>

      {/* Banner de Devolutiva para Correção */}
      {request.status === 'DEVOLVIDA' && (
        <div className="bg-orange-50/80 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 rounded-xl p-4 space-y-3 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-orange-900 dark:text-orange-200">
                  Solicitação devolvida pela Central de Regulação para correção
                </h2>
                {latestReturnEntry?.justification && (
                  <p className="text-xs text-orange-800 dark:text-orange-300 leading-relaxed">
                    <strong>Parecer do regulador:</strong> {latestReturnEntry.justification}
                  </p>
                )}
              </div>
            </div>

            {canEditReturned && !isEditMode && (
              <button
                type="button"
                onClick={onStartEditMode}
                className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Corrigir & Reenviar</span>
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-orange-200/70 dark:border-orange-900/50 flex items-center flex-wrap gap-1.5 text-[11px]">
            <span className="font-bold text-orange-900 dark:text-orange-200 mr-1">
              Campos liberados para edição:
            </span>
            {effectiveEditableFields.map((field) => (
              <span
                key={field}
                className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-700 text-orange-800 dark:text-orange-200 font-semibold"
              >
                {getReturnFieldLabel(field)}
              </span>
            ))}
          </div>

          {!canEditReturned && isEditSearchParam && (
            <p className="text-xs font-semibold text-red-700 dark:text-red-300">
              Apenas usuários com permissão vinculados à unidade solicitante desta requisição podem editar e reenviar os campos.
            </p>
          )}
        </div>
      )}
    </>
  );
};
