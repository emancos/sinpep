import React from 'react';
import {
  Activity,
  Stethoscope,
  Building2,
  Search,
  X,
  Loader,
  Check,
  Plus,
  Trash2,
  Clock,
} from 'lucide-react';

interface Step2TypeProcedureProps {
  requestType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO';
  onModalityChange: (nextType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO') => void;
  consultationProcedures: any[];
  filteredConsultations: any[];
  consultaFilterTerm: string;
  setConsultaFilterTerm: (term: string) => void;
  isLoadingConsultations: boolean;
  procedureId: string;
  setProcedureId: (id: string) => void;
  procedureGroupId: string;
  setProcedureGroupId: (id: string) => void;
  selectedProcedureObj: any;
  visibleProcedureGroups: any[];
  groupFilterTerm: string;
  setGroupFilterTerm: (term: string) => void;
  onGroupChange: (newGroupId: string) => void;
  groupChangeNotice: string;
  setGroupChangeNotice: (msg: string) => void;
  proceduresInGroup: any[];
  filteredProceduresInGroup: any[];
  procedureFilterTerm: string;
  setProcedureFilterTerm: (term: string) => void;
  isLoadingProcedures: boolean;
  selectedProcedures: any[];
  setSelectedProcedures: React.Dispatch<React.SetStateAction<any[]>>;
  onToggleProcedure: (item: any) => void;
  onRemoveProcedure: (id: string) => void;
  selectedGroupName?: string;
  priority: 'ELETIVO' | 'PRIORITARIO' | 'URGENCIA';
  setPriority: (priority: 'ELETIVO' | 'PRIORITARIO' | 'URGENCIA') => void;
}

export const Step2TypeProcedure: React.FC<Step2TypeProcedureProps> = ({
  requestType,
  onModalityChange,
  consultationProcedures,
  filteredConsultations,
  consultaFilterTerm,
  setConsultaFilterTerm,
  isLoadingConsultations,
  procedureId,
  setProcedureId,
  procedureGroupId,
  setProcedureGroupId,
  selectedProcedureObj,
  visibleProcedureGroups,
  groupFilterTerm,
  setGroupFilterTerm,
  onGroupChange,
  groupChangeNotice,
  setGroupChangeNotice,
  proceduresInGroup,
  filteredProceduresInGroup,
  procedureFilterTerm,
  setProcedureFilterTerm,
  isLoadingProcedures,
  selectedProcedures,
  setSelectedProcedures,
  onToggleProcedure,
  onRemoveProcedure,
  selectedGroupName,
  priority,
  setPriority,
}) => (
  <div className="space-y-4 lg:space-y-6 animate-in fade-in duration-200">
    {/* Card 2: Tipo de Encaminhamento & Procedimento (Proposta A - Painel Duplo) */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 lg:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-slate-800 dark:bg-slate-700 text-white rounded-lg shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              2. Tipo de Solicitação e Procedimento Desejado <span className="text-red-500">*</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Defina a modalidade e selecione os itens do encaminhamento
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
            requestType === 'CONSULTA'
              ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200'
              : requestType === 'EXAME'
              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
              : 'bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200'
          }`}
        >
          {requestType === 'CONSULTA'
            ? 'Consulta Médica'
            : requestType === 'EXAME'
            ? 'Exame Diagnóstico'
            : 'Procedimento'}
        </span>
      </div>

      <div className="p-4 lg:p-6 space-y-5">
        {/* Seletor Segmentado de Modalidade */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Modalidade do encaminhamento
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {requestType === 'CONSULTA'
                ? '1 especialidade por solicitação'
                : requestType === 'EXAME'
                ? 'Múltiplos exames do mesmo grupo'
                : 'Múltiplos procedimentos do mesmo grupo'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 gap-1">
            {(
              [
                {
                  key: 'CONSULTA',
                  label: 'Consulta Médica',
                  icon: Stethoscope,
                  dotClass: 'bg-blue-600',
                },
                {
                  key: 'EXAME',
                  label: 'Exame Diagnóstico',
                  icon: Activity,
                  dotClass: 'bg-emerald-600',
                },
                {
                  key: 'PROCEDIMENTO',
                  label: 'Procedimento',
                  icon: Building2,
                  dotClass: 'bg-purple-600',
                },
              ] as const
            ).map((item) => {
              const active = requestType === item.key;
              const IconComponent = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onModalityChange(item.key)}
                  className={`px-3 py-2.5 rounded-md text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      active ? item.dotClass : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                  <IconComponent className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fluxo CONSULTA: Busca e seleção integradas */}
        {requestType === 'CONSULTA' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Especialidade / Consulta Médica <span className="text-red-500">*</span>
              </label>
              {consultationProcedures.length > 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredConsultations.length} de {consultationProcedures.length} disponíveis
                </span>
              )}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50/40 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={consultaFilterTerm}
                  onChange={(e) => setConsultaFilterTerm(e.target.value)}
                  placeholder="Buscar especialidade ou código SIGTAP (ex: Cardiologia, Pediatria, Ortopedia...)"
                  className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                />
                {consultaFilterTerm && (
                  <button
                    type="button"
                    onClick={() => setConsultaFilterTerm('')}
                    aria-label="Limpar busca de consulta"
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {isLoadingConsultations ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                    <Loader className="w-4 h-4 animate-spin" />
                    <span>Carregando consultas médicas...</span>
                  </div>
                ) : filteredConsultations.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma consulta encontrada para &quot;{consultaFilterTerm}&quot;.
                  </div>
                ) : (
                  filteredConsultations.map((proc: any) => {
                    const isSelected = procedureId === proc.id;
                    return (
                      <button
                        key={proc.id}
                        type="button"
                        onClick={() => {
                          setProcedureId(proc.id);
                          setProcedureGroupId(proc.procedureGroupId || '');
                        }}
                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/80 dark:bg-blue-950/40'
                            : 'bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 block leading-snug">
                            {proc.name}
                          </span>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 block mt-0.5">
                            SIGTAP {proc.code || 'N/A'}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 px-2.5 py-1 rounded-full ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {isSelected ? 'Selecionada' : 'Escolher'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {selectedProcedureObj && (
              <div className="px-3.5 py-2.5 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Stethoscope className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="text-slate-600 dark:text-slate-300">Selecionada:</span>
                  <strong className="text-slate-900 dark:text-slate-100">{selectedProcedureObj.name}</strong>
                </div>
                <span className="font-mono text-slate-600 dark:text-slate-300">
                  SIGTAP {selectedProcedureObj.code || 'N/A'}
                </span>
              </div>
            )}
          </div>
        ) : (
          /* Fluxo EXAME / PROCEDIMENTO: Grupo com filtro + Painel Duplo (Catálogo x Selecionados) */
          <div className="space-y-4">
            {/* Seleção de Grupo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {requestType === 'EXAME'
                    ? 'Grupo de Exame Diagnóstico (SUS)'
                    : 'Grupo de Procedimento (SUS)'}{' '}
                  <span className="text-red-500">*</span>
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {visibleProcedureGroups.length} grupos
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="md:col-span-5 relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={groupFilterTerm}
                    onChange={(e) => setGroupFilterTerm(e.target.value)}
                    placeholder={`Filtrar grupo (${requestType === 'EXAME' ? 'ex: Tomografia, Ultrassom' : 'ex: Cirurgia, Biópsia'})...`}
                    className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-500 focus:border-slate-500"
                  />
                </div>
                <div className="md:col-span-7">
                  <select
                    aria-label={
                      requestType === 'EXAME'
                        ? 'Grupo de Exame Diagnóstico (SUS)'
                        : 'Grupo de Procedimento (SUS)'
                    }
                    value={procedureGroupId}
                    onChange={(e) => onGroupChange(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-xs lg:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-slate-500 focus:border-slate-500 cursor-pointer"
                  >
                    <option value="">
                      {requestType === 'EXAME'
                        ? 'Selecione o grupo de exames (ex: Ultrassonografia, Tomografia, Laboratório...)'
                        : 'Selecione o grupo de procedimentos (ex: Cirurgia Oftalmológica, Odontologia, Biópsias...)'}
                    </option>
                    {visibleProcedureGroups.map((grp: any) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {groupChangeNotice && (
                <div className="px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span>{groupChangeNotice}</span>
                  <button
                    type="button"
                    onClick={() => setGroupChangeNotice('')}
                    aria-label="Dispensar aviso"
                    className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Painel Duplo: Catálogo do Grupo (esquerda) x Itens na Solicitação (direita) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
              {/* Esquerda: Catálogo do Grupo */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/50 dark:bg-slate-950/50 flex flex-col overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-100/80 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Catálogo do Grupo
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {procedureGroupId
                      ? `${filteredProceduresInGroup.length} de ${proceduresInGroup.length} disponíveis`
                      : '0 disponíveis'}
                  </span>
                </div>

                <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={procedureFilterTerm}
                      onChange={(e) => setProcedureFilterTerm(e.target.value)}
                      disabled={!procedureGroupId || isLoadingProcedures}
                      placeholder={`Filtrar ${requestType === 'EXAME' ? 'exame' : 'procedimento'} por nome ou código SIGTAP...`}
                      className="w-full pl-8 pr-8 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-500 focus:border-slate-500 disabled:opacity-50"
                    />
                    {procedureFilterTerm && (
                      <button
                        type="button"
                        onClick={() => setProcedureFilterTerm('')}
                        aria-label="Limpar filtro de itens"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-72 overflow-y-auto flex-1">
                  {!procedureGroupId ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Selecione um grupo acima para listar os{' '}
                      {requestType === 'EXAME' ? 'exames' : 'procedimentos'} disponíveis.
                    </div>
                  ) : isLoadingProcedures ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                      <Loader className="w-4 h-4 animate-spin" />
                      <span>Carregando {requestType === 'EXAME' ? 'exames' : 'procedimentos'}...</span>
                    </div>
                  ) : filteredProceduresInGroup.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      {procedureFilterTerm
                        ? `Nenhum item encontrado para "${procedureFilterTerm}".`
                        : `Nenhum ${requestType === 'EXAME' ? 'exame' : 'procedimento'} disponível neste grupo.`}
                    </div>
                  ) : (
                    filteredProceduresInGroup.map((proc: any) => {
                      const isAdded = selectedProcedures.some((sp: any) => sp.id === proc.id);
                      return (
                        <button
                          key={proc.id}
                          type="button"
                          onClick={() => onToggleProcedure(proc)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-start justify-between gap-3 transition cursor-pointer ${
                            isAdded
                              ? requestType === 'EXAME'
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                                : 'bg-purple-50/70 dark:bg-purple-950/30'
                              : 'bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100 block leading-snug">
                              {proc.name}
                            </span>
                            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 block mt-0.5">
                              SIGTAP {proc.code || 'N/A'}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 px-2.5 py-1 rounded-md inline-flex items-center gap-1 ${
                              isAdded
                                ? requestType === 'EXAME'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-purple-600 text-white'
                                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Adicionado</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Adicionar</span>
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Direita: Itens Selecionados na Solicitação */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/50 dark:bg-slate-950/50 flex flex-col overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-100/80 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Activity
                      className={`w-4 h-4 shrink-0 ${
                        requestType === 'EXAME' ? 'text-emerald-600' : 'text-purple-600'
                      }`}
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {requestType === 'EXAME' ? 'Exames Selecionados' : 'Procedimentos Selecionados'} (
                      {selectedProcedures.length})
                    </span>
                  </div>
                  {selectedProcedures.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedProcedures([])}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer shrink-0"
                    >
                      Limpar lista
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      Obrigatório ≥ 1
                    </span>
                  )}
                </div>

                {selectedGroupName && (
                  <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300">
                    Grupo: <strong className="text-slate-800 dark:text-slate-100">{selectedGroupName}</strong>
                  </div>
                )}

                <div className="p-2.5 space-y-2 max-h-72 overflow-y-auto flex-1">
                  {selectedProcedures.length === 0 ? (
                    <div className="min-h-[180px] h-full flex flex-col items-center justify-center text-center px-4">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Nenhum {requestType === 'EXAME' ? 'exame' : 'procedimento'} selecionado ainda.
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Clique nos itens do catálogo ao lado para incluí-los nesta única solicitação.
                      </p>
                    </div>
                  ) : (
                    selectedProcedures.map((proc: any, idx: number) => (
                      <div
                        key={proc.id}
                        className={`flex items-start justify-between gap-2.5 p-2.5 bg-white dark:bg-slate-900 rounded-lg border shadow-sm ${
                          requestType === 'EXAME'
                            ? 'border-emerald-200/90 dark:border-emerald-900/50'
                            : 'border-purple-200/90 dark:border-purple-900/50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                              requestType === 'EXAME'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                                : 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 block leading-snug">
                              {proc.name}
                            </span>
                            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 block mt-0.5">
                              SIGTAP {proc.code || 'N/A'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveProcedure(proc.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition cursor-pointer shrink-0"
                          title="Remover este item da solicitação"
                          aria-label={`Remover ${proc.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

    {/* Card 3: Prioridade e Classificação de Risco (Semáforo Clínico SUS) */}
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
      <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-100 dark:border-amber-900/40 rounded-t-lg flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-amber-600 text-white rounded-md">
            <Clock className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100 uppercase tracking-wide">
            3. Prioridade e Classificação de Risco <span className="text-red-500">*</span>
          </h2>
        </div>
      </div>

      <div className="p-4 lg:p-6">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
          Classificação Clínica de Gravidade (Protocolo de Manchester / SUS):
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Eletivo */}
          <button
            type="button"
            onClick={() => setPriority('ELETIVO')}
            className={`p-3.5 rounded-md border text-left transition cursor-pointer flex flex-col justify-between ${
              priority === 'ELETIVO'
                ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-1 ring-emerald-500'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs lg:text-sm text-emerald-800 dark:text-emerald-300">
                🟢 Eletivo (Rotina)
              </span>
              {priority === 'ELETIVO' && <Check className="w-4 h-4 text-emerald-600" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              Condição estável, sem risco de agravamento agudo a curto prazo.
            </p>
          </button>

          {/* Prioritário */}
          <button
            type="button"
            onClick={() => setPriority('PRIORITARIO')}
            className={`p-3.5 rounded-md border text-left transition cursor-pointer flex flex-col justify-between ${
              priority === 'PRIORITARIO'
                ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 ring-1 ring-amber-500'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs lg:text-sm text-amber-800 dark:text-amber-300">
                🟡 Prioritário
              </span>
              {priority === 'PRIORITARIO' && <Check className="w-4 h-4 text-amber-600" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              Gravidade intermediária ou suspeita com necessidade de brevidade.
            </p>
          </button>

          {/* Urgência */}
          <button
            type="button"
            onClick={() => setPriority('URGENCIA')}
            className={`p-3.5 rounded-md border text-left transition cursor-pointer flex flex-col justify-between ${
              priority === 'URGENCIA'
                ? 'border-red-500 bg-red-50/80 dark:bg-red-950/40 ring-1 ring-red-500'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs lg:text-sm text-red-800 dark:text-red-300">
                🔴 Urgência Ambulatorial
              </span>
              {priority === 'URGENCIA' && <Check className="w-4 h-4 text-red-600" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              Alto risco de deterioração rápida ou sequelas funcionais imediatas.
            </p>
          </button>
        </div>
      </div>
    </div>
  </div>
);
