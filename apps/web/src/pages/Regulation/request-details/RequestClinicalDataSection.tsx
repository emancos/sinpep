import React from 'react';
import { Stethoscope, Trash2, Search, Plus } from 'lucide-react';
import type {
  RegulationRequest,
  RegulationRequestPriority,
  RegulationRequestType,
} from '../../../services/regulation';
import type {
  GroupProcedureDraftItem,
  ReturnEditableField,
} from '../../../utils/regulationReturnFields';
import { Cid10SelectorInput } from '../components/Cid10SelectorInput';
import { getRegulationPriorityBadge } from './RequestHeaderSection';

interface ProcedureOption {
  id: string;
  code?: string | null;
  name: string;
}

interface ProcedureGroupOption {
  id: string;
  name: string;
}

interface RequestClinicalDataSectionProps {
  request: RegulationRequest;
  isEditMode: boolean;
  canEditField: (field: ReturnEditableField) => boolean;
  renderFieldBadge: (field: ReturnEditableField) => React.ReactNode;
  draftType: RegulationRequestType;
  setDraftType: (value: RegulationRequestType) => void;
  draftProcedureGroupId: string;
  onProcedureGroupChange: (nextGroupId: string) => void;
  draftProcedureId: string;
  setDraftProcedureId: (value: string) => void;
  draftGroupProcedures: GroupProcedureDraftItem[];
  onClearGroupProcedures: () => void;
  onAddGroupProcedure: () => void;
  onRemoveGroupProcedure: (indexToRemove: number) => void;
  draftProcedureFilter: string;
  setDraftProcedureFilter: (value: string) => void;
  procedureGroups: ProcedureGroupOption[];
  proceduresList: ProcedureOption[];
  filteredProceduresList: ProcedureOption[];
  isGroupProcedureMode: boolean;
  draftPriority: RegulationRequestPriority;
  setDraftPriority: (value: RegulationRequestPriority) => void;
  draftCid10: string;
  setDraftCid10: (value: string) => void;
  draftClinicalJustification: string;
  setDraftClinicalJustification: (value: string) => void;
  draftClinicalHistory: string;
  setDraftClinicalHistory: (value: string) => void;
}

export const RequestClinicalDataSection: React.FC<RequestClinicalDataSectionProps> = ({
  request,
  isEditMode,
  canEditField,
  renderFieldBadge,
  draftType,
  setDraftType,
  draftProcedureGroupId,
  onProcedureGroupChange,
  draftProcedureId,
  setDraftProcedureId,
  draftGroupProcedures,
  onClearGroupProcedures,
  onAddGroupProcedure,
  onRemoveGroupProcedure,
  draftProcedureFilter,
  setDraftProcedureFilter,
  procedureGroups,
  proceduresList,
  filteredProceduresList,
  isGroupProcedureMode,
  draftPriority,
  setDraftPriority,
  draftCid10,
  setDraftCid10,
  draftClinicalJustification,
  setDraftClinicalJustification,
  draftClinicalHistory,
  setDraftClinicalHistory,
}) => {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
        <Stethoscope className="w-5 h-5 text-emerald-600" />
        <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
          Procedimento Solicitado & Dados Clínicos
        </h2>
      </div>

      <div className="space-y-4 text-xs">
        {/* Procedimento / Grupo / Tipo */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase">
              Procedimento / Grupo / Tipo:
            </span>
            {renderFieldBadge('PROCEDURE')}
          </div>

          {canEditField('PROCEDURE') ? (
            <div className="space-y-3 p-3 rounded-lg border border-orange-300 dark:border-orange-800 bg-orange-50/40 dark:bg-orange-950/15">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Tipo
                  </label>
                  <select
                    aria-label="Tipo de solicitação"
                    value={draftType}
                    onChange={(e) => setDraftType(e.target.value as RegulationRequestType)}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="CONSULTA">Consulta</option>
                    <option value="EXAME">Exame</option>
                    <option value="PROCEDIMENTO">Procedimento</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Grupo de Procedimento
                  </label>
                  <select
                    aria-label="Grupo de Procedimento"
                    value={draftProcedureGroupId}
                    onChange={(e) => onProcedureGroupChange(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Sem grupo específico</option>
                    {procedureGroups.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isGroupProcedureMode ? (
                <div className="space-y-2.5 pt-2 border-t border-orange-200 dark:border-orange-900/60">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Procedimentos / Exames Selecionados ({draftGroupProcedures.length})
                    </label>
                    {draftGroupProcedures.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearGroupProcedures}
                        className="text-[11px] font-semibold text-red-600 hover:text-red-700 dark:text-red-400"
                      >
                        Limpar lista
                      </button>
                    )}
                  </div>

                  {draftGroupProcedures.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {draftGroupProcedures.map((gp, idx) => (
                        <div
                          key={`${gp.procedureId || gp.code || gp.name}-${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-orange-200 dark:border-orange-900/50 bg-white dark:bg-slate-950 text-xs"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {idx + 1}. {gp.name}{' '}
                            {gp.sigtapCode || gp.code ? (
                              <span className="text-slate-500 font-mono text-[11px]">
                                ({gp.sigtapCode || gp.code})
                              </span>
                            ) : null}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveGroupProcedure(idx)}
                            aria-label={`Remover ${gp.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" /> Remover
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-md px-2.5 py-2">
                      Nenhum procedimento na lista. Selecione abaixo para adicionar ao grupo.
                    </p>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={draftProcedureFilter}
                        onChange={(e) => setDraftProcedureFilter(e.target.value)}
                        aria-label="Filtrar exames ou procedimentos do grupo"
                        placeholder="Filtrar exame/procedimento do grupo por nome ou código..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        aria-label="Adicionar procedimento ao grupo"
                        value={draftProcedureId}
                        onChange={(e) => setDraftProcedureId(e.target.value)}
                        className="flex-1 px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">Selecione um exame/procedimento para adicionar...</option>
                        {filteredProceduresList.map((proc) => (
                          <option key={proc.id} value={proc.id}>
                            {proc.code ? `${proc.code} - ` : ''}
                            {proc.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={onAddGroupProcedure}
                        disabled={!draftProcedureId}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white text-xs font-semibold shrink-0 transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Procedimento
                  </label>
                  <select
                    aria-label="Procedimento"
                    value={draftProcedureId}
                    onChange={(e) => setDraftProcedureId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Selecione um procedimento</option>
                    {proceduresList.map((proc) => (
                      <option key={proc.id} value={proc.id}>
                        {proc.code ? `${proc.code} - ` : ''}
                        {proc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {request.procedureGroup || (request.groupProcedures && request.groupProcedures.length > 0) ? (
                  <div>
                    {request.procedureGroup && (
                      <span className="text-sm font-bold text-blue-600 dark:text-blue-400 block mt-0.5">
                        {request.procedureGroup.name}
                      </span>
                    )}
                    {request.groupProcedures && request.groupProcedures.length > 0 ? (
                      <div className="mt-2 space-y-1 pl-2.5 border-l-2 border-blue-500">
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          Procedimentos do Grupo:
                        </span>
                        {request.groupProcedures.map((gp, idx) => (
                          <div key={idx} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {idx + 1}. {gp.name}{' '}
                            {gp.sigtapCode || gp.code ? `(${gp.sigtapCode || gp.code})` : ''}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-600 dark:text-slate-300 block mt-0.5">
                        {request.procedure
                          ? `${request.procedure.code} - ${request.procedure.name}`
                          : request.specialty?.name}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-sm font-bold text-blue-600 dark:text-blue-400 block mt-0.5">
                    {request.procedure
                      ? `${request.procedure.code} - ${request.procedure.name}`
                      : request.specialty?.name}
                  </span>
                )}
              </div>

              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200 block mt-0.5">
                  {request.procedure?.requiresRegulation ? 'Procedimento Regulado' : 'Acesso Direto'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Tipo: {request.type}</span>
              </div>
            </div>
          )}
        </div>

        {/* Prioridade */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Nível de Prioridade:</span>
            {renderFieldBadge('PRIORITY')}
          </div>
          {canEditField('PRIORITY') ? (
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'ELETIVO', label: 'Eletivo' },
                { id: 'PRIORITARIO', label: 'Prioritário' },
                { id: 'URGENCIA', label: 'Urgência' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftPriority(opt.id as RegulationRequestPriority)}
                  className={`py-2 px-3 rounded-md border text-xs font-bold transition cursor-pointer ${
                    draftPriority === opt.id
                      ? 'border-orange-600 bg-orange-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div>{getRegulationPriorityBadge(request.priority)}</div>
          )}
        </div>

        {/* CID-10 */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase">
              Hipótese Diagnóstica (CID-10):
            </span>
            {renderFieldBadge('CID10')}
          </div>
          <Cid10SelectorInput
            value={canEditField('CID10') ? draftCid10 : request.cid10}
            onChange={setDraftCid10}
            disabled={!canEditField('CID10')}
          />
        </div>

        {/* Justificativa Clínica */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase">
              Justificativa Clínica:
            </span>
            {renderFieldBadge('CLINICAL_JUSTIFICATION')}
          </div>
          {canEditField('CLINICAL_JUSTIFICATION') ? (
            <textarea
              rows={4}
              value={draftClinicalJustification}
              onChange={(e) => setDraftClinicalJustification(e.target.value)}
              placeholder="Detalhe a justificativa clínica atualizada..."
              className="w-full p-3 rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          ) : (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed border border-slate-200 dark:border-slate-700">
              {request.clinicalJustification}
            </div>
          )}
        </div>

        {/* Histórico Clínico */}
        {(request.clinicalHistory || isEditMode) && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Histórico Clínico / Observações:
              </span>
              {renderFieldBadge('CLINICAL_HISTORY')}
            </div>
            {canEditField('CLINICAL_HISTORY') ? (
              <textarea
                rows={3}
                value={draftClinicalHistory}
                onChange={(e) => setDraftClinicalHistory(e.target.value)}
                placeholder="Informe histórico clínico complementar ou evolução..."
                className="w-full p-3 rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            ) : (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed border border-slate-200 dark:border-slate-700">
                {request.clinicalHistory || 'Nenhum histórico clínico adicional informado.'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
