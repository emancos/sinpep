import React, { useEffect, useState } from 'react';
import { Search, Loader2, X, AlertCircle } from 'lucide-react';
import api from '../services/api';

export interface Cid10Option {
  id?: string;
  code: string;
  description: string;
}

interface Cid10AutocompleteProps {
  label: string;
  value: Cid10Option | null;
  onChange: (cid: Cid10Option | null) => void;
  required?: boolean;
  placeholder?: string;
}

export const Cid10Autocomplete: React.FC<Cid10AutocompleteProps> = ({
  label,
  value,
  onChange,
  required = false,
  placeholder = 'Buscar CID-10 por código (ex: I10, M17) ou descrição...',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<Cid10Option[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/cid10/search', {
          params: { q: trimmed },
        });
        if (!cancelled) {
          setResults(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchTerm]);

  return (
    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      {value ? (
        <div className="flex items-center justify-between gap-2 p-2.5 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-xl">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-purple-600 text-white font-mono font-bold text-xs shrink-0">
              {value.code}
            </span>
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              {value.description}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setSearchTerm('');
              setResults([]);
            }}
            className="text-xs text-purple-700 dark:text-purple-300 hover:underline font-semibold shrink-0 cursor-pointer"
          >
            Alterar
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={placeholder}
            aria-label={label}
            className="w-full pl-9 pr-9 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          {isSearching ? (
            <Loader2 className="absolute right-3 top-2.5 w-4 h-4 text-purple-500 animate-spin" />
          ) : searchTerm ? (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setResults([]);
              }}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              title="Limpar busca"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}

          {results.length > 0 && (
            <div className="absolute z-50 left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xl divide-y divide-slate-100 dark:divide-slate-800">
              <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 text-[10px] font-semibold text-slate-500 uppercase tracking-wider flex justify-between items-center">
                <span>{results.length} resultado(s) encontrado(s)</span>
                <span className="text-purple-600 dark:text-purple-400 font-normal">
                  Clique para selecionar
                </span>
              </div>
              {results.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onChange({ id: c.id, code: c.code, description: c.description });
                    setResults([]);
                    setSearchTerm('');
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-purple-50/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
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

          {!isSearching && searchTerm.trim().length >= 2 && results.length === 0 && (
            <div className="absolute z-50 left-0 right-0 mt-1 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                Nenhum CID-10 encontrado para &quot;{searchTerm}&quot;. Tente outro código ou termo.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
