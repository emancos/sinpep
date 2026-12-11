import React, { useEffect, useMemo, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import {
  CHANGELOG_RELEASES,
  CHANGELOG_CATEGORY_LABELS,
  CHANGELOG_CATEGORY_SINGULAR,
  CHANGELOG_CATEGORY_ORDER,
  type ChangelogCategory,
  type ChangelogRelease,
} from '../config/changelog';
import { APP_VERSION } from '../config/version';

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
  releases?: ChangelogRelease[];
  currentVersion?: string;
}

const TAG_STYLES: Record<ChangelogCategory, string> = {
  feat: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  perf: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
  fix: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
  sec: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60',
};

export const ChangelogModal: React.FC<ChangelogModalProps> = ({
  isOpen,
  onClose,
  releases = CHANGELOG_RELEASES,
  currentVersion = APP_VERSION,
}) => {
  const defaultVersion = releases[0]?.version || currentVersion;
  const [selectedVersion, setSelectedVersion] = useState<string>(defaultVersion);
  const [activeFilter, setActiveFilter] = useState<'all' | ChangelogCategory>('all');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedVersion(releases[0]?.version || currentVersion);
    setActiveFilter('all');
  }, [isOpen, releases, currentVersion]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeRelease = useMemo(() => {
    return releases.find((r) => r.version === selectedVersion) || releases[0];
  }, [releases, selectedVersion]);

  // Categorias efetivamente presentes na versão selecionada (exibição condicional dos filtros)
  const availableCategories = useMemo(() => {
    if (!activeRelease) return [];
    const present = new Set<ChangelogCategory>(activeRelease.items.map((item) => item.type));
    return CHANGELOG_CATEGORY_ORDER.filter((cat) => present.has(cat));
  }, [activeRelease]);

  // Se o filtro ativo não existir na nova versão selecionada, volta para 'all'
  useEffect(() => {
    if (activeFilter !== 'all' && !availableCategories.includes(activeFilter)) {
      setActiveFilter('all');
    }
  }, [activeFilter, availableCategories]);

  const filteredItems = useMemo(() => {
    if (!activeRelease) return [];
    if (activeFilter === 'all') return activeRelease.items;
    return activeRelease.items.filter((item) => item.type === activeFilter);
  }, [activeRelease, activeFilter]);

  if (!isOpen || !activeRelease) return null;

  const isLatest = activeRelease.version === releases[0]?.version;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header institucional */}
        <div className="bg-gradient-to-br from-[#003B77] to-[#0052A3] dark:from-[#002244] dark:to-[#003B77] text-white px-6 py-5 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/40">
                <Sparkles className="w-3 h-3" />
                {isLatest ? `VERSÃO ATUAL • v${activeRelease.version}` : `HISTÓRICO • v${activeRelease.version}`}
              </span>
              <span className="text-xs text-blue-200">{activeRelease.date}</span>
            </div>
            <h2 id="changelog-modal-title" className="text-lg sm:text-xl font-extrabold tracking-tight">
              Novidades e Atualizações do SINPeP
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1">{activeRelease.summary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar novidades da versão"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de versões + filtros condicionais */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {releases.map((release, idx) => {
              const isSelected = release.version === activeRelease.version;
              return (
                <button
                  key={release.version}
                  type="button"
                  onClick={() => setSelectedVersion(release.version)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#003B77] text-white border-[#003B77] dark:bg-blue-600 dark:border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }`}
                >
                  v{release.version}
                  {idx === 0 ? ' (Atual)' : ''}
                </button>
              );
            })}
          </div>

          {availableCategories.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrar alterações por categoria">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                  activeFilter === 'all'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Todas
              </button>
              {availableCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveFilter(category)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                    activeFilter === category
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {CHANGELOG_CATEGORY_LABELS[category]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Lista de alterações */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1">
          {filteredItems.map((item, idx) => (
            <div
              key={`${activeRelease.version}-${idx}`}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-start gap-3"
            >
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wide px-2 py-1 rounded-md border shrink-0 mt-0.5 ${TAG_STYLES[item.type]}`}
              >
                {CHANGELOG_CATEGORY_SINGULAR[item.type]}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {item.description}
                </p>
                <span className="inline-block mt-2 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-0.5 rounded">
                  {item.module}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Rodapé */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            SINPeP • Sistema Integrado de Regulação e Prontuário
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#003B77] hover:bg-[#0052A3] text-white text-xs font-bold transition cursor-pointer"
          >
            Entendi, fechar
          </button>
        </div>
      </div>
    </div>
  );
};
