import React from 'react';
import {
  FileText,
  Search,
  Loader,
  X,
  AlertCircle,
  Paperclip,
  Upload,
  Trash2,
} from 'lucide-react';

interface CidOption {
  code: string;
  description: string;
}

interface Step3DiagnosisAttachmentsProps {
  selectedCid: CidOption | null;
  setSelectedCid: (cid: CidOption | null) => void;
  cidSearchTerm: string;
  setCidSearchTerm: (term: string) => void;
  isSearchingCid: boolean;
  cidResults: CidOption[];
  setCidResults: (results: CidOption[]) => void;
  clinicalJustification: string;
  setClinicalJustification: (value: string) => void;
  clinicalHistory: string;
  setClinicalHistory: (value: string) => void;
  files: File[];
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (index: number) => void;
}

export const Step3DiagnosisAttachments: React.FC<Step3DiagnosisAttachmentsProps> = ({
  selectedCid,
  setSelectedCid,
  cidSearchTerm,
  setCidSearchTerm,
  isSearchingCid,
  cidResults,
  setCidResults,
  clinicalJustification,
  setClinicalJustification,
  clinicalHistory,
  setClinicalHistory,
  files,
  onFileChange,
  onRemoveFile,
}) => (
  <div className="space-y-4 lg:space-y-6 animate-in fade-in duration-200">
    {/* Card 4: Hipótese Diagnóstica (CID-10) e Justificativa Clínica */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
      <div className="px-4 py-3 bg-purple-50/70 dark:bg-purple-950/30 border-b border-purple-100 dark:border-purple-900/40 rounded-t-lg flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-purple-600 text-white rounded-md">
            <FileText className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-purple-950 dark:text-purple-100 uppercase tracking-wide">
            4. Hipótese Diagnóstica (CID-10) e Justificativa Clínica <span className="text-red-500">*</span>
          </h2>
        </div>
      </div>

      <div className="p-4 lg:p-6 space-y-4">
        {/* CID-10 Autocomplete */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Diagnóstico Principal (CID-10) <span className="text-red-500">*</span>
          </label>

          {selectedCid ? (
            <div className="flex items-center justify-between p-3 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-md">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded bg-purple-600 text-white font-mono font-bold text-xs">
                  {selectedCid.code}
                </span>
                <span className="text-xs lg:text-sm font-medium text-slate-800 dark:text-slate-200">
                  {selectedCid.description}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCid(null);
                  setCidSearchTerm('');
                }}
                className="text-xs text-purple-700 dark:text-purple-300 hover:underline font-semibold cursor-pointer"
              >
                Alterar CID
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={cidSearchTerm}
                onChange={(e) => setCidSearchTerm(e.target.value)}
                placeholder="Buscar CID-10 por código (ex: I10, E11, M54) ou descrição (ex: Hipertensão)..."
                className="w-full pl-9 pr-10 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-xs lg:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500"
              />
              {isSearchingCid ? (
                <Loader className="absolute right-3 top-2.5 w-4 h-4 text-purple-500 animate-spin" />
              ) : cidSearchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setCidSearchTerm('');
                    setCidResults([]);
                  }}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Limpar busca"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}

              {cidResults.length > 0 && (
                <div className="absolute z-50 left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md shadow-2xl divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in zoom-in-95 duration-150">
                  <div className="p-2 bg-slate-50 dark:bg-slate-800/60 text-3xs font-semibold text-slate-500 uppercase tracking-wider flex justify-between items-center">
                    <span>{cidResults.length} resultado(s) encontrado(s)</span>
                    <span className="text-purple-600 dark:text-purple-400 font-normal">Clique para selecionar</span>
                  </div>
                  {cidResults.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setSelectedCid(c);
                        setCidResults([]);
                        setCidSearchTerm('');
                      }}
                      className="w-full text-left p-2.5 hover:bg-purple-50/60 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 font-mono text-xs font-bold shrink-0">
                          {c.code}
                        </span>
                        <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                          {c.description}
                        </span>
                      </div>
                      <span className="text-[11px] text-purple-600 dark:text-purple-400 font-semibold shrink-0">
                        Escolher
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {!isSearchingCid && cidSearchTerm.trim().length >= 2 && cidResults.length === 0 && (
                <div className="absolute z-50 left-0 right-0 mt-1 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-lg text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Nenhum CID-10 encontrado para &quot;{cidSearchTerm}&quot;. Tente outro código ou termo.</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Justificativa Clínica */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Justificativa Clínica Detalhada <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {clinicalJustification.length} caracteres (mínimo 5)
            </span>
          </div>
          <textarea
            rows={4}
            value={clinicalJustification}
            onChange={(e) => setClinicalJustification(e.target.value)}
            placeholder="Descreva a queixa principal, tempo de evolução, sintomas, achados no exame físico e motivo claro da necessidade do encaminhamento..."
            className="w-full p-3 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-xs lg:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500"
          />
        </div>

        {/* Histórico Clínico Prévio */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Histórico Clínico e Tratamentos Prévios na UBS (Opcional):
          </label>
          <textarea
            rows={2}
            value={clinicalHistory}
            onChange={(e) => setClinicalHistory(e.target.value)}
            placeholder="Informe comorbidades crônicas, cirurgias prévias ou tratamentos já tentados na unidade..."
            className="w-full p-3 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-xs lg:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500"
          />
        </div>
      </div>
    </div>

    {/* Card 5: Anexos e Documentos Comprobatórios */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
      <div className="px-4 py-3 bg-indigo-50/70 dark:bg-indigo-950/30 border-b border-indigo-100 dark:border-indigo-900/40 rounded-t-lg flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-indigo-600 text-white rounded-md">
            <Paperclip className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-indigo-950 dark:text-indigo-100 uppercase tracking-wide">
            5. Anexos e Documentos Comprobatórios (Opcional)
          </h2>
        </div>
        <span className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
          PDF, JPG, PNG até 10MB
        </span>
      </div>

      <div className="p-4 lg:p-6 space-y-3">
        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-indigo-200 dark:border-indigo-800/80 hover:border-indigo-400 dark:hover:border-indigo-600 bg-indigo-50/20 dark:bg-indigo-950/10 rounded-md transition cursor-pointer text-center group">
          <Upload className="w-8 h-8 text-indigo-500 group-hover:scale-110 transition-transform mb-2" />
          <span className="text-xs lg:text-sm font-semibold text-slate-800 dark:text-slate-200">
            Clique para selecionar arquivos ou arraste aqui
          </span>
          <span className="text-[11px] text-slate-500 mt-1">
            Laudos anteriores, pedidos médicos digitalizados, receitas ou resultados de exames complementares
          </span>
          <input
            type="file"
            multiple
            accept="application/pdf,image/png,image/jpeg,image/jpg"
            onChange={onFileChange}
            className="hidden"
          />
        </label>

        {files.length > 0 && (
          <div className="space-y-2 pt-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Arquivos selecionados ({files.length}):
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {files.map((file, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Paperclip className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {file.name}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      ({(file.size / 1024).toFixed(0)} KB)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveFile(idx)}
                    className="p-1 text-slate-400 hover:text-red-500 transition cursor-pointer"
                    title="Remover arquivo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  </div>
);
