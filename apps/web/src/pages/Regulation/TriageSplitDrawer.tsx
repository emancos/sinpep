import React from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Stethoscope,
  Calendar,
  Printer,
  MessageCircle,
  ExternalLink,
  ChevronRight,
  User,
  Building2,
  FileText,
  Key,
} from 'lucide-react';
import type { RegulationRequest } from '../../services/regulation';
import { formatCPF, formatCNS, formatDateBR } from '../../utils/brazilianFormatters';
import { RegulationSlaBadge } from '../../components/RegulationSlaBadge';
import { buildWhatsAppAppointmentUrl } from '../../utils/whatsappNotification';
import { toast } from 'sonner';

interface TriageSplitDrawerProps {
  request: RegulationRequest | null;
  onClose: () => void;
  onEvaluate: (req: RegulationRequest) => void;
  onBookSlot: (req: RegulationRequest) => void;
  onPrint: (req: RegulationRequest) => void;
  onNextPending?: () => void;
  hasNextPending?: boolean;
}

export const TriageSplitDrawer: React.FC<TriageSplitDrawerProps> = ({
  request,
  onClose,
  onEvaluate,
  onBookSlot,
  onPrint,
  onNextPending,
  hasNextPending = false,
}) => {
  if (!request) return null;

  const handleWhatsApp = () => {
    const { url, hasPhone } = buildWhatsAppAppointmentUrl(request);
    if (!hasPhone) {
      toast.info('Paciente sem telefone cadastrado. Selecione o contato ou ACS no WhatsApp.');
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const procedureLabel =
    request.procedureGroup?.name ||
    request.procedure?.name ||
    request.specialty?.name ||
    'Procedimento / Consulta';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Triagem Rápida Split-View"
    >
      <aside
        className="w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-extrabold text-blue-600 dark:text-blue-400">
                {request.protocolNumber}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {request.priority}
              </span>
              <RegulationSlaBadge
                createdAt={request.createdAt}
                priority={request.priority}
                status={request.status}
              />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate mt-1">
              Triagem Rápida — {request.patient?.name || 'Paciente'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            title="Fechar painel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Identificação do Paciente */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <User className="w-3.5 h-3.5 text-blue-500" />
              <span>Paciente & Origem</span>
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {request.patient?.name}
            </div>
            <div className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
              {request.patient?.cpf ? `CPF: ${formatCPF(request.patient.cpf)}` : 'CPF: N/I'}
              {request.patient?.cns ? ` • CNS: ${formatCNS(request.patient.cns)}` : ''}
            </div>
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 pt-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                UBS Origem: <strong>{request.requestingHealthCenter?.name || 'Não informada'}</strong>
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Solicitado em {formatDateBR(request.createdAt)} • Status: <strong>{request.status}</strong>
            </div>
          </div>

          {/* Procedimento / Especialidade */}
          <div className="p-3.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/50 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                Procedimento Solicitado
              </span>
              <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 text-[10px] font-bold">
                {request.type}
              </span>
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {procedureLabel}
            </div>
            {request.groupProcedures && request.groupProcedures.length > 0 && (
              <ul className="list-disc pl-4 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 pt-1">
                {request.groupProcedures.map((gp, i) => (
                  <li key={i}>{gp.name}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Resumo Clínico & CID-10 */}
          <div className="p-3.5 rounded-lg bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <FileText className="w-3.5 h-3.5 text-indigo-500" />
              <span>Quadro Clínico & Justificativa</span>
            </div>
            {request.cid10 && (
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-[11px]">
                CID-10: {request.cid10}
              </div>
            )}
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {request.clinicalJustification || request.clinicalHistory || 'Nenhum resumo clínico informado na solicitação.'}
            </p>
          </div>

          {/* Dados de Agendamento (quando já agendada) */}
          {request.confirmationToken && (
            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                <Key className="w-3.5 h-3.5" />
                <span>Agendamento Confirmado</span>
              </div>
              <div className="font-mono font-black text-sm text-emerald-800 dark:text-emerald-200">
                Chave: {request.confirmationToken}
              </div>
              {request.scheduledDate && (
                <div className="text-emerald-700 dark:text-emerald-300">
                  Data: <strong>{formatDateBR(request.scheduledDate)}</strong>
                  {request.scheduledTime ? ` às ${request.scheduledTime}` : ''}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Drawer Sticky Action Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {request.status === 'PENDENTE_REGULACAO' && (
              <button
                type="button"
                onClick={() => onEvaluate(request)}
                className="flex-1 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Stethoscope className="w-4 h-4" />
                <span>Avaliar / Decidir</span>
              </button>
            )}

            {request.status === 'PENDENTE_AGENDAMENTO' && (
              <button
                type="button"
                onClick={() => onBookSlot(request)}
                className="flex-1 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>Agendar Vaga</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleWhatsApp}
              className="px-3 py-2 bg-[#25D366] hover:bg-[#1fb858] text-white rounded-md text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Enviar resumo/comprovante via WhatsApp"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => onPrint(request)}
              className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Imprimir Ficha"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Link
              to={`/regulation/requests/${request.id}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <span>Abrir página completa e anexos</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            {hasNextPending && onNextPending && (
              <button
                type="button"
                onClick={onNextPending}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
              >
                <span>Próxima pendente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
