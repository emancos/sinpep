import React from 'react';
import { User, X, Phone } from 'lucide-react';
import { formatCPF, formatCNS, formatDateBR } from '../../../utils/brazilianFormatters';

interface PatientDetailsVerificationModalProps {
  patient: any;
  onClose: () => void;
}

export const PatientDetailsVerificationModal: React.FC<PatientDetailsVerificationModalProps> = ({
  patient,
  onClose,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
    <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden my-8 max-h-[85vh] flex flex-col">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-600 text-white rounded-md">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Ficha Cadastral do Paciente
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Conferência e verificação dos dados de identificação e contato
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 space-y-4 overflow-y-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400 block">Nome Completo:</span>
            <strong className="text-slate-800 dark:text-slate-100 text-sm">{patient.name}</strong>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400 block">CPF:</span>
            <strong className="text-slate-800 dark:text-slate-100 text-sm">{formatCPF(patient.cpf)}</strong>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400 block">Cartão Nacional de Saúde (CNS):</span>
            <strong className="text-slate-800 dark:text-slate-100 text-sm">{formatCNS(patient.cns)}</strong>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400 block">Data de Nascimento:</span>
            <strong className="text-slate-800 dark:text-slate-100 text-sm">
              {formatDateBR(patient.birthDate)}
            </strong>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400 block">Sexo / Gênero:</span>
            <strong className="text-slate-800 dark:text-slate-100 text-sm">
              {patient.gender === 'F' ? 'Feminino' : patient.gender === 'M' ? 'Masculino' : 'Outro'}
            </strong>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400 block">Unidade Básica de Vínculo:</span>
            <strong className="text-slate-800 dark:text-slate-100 text-sm">
              {patient.healthCenter?.name || 'Não vinculada'}
            </strong>
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60 text-xs">
          <span className="text-slate-400 block mb-1">Endereço Residencial:</span>
          <p className="text-slate-800 dark:text-slate-200 font-medium">
            {patient.address || 'Endereço não cadastrado no prontuário.'}
          </p>
        </div>

        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700/60 text-xs">
          <span className="text-slate-400 block mb-2">Telefones de Contato:</span>
          {patient.phones && patient.phones.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {patient.phones.map((ph: any, i: number) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md font-medium text-slate-800 dark:text-slate-200"
                >
                  <Phone className="w-3.5 h-3.5 text-blue-500" />
                  <span>{ph.phoneNumber}</span>
                  {ph.isWhatsapp && (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.2 rounded">
                      WhatsApp
                    </span>
                  )}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-slate-400 italic">Nenhum telefone registrado.</span>
          )}
        </div>
      </div>

      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          Conferência Concluída
        </button>
      </div>
    </div>
  </div>
);
