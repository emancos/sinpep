import React from 'react';
import {
  User,
  Check,
  Search,
  Loader,
  Eye,
  RefreshCw,
  Heart,
  Plus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatCPF, formatCNS, formatDateBR } from '../../../utils/brazilianFormatters';
import { type AnamnesisState, calculateImc } from './regulationRequestUtils';

interface Step1PatientAnamnesisProps {
  selectedPatient: any;
  setSelectedPatient: (patient: any) => void;
  patientSearchTerm: string;
  setPatientSearchTerm: (term: string) => void;
  isSearchingPatient: boolean;
  searchExecuted: boolean;
  setSearchExecuted: (executed: boolean) => void;
  patientSearchResults: any[];
  setPatientSearchResults: (results: any[]) => void;
  onSearchPatient: (e?: React.FormEvent) => void;
  onShowPatientDetails: () => void;
  anamnesis: AnamnesisState;
  setAnamnesis: React.Dispatch<React.SetStateAction<AnamnesisState>>;
  newMedicationInput: string;
  setNewMedicationInput: (val: string) => void;
  onAddMedication: () => void;
  onRemoveMedication: (index: number) => void;
}

export const Step1PatientAnamnesis: React.FC<Step1PatientAnamnesisProps> = ({
  selectedPatient,
  setSelectedPatient,
  patientSearchTerm,
  setPatientSearchTerm,
  isSearchingPatient,
  searchExecuted,
  setSearchExecuted,
  patientSearchResults,
  setPatientSearchResults,
  onSearchPatient,
  onShowPatientDetails,
  anamnesis,
  setAnamnesis,
  newMedicationInput,
  setNewMedicationInput,
  onAddMedication,
  onRemoveMedication,
}) => (
  <div className="space-y-4 lg:space-y-6 animate-in fade-in duration-200">
    {/* Card 1: Pesquisa & Identificação do Paciente */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
      <div className="px-4 py-3 bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/40 rounded-t-lg flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-blue-600 text-white rounded-md">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-blue-950 dark:text-blue-100 uppercase tracking-wide">
              1. Identificação do Paciente
            </h2>
            <p className="text-[11px] text-blue-800/80 dark:text-blue-300">
              Pesquise o munícipe pelo CPF, Cartão SUS ou Nome
            </p>
          </div>
        </div>
        {selectedPatient && (
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 font-bold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Paciente Selecionado
          </span>
        )}
      </div>

      <div className="p-4 lg:p-6 space-y-4">
        {/* Barra de Pesquisa */}
        {!selectedPatient ? (
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Buscar paciente cadastrado na base municipal:
            </label>
            <form onSubmit={onSearchPatient} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={patientSearchTerm}
                  onChange={(e) => setPatientSearchTerm(e.target.value)}
                  placeholder="Digite o Nome, CPF ou Cartão SUS (CNS) e clique em Buscar..."
                  className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-xs lg:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
                />
              </div>
              <button
                type="submit"
                disabled={isSearchingPatient}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded-md text-xs lg:text-sm shadow-sm transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isSearchingPatient ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    <span>Buscando...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Buscar</span>
                  </>
                )}
              </button>
            </form>

            {/* Resultados múltiplos da busca manual */}
            {searchExecuted && !selectedPatient && (
              <div className="mt-3 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden bg-slate-50/50 dark:bg-slate-950/40">
                {patientSearchResults.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500">
                    Nenhum paciente encontrado para &quot;{patientSearchTerm}&quot;. Verifique os dígitos ou o nome.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                    <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex justify-between">
                      <span>Pacientes encontrados ({patientSearchResults.length}): selecione um para continuar</span>
                    </div>
                    {patientSearchResults.map((p) => (
                      <div
                        key={p.id}
                        className="p-3 hover:bg-blue-50/70 dark:hover:bg-slate-800/80 transition flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-100 text-xs sm:text-sm">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 mt-0.5">
                            <span>CPF: <strong>{formatCPF(p.cpf)}</strong></span>
                            {p.cns && <span>CNS: <strong>{formatCNS(p.cns)}</strong></span>}
                            {p.birthDate && <span>Nasc: {formatDateBR(p.birthDate)}</span>}
                            {p.healthCenter?.name && <span>UBS: {p.healthCenter.name}</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPatient(p);
                            toast.success(`Paciente "${p.name}" selecionado.`);
                          }}
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md transition shadow-sm cursor-pointer"
                        >
                          Selecionar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Card do Paciente Selecionado com Botão de Detalhes e Trocar */
          <div className="bg-gradient-to-r from-blue-50/70 via-blue-50/40 to-slate-50 dark:from-blue-950/40 dark:via-slate-900 dark:to-slate-900 border border-blue-200 dark:border-blue-800/80 rounded-lg p-4 lg:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-base shrink-0 shadow-md">
                  {selectedPatient.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white text-base lg:text-lg">
                      {selectedPatient.name}
                    </h3>
                    <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300 text-[10px] font-bold rounded">
                      {selectedPatient.gender === 'F' ? 'Feminino' : selectedPatient.gender === 'M' ? 'Masculino' : 'Outro'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-1">
                    <span>
                      CPF: <strong className="text-slate-800 dark:text-slate-200">{formatCPF(selectedPatient.cpf)}</strong>
                    </span>
                    <span>
                      CNS: <strong className="text-slate-800 dark:text-slate-200">{formatCNS(selectedPatient.cns)}</strong>
                    </span>
                    {selectedPatient.birthDate && (
                      <span>
                        Nascimento: {formatDateBR(selectedPatient.birthDate)}
                      </span>
                    )}
                    {selectedPatient.healthCenter?.name && (
                      <span className="text-blue-700 dark:text-blue-300 font-medium">
                        UBS: {selectedPatient.healthCenter.name}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={onShowPatientDetails}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700 text-blue-700 dark:text-blue-300 rounded-md text-xs font-semibold shadow-sm transition cursor-pointer"
                  title="Ver ficha cadastral completa do paciente"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver Detalhes do Paciente</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPatient(null);
                    setPatientSearchTerm('');
                    setSearchExecuted(false);
                    setPatientSearchResults([]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                  <span>Trocar Paciente</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

    {/* Card 2: Anamnese e Condições Clínicas (Logo abaixo) */}
    {selectedPatient && (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
        <div className="px-4 py-3 bg-teal-50/70 dark:bg-teal-950/30 border-b border-teal-100 dark:border-teal-900/40 rounded-t-lg flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-teal-600 text-white rounded-md">
              <Heart className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-teal-950 dark:text-teal-100 uppercase tracking-wide">
                Anamnese &amp; Condições Clínicas do Paciente
              </h2>
              <p className="text-[11px] text-teal-800/80 dark:text-teal-300">
                Confirme ou atualize os dados clínicos que orientam o médico regulador
              </p>
            </div>
          </div>
          <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-100 dark:bg-teal-900/40 px-2 py-0.5 rounded">
            Sincronizado com Prontuário
          </span>
        </div>

        <div className="p-4 lg:p-6 space-y-5">
          {/* Comorbidades Rápidas (Checkboxes Grandes) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Condições Crônicas e Fatores de Risco:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer transition ${
                anamnesis.isHypertensive
                  ? 'border-red-400 bg-red-50/60 dark:bg-red-950/30 dark:border-red-800 text-red-900 dark:text-red-200 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300'
              }`}>
                <input
                  type="checkbox"
                  checked={anamnesis.isHypertensive}
                  onChange={(e) => setAnamnesis({ ...anamnesis, isHypertensive: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded border-slate-300"
                />
                <span className="text-xs lg:text-sm">Hipertenso (HAS)</span>
              </label>

              <label className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer transition ${
                anamnesis.isDiabetic
                  ? 'border-red-400 bg-red-50/60 dark:bg-red-950/30 dark:border-red-800 text-red-900 dark:text-red-200 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300'
              }`}>
                <input
                  type="checkbox"
                  checked={anamnesis.isDiabetic}
                  onChange={(e) => setAnamnesis({ ...anamnesis, isDiabetic: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded border-slate-300"
                />
                <span className="text-xs lg:text-sm">Diabético (DM)</span>
              </label>

              <label className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer transition ${
                anamnesis.isSmoker
                  ? 'border-orange-400 bg-orange-50/60 dark:bg-orange-950/30 dark:border-orange-800 text-orange-900 dark:text-orange-200 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300'
              }`}>
                <input
                  type="checkbox"
                  checked={anamnesis.isSmoker}
                  onChange={(e) => setAnamnesis({ ...anamnesis, isSmoker: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded border-slate-300"
                />
                <span className="text-xs lg:text-sm">Tabagista / Fumante</span>
              </label>
            </div>
          </div>

          {/* Paciente Oncológico & PcD */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`p-3.5 rounded-md border transition ${
              anamnesis.isOncological
                ? 'border-purple-300 bg-purple-50/50 dark:bg-purple-950/30 dark:border-purple-800'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/30'
            }`}>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={anamnesis.isOncological}
                  onChange={(e) => setAnamnesis({ ...anamnesis, isOncological: e.target.checked })}
                  className="w-4 h-4 text-purple-600 rounded"
                />
                <span className="text-xs lg:text-sm font-bold text-slate-800 dark:text-slate-200">
                  Paciente Oncológico (Tratamento de Neoplasia)
                </span>
              </label>
              {anamnesis.isOncological && (
                <div className="mt-2.5">
                  <label className="block text-[11px] font-semibold text-purple-900 dark:text-purple-300 mb-1">
                    Estágio / Classificação da Neoplasia:
                  </label>
                  <select
                    value={anamnesis.oncologicalStage}
                    onChange={(e) => setAnamnesis({ ...anamnesis, oncologicalStage: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 rounded text-xs text-slate-800 dark:text-slate-100"
                  >
                    <option value="">Selecione o estágio...</option>
                    <option value="Estágio I">Estágio I</option>
                    <option value="Estágio II">Estágio II</option>
                    <option value="Estágio III">Estágio III</option>
                    <option value="Estágio IV (Metastático)">Estágio IV (Metastático)</option>
                    <option value="Em Remissão / Controle">Em Remissão / Controle</option>
                    <option value="Cuidados Paliativos">Cuidados Paliativos</option>
                  </select>
                </div>
              )}
            </div>

            <div className={`p-3.5 rounded-md border transition ${
              anamnesis.isPcd
                ? 'border-blue-300 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-800'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/30'
            }`}>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={anamnesis.isPcd}
                  onChange={(e) => setAnamnesis({ ...anamnesis, isPcd: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="text-xs lg:text-sm font-bold text-slate-800 dark:text-slate-200">
                  Pessoa com Deficiência (PcD)
                </span>
              </label>
              {anamnesis.isPcd && (
                <div className="mt-2.5">
                  <label className="block text-[11px] font-semibold text-blue-900 dark:text-blue-300 mb-1">
                    Tipo de Deficiência / Necessidade Especial:
                  </label>
                  <input
                    type="text"
                    value={anamnesis.pcdDescription}
                    onChange={(e) => setAnamnesis({ ...anamnesis, pcdDescription: e.target.value })}
                    placeholder="Ex: Deficiência física motora, cadeirante, visual..."
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 rounded text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Sinais Vitais & Medidas Antropométricas */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Sinais Vitais e Medidas Aferidas na UBS:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Pressão Arterial (PA)</span>
                <input
                  type="text"
                  value={anamnesis.bloodPressure}
                  onChange={(e) => setAnamnesis({ ...anamnesis, bloodPressure: e.target.value })}
                  placeholder="Ex: 120/80 mmHg"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Glicemia Capilar</span>
                <input
                  type="text"
                  value={anamnesis.glycemia}
                  onChange={(e) => setAnamnesis({ ...anamnesis, glycemia: e.target.value })}
                  placeholder="Ex: 95 mg/dL"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Peso (kg)</span>
                <input
                  type="text"
                  value={anamnesis.weight}
                  onChange={(e) => setAnamnesis({ ...anamnesis, weight: e.target.value })}
                  placeholder="Ex: 72.5"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Altura (m)</span>
                <input
                  type="text"
                  value={anamnesis.height}
                  onChange={(e) => setAnamnesis({ ...anamnesis, height: e.target.value })}
                  placeholder="Ex: 1.70"
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
                />
              </div>
            </div>

            {/* Badge de IMC Calculado */}
            {calculateImc(anamnesis.weight, anamnesis.height) && (
              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-xs text-slate-500">IMC Calculado:</span>
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${calculateImc(anamnesis.weight, anamnesis.height)!.color}`}>
                  {calculateImc(anamnesis.weight, anamnesis.height)!.imc} kg/m² ({calculateImc(anamnesis.weight, anamnesis.height)!.label})
                </span>
              </div>
            )}
          </div>

          {/* Alergias & Outras Doenças */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Alergias Medicamentosas / Gerais:
              </label>
              <input
                type="text"
                value={anamnesis.allergies}
                onChange={(e) => setAnamnesis({ ...anamnesis, allergies: e.target.value })}
                placeholder="Ex: Dipirona, Penicilina, Iodo, Frutos do mar..."
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Outras Comorbidades Relevantes:
              </label>
              <input
                type="text"
                value={anamnesis.otherDiseases}
                onChange={(e) => setAnamnesis({ ...anamnesis, otherDiseases: e.target.value })}
                placeholder="Ex: Asma, Insuficiência Renal, Hipotireoidismo..."
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
              />
            </div>
          </div>

          {/* Medicamentos de Uso Contínuo */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Medicamentos de Uso Contínuo:
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={newMedicationInput}
                onChange={(e) => setNewMedicationInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onAddMedication();
                  }
                }}
                placeholder="Adicione um medicamento (ex: Losartana 50mg 1x/dia) e pressione Adicionar..."
                className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs"
              />
              <button
                type="button"
                onClick={onAddMedication}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </div>

            {anamnesis.continuousMedications.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {anamnesis.continuousMedications.map((med, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-800 dark:text-slate-200"
                  >
                    <span>{med}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveMedication(idx)}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-[11px] text-slate-400 italic">
                Nenhum medicamento contínuo informado.
              </span>
            )}
          </div>
        </div>
      </div>
    )}
  </div>
);
