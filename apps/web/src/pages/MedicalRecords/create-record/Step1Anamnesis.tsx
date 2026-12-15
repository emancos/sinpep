import React from 'react';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

export interface RecordAnamnesisState {
  isHypertensive: boolean;
  isDiabetic: boolean;
  isSmoker: boolean;
  otherDiseases: string;
  isOncological: boolean;
  oncologicalStage: string;
  allergies: string;
  isPcd: boolean;
  pcdDescription: string;
  continuousMedications: string[];
  bloodPressure: string;
  glycemia: string;
  weight: string;
  height: string;
}

interface Step1AnamnesisProps {
  anamnesis: RecordAnamnesisState;
  setAnamnesis: React.Dispatch<React.SetStateAction<RecordAnamnesisState>>;
  hasAnamnesis: boolean;
  isAnamnesisEditing: boolean;
  setIsAnamnesisEditing: (editing: boolean) => void;
  clinicalDataReviewed: boolean;
  setClinicalDataReviewed: (reviewed: boolean) => void;
  onNext: () => void;
}

export const Step1Anamnesis: React.FC<Step1AnamnesisProps> = ({
  anamnesis,
  setAnamnesis,
  hasAnamnesis,
  isAnamnesisEditing,
  setIsAnamnesisEditing,
  clinicalDataReviewed,
  setClinicalDataReviewed,
  onNext,
}) => (
  <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
    <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Revisão da Anamnese</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Confirme verbalmente os dados com o paciente.</p>
      </div>
      {hasAnamnesis && (
        <button
          type="button"
          onClick={() => setIsAnamnesisEditing(!isAnamnesisEditing)}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${isAnamnesisEditing ? 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200' : 'bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400'}`}
        >
          {isAnamnesisEditing ? 'Cancelar Edição' : 'Alterar Dados'}
        </button>
      )}
    </div>

    <div className="p-6">
      {isAnamnesisEditing ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input type="checkbox" checked={anamnesis.isHypertensive} onChange={e => setAnamnesis({ ...anamnesis, isHypertensive: e.target.checked })} className="w-5 h-5 text-blue-600 rounded" />
              <span className="font-medium text-slate-700 dark:text-slate-300">Hipertenso</span>
            </label>
            <label className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input type="checkbox" checked={anamnesis.isDiabetic} onChange={e => setAnamnesis({ ...anamnesis, isDiabetic: e.target.checked })} className="w-5 h-5 text-blue-600 rounded" />
              <span className="font-medium text-slate-700 dark:text-slate-300">Diabético</span>
            </label>
            <label className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input type="checkbox" checked={anamnesis.isSmoker} onChange={e => setAnamnesis({ ...anamnesis, isSmoker: e.target.checked })} className="w-5 h-5 text-blue-600 rounded" />
              <span className="font-medium text-slate-700 dark:text-slate-300">Fumante</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Alergias</label>
              <input type="text" value={anamnesis.allergies} onChange={e => setAnamnesis({ ...anamnesis, allergies: e.target.value })} placeholder="Ex: Dipirona..." className="w-full px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Outras Doenças</label>
              <input type="text" value={anamnesis.otherDiseases} onChange={e => setAnamnesis({ ...anamnesis, otherDiseases: e.target.value })} placeholder="Ex: Asma..." className="w-full px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Pressão Arterial</label>
              <input type="text" value={anamnesis.bloodPressure} onChange={e => setAnamnesis({ ...anamnesis, bloodPressure: e.target.value })} placeholder="Ex: 120/80 mmHg" className="w-full px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Glicemia</label>
              <input type="text" value={anamnesis.glycemia} onChange={e => setAnamnesis({ ...anamnesis, glycemia: e.target.value })} placeholder="Ex: 90 mg/dL" className="w-full px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Peso</label>
              <input type="text" value={anamnesis.weight} onChange={e => setAnamnesis({ ...anamnesis, weight: e.target.value })} placeholder="Ex: 70 kg" className="w-full px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Altura</label>
              <input type="text" value={anamnesis.height} onChange={e => setAnamnesis({ ...anamnesis, height: e.target.value })} placeholder="Ex: 1.75 m" className="w-full px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={anamnesis.isOncological} onChange={e => setAnamnesis({ ...anamnesis, isOncological: e.target.checked })} className="w-5 h-5 text-blue-600 rounded" />
                <span className="font-medium text-slate-700 dark:text-slate-300">Paciente Oncológico</span>
              </label>
              {anamnesis.isOncological && (
                <select
                  value={anamnesis.oncologicalStage}
                  onChange={e => setAnamnesis({ ...anamnesis, oncologicalStage: e.target.value })}
                  className="w-full mt-4 px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="" disabled>Selecione o estágio...</option>
                  <option value="Estágio I">Estágio I</option>
                  <option value="Estágio II">Estágio II</option>
                  <option value="Estágio III">Estágio III</option>
                  <option value="Estágio IV">Estágio IV</option>
                  <option value="Em Remissão">Em Remissão</option>
                  <option value="Cuidados Paliativos">Cuidados Paliativos</option>
                  <option value="Não Classificado / Outro">Não Classificado / Outro</option>
                </select>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={anamnesis.isPcd} onChange={e => setAnamnesis({ ...anamnesis, isPcd: e.target.checked })} className="w-5 h-5 text-blue-600 rounded" />
                <span className="font-medium text-slate-700 dark:text-slate-300">Pessoa com Deficiência</span>
              </label>
              {anamnesis.isPcd && (
                <input type="text" value={anamnesis.pcdDescription} onChange={e => setAnamnesis({ ...anamnesis, pcdDescription: e.target.value })} placeholder="Descrição da deficiência" className="w-full mt-4 px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Uso Contínuo (1 por linha)</label>
            <textarea
              value={anamnesis.continuousMedications.join('\n')}
              onChange={e => setAnamnesis({ ...anamnesis, continuousMedications: e.target.value.split('\n') })}
              rows={4}
              className="w-full px-4 py-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-3">
            {anamnesis.isHypertensive && <span className="px-3 py-1 bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 rounded-full text-sm font-semibold">Hipertenso</span>}
            {anamnesis.isDiabetic && <span className="px-3 py-1 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 rounded-full text-sm font-semibold">Diabético</span>}
            {anamnesis.isSmoker && <span className="px-3 py-1 bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 rounded-full text-sm font-semibold">Fumante</span>}
            {anamnesis.isOncological && <span className="px-3 py-1 bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 rounded-full text-sm font-semibold">Oncológico {anamnesis.oncologicalStage ? `(${anamnesis.oncologicalStage})` : ''}</span>}
            {anamnesis.isPcd && <span className="px-3 py-1 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 rounded-full text-sm font-semibold">PcD {anamnesis.pcdDescription ? `(${anamnesis.pcdDescription})` : ''}</span>}

            {!anamnesis.isHypertensive && !anamnesis.isDiabetic && !anamnesis.isSmoker && !anamnesis.isOncological && !anamnesis.isPcd && (
              <span className="text-slate-500 italic">Nenhuma condição especial cadastrada.</span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Alergias</h4>
              <p className="text-slate-800 dark:text-slate-200">{anamnesis.allergies || 'Nenhuma informada'}</p>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Outras Doenças</h4>
              <p className="text-slate-800 dark:text-slate-200">{anamnesis.otherDiseases || 'Nenhuma informada'}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Pressão Arterial</h4>
              <p className="text-slate-800 dark:text-slate-200">{anamnesis.bloodPressure || 'Não informada'}</p>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Glicemia</h4>
              <p className="text-slate-800 dark:text-slate-200">{anamnesis.glycemia || 'Não informada'}</p>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Peso</h4>
              <p className="text-slate-800 dark:text-slate-200">{anamnesis.weight || 'Não informado'}</p>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Altura</h4>
              <p className="text-slate-800 dark:text-slate-200">{anamnesis.height || 'Não informada'}</p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Medicamentos de Uso Contínuo</h4>
            {anamnesis.continuousMedications.length > 0 && anamnesis.continuousMedications[0] !== '' ? (
              <ul className="list-disc pl-5 text-slate-800 dark:text-slate-200 space-y-1">
                {anamnesis.continuousMedications.filter(m => m.trim() !== '').map((med, i) => (
                  <li key={i}>{med}</li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 italic">Nenhum informado</p>
            )}
          </div>
        </div>
      )}
    </div>

    <div className="p-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-700 flex flex-col md:flex-row items-center justify-between gap-4">
      <label className="flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={clinicalDataReviewed}
          onChange={e => setClinicalDataReviewed(e.target.checked)}
          className="w-5 h-5 text-green-600 rounded border-slate-300 focus:ring-green-500"
        />
        <span className="font-bold text-slate-800 dark:text-white">Confirmo verbalmente os dados acima</span>
      </label>

      <button
        type="button"
        onClick={() => {
          if (!clinicalDataReviewed) {
            toast.error('Você precisa confirmar os dados clínicos antes de avançar.');
            return;
          }
          onNext();
        }}
        className="w-full md:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-semibold transition-colors flex items-center justify-center gap-2"
      >
        Avançar para Atendimento <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  </div>
);
