import React from 'react';
import {
  Activity,
  Search,
  X,
  Loader2,
  Trash2,
  Plus,
  Upload,
  ChevronRight,
} from 'lucide-react';
import { MedicationSelect } from '../MedicationSelect';
import type { OciEpisode } from '../../../services/oci';

interface Step2ClinicalCareProps {
  isAdmin: boolean;
  doctors: any[];
  selectedDoctorId: string;
  setSelectedDoctorId: (id: string) => void;
  currentDoctor: any;
  userName?: string;
  isOci: boolean;
  setIsOci: (val: boolean) => void;
  activeOciEpisodes: OciEpisode[];
  selectedOciEpisodeId: string;
  setSelectedOciEpisodeId: (id: string) => void;
  onOpenNewOci: () => void;
  observation: string;
  setObservation: (val: string) => void;
  selectedCids: string[];
  cidSearchTerm: string;
  setCidSearchTerm: (term: string) => void;
  modalCidSearchTerm: string;
  setModalCidSearchTerm: (term: string) => void;
  isCidDropdownOpen: boolean;
  setIsCidDropdownOpen: (open: boolean) => void;
  isSearchingCid: boolean;
  isFetchingCid: boolean;
  cidResults: any;
  onAddCid: (cidString: string) => void;
  onRemoveCid: (index: number) => void;
  medications: Array<{ name: string; dosage: string }>;
  onAddMed: () => void;
  onUpdateMed: (index: number, field: string, val: string) => void;
  onRemoveMed: (index: number) => void;
  medicationsJustification: string;
  setMedicationsJustification: (val: string) => void;
  requestedExams: string[];
  setRequestedExams: React.Dispatch<React.SetStateAction<string[]>>;
  procSearchTerm: string;
  setProcSearchTerm: (term: string) => void;
  modalProcSearchTerm: string;
  setModalProcSearchTerm: (term: string) => void;
  isProcDropdownOpen: boolean;
  setIsProcDropdownOpen: (open: boolean) => void;
  isSearchingProc: boolean;
  isFetchingProc: boolean;
  procResults: any;
  onAddExam: (examName: string) => void;
  onRemoveExam: (index: number) => void;
  examsJustification: string;
  setExamsJustification: (val: string) => void;
  hasReturn: boolean;
  setHasReturn: (val: boolean) => void;
  returnValue: string;
  setReturnValue: (val: string) => void;
  returnUnit: string;
  setReturnUnit: (val: string) => void;
  returnPriority: 'ELETIVO' | 'PRIORITARIO' | 'URGENCIA';
  setReturnPriority: (val: 'ELETIVO' | 'PRIORITARIO' | 'URGENCIA') => void;
  files: File[];
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (index: number) => void;
  onBack: () => void;
  onNext: () => void;
}

export const Step2ClinicalCare: React.FC<Step2ClinicalCareProps> = ({
  isAdmin,
  doctors,
  selectedDoctorId,
  setSelectedDoctorId,
  currentDoctor,
  userName,
  isOci,
  setIsOci,
  activeOciEpisodes,
  selectedOciEpisodeId,
  setSelectedOciEpisodeId,
  onOpenNewOci,
  observation,
  setObservation,
  selectedCids,
  cidSearchTerm,
  setCidSearchTerm,
  modalCidSearchTerm,
  setModalCidSearchTerm,
  isCidDropdownOpen,
  setIsCidDropdownOpen,
  isSearchingCid,
  isFetchingCid,
  cidResults,
  onAddCid,
  onRemoveCid,
  medications,
  onAddMed,
  onUpdateMed,
  onRemoveMed,
  medicationsJustification,
  setMedicationsJustification,
  requestedExams,
  setRequestedExams,
  procSearchTerm,
  setProcSearchTerm,
  modalProcSearchTerm,
  setModalProcSearchTerm,
  isProcDropdownOpen,
  setIsProcDropdownOpen,
  isSearchingProc,
  isFetchingProc,
  procResults,
  onAddExam,
  onRemoveExam,
  examsJustification,
  setExamsJustification,
  hasReturn,
  setHasReturn,
  returnValue,
  setReturnValue,
  returnUnit,
  setReturnUnit,
  returnPriority,
  setReturnPriority,
  files,
  onFileChange,
  onRemoveFile,
  onBack,
  onNext,
}) => (
  <div className="space-y-6">
    <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 p-6 space-y-8">
      {/* PROFESSIONAL INFO */}
      <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-md border border-slate-200 dark:border-slate-700">
        <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-blue-500" />
          Profissional Responsável
        </h3>
        {isAdmin ? (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Selecione o Médico</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="block w-full border border-slate-300 dark:border-slate-700 rounded-md py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="">Selecione...</option>
              {doctors.map(d => (
                <option key={d.userId} value={d.userId || d.id}>
                  {d.name} (CRM: {d.crm}/{d.crmState} {d.cns ? `- CNS: ${d.cns}` : ''})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="text-sm text-slate-700 dark:text-slate-300 grid grid-cols-1 md:grid-cols-3 gap-4">
            <p><strong>Nome:</strong> {currentDoctor?.name || userName}</p>
            <p><strong>CRM:</strong> {currentDoctor?.crm ? `${currentDoctor.crm}/${currentDoctor.crmState}` : 'Não informado'}</p>
            <p><strong>CNS:</strong> {currentDoctor?.cns || 'Não informado'}</p>
          </div>
        )}
      </div>

      <div className="p-4 bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800 rounded-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="oci"
              checked={isOci}
              onChange={e => {
                setIsOci(e.target.checked);
                if (!e.target.checked) setSelectedOciEpisodeId('');
              }}
              className="w-5 h-5 rounded-md text-orange-600 border-orange-300 focus:ring-orange-500"
            />
            <label htmlFor="oci" className="text-sm font-bold text-orange-800 dark:text-orange-300 cursor-pointer">
              Este atendimento se refere a uma Oferta de Cuidados Integrados (OCI)?
            </label>
          </div>
          <button
            type="button"
            onClick={onOpenNewOci}
            className="px-3 py-1 rounded-lg text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white transition"
          >
            + Abrir Nova Solicitação OCI
          </button>
        </div>

        {activeOciEpisodes.length > 0 && (
          <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-orange-200 dark:border-orange-800/60 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Episódio OCI Ativo do Paciente (trava anti-glosa BPA-I ativa ao vincular):
              </span>
              {selectedOciEpisodeId && (
                <button
                  type="button"
                  onClick={() => window.open(`/oci/${selectedOciEpisodeId}`, '_blank', 'noopener,noreferrer')}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  Gerenciar Checklist / Emitir APAC &amp; Contrarreferência ↗
                </button>
              )}
            </div>
            <select
              value={selectedOciEpisodeId}
              onChange={(e) => {
                setSelectedOciEpisodeId(e.target.value);
                setIsOci(Boolean(e.target.value));
              }}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="">Não vincular a um episódio OCI</option>
              {activeOciEpisodes.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.protocolNumber} • {ep.definition?.formattedCode} — {ep.definition?.name} ({ep.executionScope === 'MUNICIPAL' ? 'MUNICIPAL' : 'REGIONAL'} • {ep.sla.daysRemaining}d SLA)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div>
        <label className="block text-base font-bold text-slate-800 dark:text-white mb-2">
          História Clínica / Prescrição <span className="text-red-500">*</span>
        </label>
        <textarea
          value={observation}
          onChange={e => setObservation(e.target.value)}
          rows={8}
          className="w-full p-4 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
          placeholder="Descreva a anamnese atual, exame físico e conduta adotada..."
        />
      </div>

      <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-md border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-800 dark:text-white">
            Classificação Internacional de Doenças (CIDs) <span className="text-red-500">*</span>
          </h3>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {selectedCids.length}/3 selecionados
          </span>
        </div>
        <div className="relative mb-4">
          <input
            type="text"
            value={cidSearchTerm}
            onChange={e => setCidSearchTerm(e.target.value)}
            className="w-full pl-4 pr-12 py-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed"
            placeholder={selectedCids.length >= 3 ? 'Limite máximo de 3 CIDs atingido' : 'Digite o código exato ou busque na lupa...'}
            disabled={selectedCids.length >= 3}
          />
          <button
            type="button"
            onClick={() => {
              setModalCidSearchTerm(cidSearchTerm);
              setIsCidDropdownOpen(true);
            }}
            className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 hover:text-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={selectedCids.length >= 3}
          >
            <Search className="w-5 h-5" />
          </button>
          {isCidDropdownOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
              <div className="bg-white dark:bg-slate-800 w-full max-w-2xl rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Search className="w-5 h-5 text-blue-500" /> Pesquisar CIDs
                  </h3>
                  <button type="button" onClick={() => setIsCidDropdownOpen(false)} className="p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-4 border-b border-slate-200 dark:border-slate-700">
                  <input
                    type="text"
                    value={modalCidSearchTerm}
                    onChange={e => setModalCidSearchTerm(e.target.value)}
                    className="w-full px-4 py-3 text-base rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    placeholder="Pesquise por código ou descrição..."
                    autoFocus
                  />
                </div>

                <div className="flex-1 overflow-y-auto p-2 relative">
                  {isSearchingCid ? (
                    <div className="p-8 text-center text-slate-500 dark:text-slate-400">Buscando...</div>
                  ) : (
                    <>
                      {isFetchingCid && (
                        <div className="absolute top-2 right-4 text-xs font-semibold text-blue-500 flex items-center gap-1 animate-pulse z-10 bg-blue-50 dark:bg-blue-900/50 px-2 py-1 rounded-full">
                          <Loader2 className="w-3 h-3 animate-spin" /> Atualizando...
                        </div>
                      )}
                      {cidResults?.length > 0 ? (
                        <div className="space-y-1 mt-1">
                          {cidResults.map((item: any) => {
                            const isAlreadySelected = selectedCids.some(c => c.split(' - ')[0]?.trim().toLowerCase() === item.code.trim().toLowerCase());
                            return (
                              <button
                                key={item.code}
                                type="button"
                                disabled={isAlreadySelected}
                                onClick={() => {
                                  onAddCid(`${item.code} - ${item.description}`);
                                  setCidSearchTerm('');
                                  setIsCidDropdownOpen(false);
                                }}
                                className={`w-full text-left p-3 rounded-md transition-colors border ${
                                  isAlreadySelected
                                    ? 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-60'
                                    : 'hover:bg-blue-50 dark:hover:bg-blue-900/20 text-slate-700 dark:text-slate-300 border-transparent hover:border-blue-200 dark:hover:border-blue-800'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-blue-700 dark:text-blue-400">{item.code}</span>
                                  {isAlreadySelected && (
                                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                      Já selecionado
                                    </span>
                                  )}
                                </div>
                                <div className="text-sm mt-1">{item.description}</div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-8 text-center text-slate-500 dark:text-slate-400">Nenhum resultado encontrado.</div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        {selectedCids.length > 0 && (
          <div className="space-y-2">
            {selectedCids.map((cidItem, index) => {
              const badgeLabel = index === 0 ? 'CID Primário' : index === 1 ? 'CID Secundário' : 'CID Causas Associadas';
              const badgeColor = index === 0
                ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800'
                : index === 1
                ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800'
                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800';

              return (
                <div key={index} className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm">
                  <div className="flex flex-col">
                    <span className={`text-xs font-bold w-fit px-2 py-0.5 rounded border mb-1.5 ${badgeColor}`}>
                      {badgeLabel} {index === 0 ? '(Obrigatório)' : '(Opcional)'}
                    </span>
                    <span className="text-sm text-slate-700 dark:text-slate-200 font-medium">{cidItem}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveCid(index)}
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md transition-colors"
                    title={`Remover ${badgeLabel}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-md border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-800 dark:text-white">Medicações (Opcional)</h3>
          <button type="button" onClick={onAddMed} className="text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-md text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1 shadow-sm">
            <Plus className="w-4 h-4" /> Adicionar
          </button>
        </div>

        <div className="space-y-3">
          {medications.map((med, idx) => (
            <MedicationSelect
              key={idx}
              value={med}
              onChange={(field, val) => onUpdateMed(idx, field, val)}
              onRemove={() => onRemoveMed(idx)}
            />
          ))}
        </div>

        {medications.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Justificativa da Prescrição <span className="text-red-500">*</span></label>
            <textarea
              value={medicationsJustification}
              onChange={e => setMedicationsJustification(e.target.value)}
              rows={3}
              className="w-full p-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              placeholder="Justifique o uso..."
            />
          </div>
        )}
      </div>

      <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-md border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-800 dark:text-white">Exames e Procedimentos (Opcional)</h3>
          {requestedExams.length > 0 && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
              {requestedExams.length} selecionado{requestedExams.length > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <div className="relative mb-4">
          <input
            type="text"
            value={procSearchTerm}
            onChange={e => setProcSearchTerm(e.target.value)}
            className="w-full pl-4 pr-12 py-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
            placeholder="Digite o código exato ou busque na lupa..."
          />
          <button
            type="button"
            onClick={() => {
              setModalProcSearchTerm(procSearchTerm);
              setIsProcDropdownOpen(true);
            }}
            className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 hover:text-blue-500"
          >
            <Search className="w-5 h-5" />
          </button>
          {isProcDropdownOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
              <div className="bg-white dark:bg-slate-800 w-full max-w-2xl rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Search className="w-5 h-5 text-blue-500" /> Pesquisar Exames/Procedimentos
                  </h3>
                  <button type="button" onClick={() => setIsProcDropdownOpen(false)} className="p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-4 border-b border-slate-200 dark:border-slate-700">
                  <input
                    type="text"
                    value={modalProcSearchTerm}
                    onChange={e => setModalProcSearchTerm(e.target.value)}
                    className="w-full px-4 py-3 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    placeholder="Pesquise por código ou descrição..."
                    autoFocus
                  />
                </div>

                <div className="flex-1 overflow-y-auto p-2 relative">
                  {isSearchingProc ? (
                    <div className="p-8 text-center text-slate-500">Buscando...</div>
                  ) : (
                    <>
                      {isFetchingProc && (
                        <div className="absolute top-2 right-4 text-xs font-semibold text-blue-500 flex items-center gap-1 animate-pulse z-10 bg-blue-50 px-2 py-1 rounded-full">
                          <Loader2 className="w-3 h-3 animate-spin" /> Atualizando...
                        </div>
                      )}
                      {procResults?.length > 0 ? (
                        <div className="space-y-1 mt-1">
                          {procResults.map((item: any) => {
                            const formatted = `${item.code} - ${item.name}`;
                            const isAlreadySelected = requestedExams.some(e => e.split(' - ')[0]?.trim().toLowerCase() === item.code.trim().toLowerCase());
                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={isAlreadySelected}
                                onClick={() => {
                                  onAddExam(formatted);
                                  setProcSearchTerm('');
                                  setIsProcDropdownOpen(false);
                                }}
                                className={`w-full text-left p-3 rounded-md transition-colors border ${
                                  isAlreadySelected
                                    ? 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-60'
                                    : 'hover:bg-blue-50 dark:hover:bg-blue-900/20 text-slate-700 dark:text-slate-300 border-transparent hover:border-blue-200 dark:hover:border-blue-800'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-blue-700 dark:text-blue-400">{item.code}</span>
                                  {isAlreadySelected && (
                                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                      Já selecionado
                                    </span>
                                  )}
                                </div>
                                <div className="text-sm mt-1">{item.name}</div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-8 text-center text-slate-500">Nenhum resultado encontrado.</div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        {requestedExams.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
              <span className="font-medium">Lista de procedimentos adicionados:</span>
              {requestedExams.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRequestedExams([])}
                  className="text-red-600 hover:text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Limpar todos
                </button>
              )}
            </div>
            <div className="max-h-56 overflow-y-auto pr-1 space-y-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 p-2 bg-slate-100/60 dark:bg-slate-950/40">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {requestedExams.map((exam, index) => {
                  const [code, ...rest] = exam.split(' - ');
                  const name = rest.join(' - ');
                  return (
                    <div
                      key={index}
                      className="flex items-center justify-between gap-2 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md shadow-xs text-xs"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-1.5 py-0.5 rounded shrink-0">
                          {code}
                        </span>
                        <span
                          className="text-slate-700 dark:text-slate-200 font-medium truncate"
                          title={name || exam}
                        >
                          {name || exam}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveExam(index)}
                        className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded shrink-0 transition-colors cursor-pointer"
                        title="Remover procedimento"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {requestedExams.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Justificativa <span className="text-red-500">*</span></label>
            <textarea
              value={examsJustification}
              onChange={e => setExamsJustification(e.target.value)}
              rows={3}
              className="w-full p-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              placeholder="Justifique a solicitação..."
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-md border border-slate-200 dark:border-slate-700">
          <label className="block font-bold text-slate-800 dark:text-white mb-4">Agendar Retorno <span className="text-red-500">*</span></label>
          <div className="flex items-center gap-6 mb-4">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
              <input type="radio" name="hasReturn" checked={!hasReturn} onChange={() => { setHasReturn(false); setReturnValue(''); }} className="w-4 h-4 text-blue-600" />
              Não
            </label>
            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
              <input type="radio" name="hasReturn" checked={hasReturn} onChange={() => setHasReturn(true)} className="w-4 h-4 text-blue-600" />
              Sim
            </label>
          </div>
          {hasReturn && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input type="number" value={returnValue} onChange={e => setReturnValue(e.target.value)} className="w-1/2 px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" placeholder="Ex: 15" />
                <select value={returnUnit} onChange={e => setReturnUnit(e.target.value)} className="w-1/2 px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white">
                  <option value="DIAS">Dias</option>
                  <option value="MESES">Meses</option>
                  <option value="ANOS">Anos</option>
                </select>
              </div>
              <div>
                <label htmlFor="returnPriority" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Classificação de Prioridade do Retorno <span className="text-red-500">*</span>
                </label>
                <select
                  id="returnPriority"
                  value={returnPriority}
                  onChange={(e) => setReturnPriority(e.target.value as 'ELETIVO' | 'PRIORITARIO' | 'URGENCIA')}
                  className="w-full px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-medium"
                >
                  <option value="ELETIVO">Eletivo (Rotina)</option>
                  <option value="PRIORITARIO">Prioritário</option>
                  <option value="URGENCIA">Urgência</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-md border border-slate-200 dark:border-slate-700">
          <label className="block font-bold text-slate-800 dark:text-white mb-2">Anexos (Opcional)</label>
          <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer transition-colors">
            <Upload className="w-8 h-8 text-blue-500 mb-2" />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300 text-center">Clique para enviar exames, receitas ou imagens</span>
            <input type="file" multiple accept=".pdf,image/png,image/jpeg,image/jpg" className="hidden" onChange={onFileChange} />
          </label>
          {files.length > 0 && (
            <div className="mt-3 space-y-2">
              {files.map((f, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate mr-2">{f.name}</span>
                  <button type="button" onClick={() => onRemoveFile(i)} className="text-red-500 hover:bg-red-50 p-1 rounded-md"><X className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>

    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        className="px-6 py-2.5 rounded-md font-medium text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
      >
        Voltar
      </button>
      <button
        type="button"
        onClick={onNext}
        className="px-6 py-2.5 rounded-md font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors flex items-center gap-2"
      >
        Avançar para Revisão <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  </div>
);
