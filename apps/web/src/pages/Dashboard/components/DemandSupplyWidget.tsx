import React from 'react';
import { Link } from 'react-router-dom';
import { Flame, CalendarPlus, TrendingUp } from 'lucide-react';

interface TopSpecialtyItem {
  name: string;
  count: number;
}

interface DemandSupplyWidgetProps {
  topSpecialties: TopSpecialtyItem[];
  isLoading?: boolean;
}

export const DemandSupplyWidget: React.FC<DemandSupplyWidgetProps> = ({
  topSpecialties,
  isLoading = false,
}) => {
  if (isLoading || !topSpecialties || topSpecialties.length === 0) {
    return null;
  }

  const maxCount = Math.max(...topSpecialties.map((s) => Number(s.count) || 0), 1);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-rose-500" />
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Gargalos da Rede: Demanda Reprimida vs. Ação de Oferta
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Especialidades com maior fila ativa — abra novas escalas diretamente para reduzir o tempo de espera.
            </p>
          </div>
        </div>
        <Link
          to="/schedules/new"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition shrink-0"
        >
          <CalendarPlus className="w-3.5 h-3.5" />
          <span>Criar Nova Escala</span>
        </Link>
      </div>

      <div className="space-y-3">
        {topSpecialties.slice(0, 5).map((item, idx) => {
          const count = Number(item.count) || 0;
          const pct = Math.round((count / maxCount) * 100);
          const isCritical = count >= 20 || (idx === 0 && count >= 10);
          const isWarning = !isCritical && count >= 5;

          return (
            <div
              key={item.name}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    {item.name}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-black text-slate-900 dark:text-white">
                      {count} aguardando
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        isCritical
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : isWarning
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      }`}
                    >
                      {isCritical ? 'Déficit Crítico' : isWarning ? 'Atenção' : 'Fluxo Estável'}
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isCritical ? 'bg-rose-500' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(pct, 8)}%` }}
                  />
                </div>
              </div>

              <Link
                to={`/schedules/new?specialty=${encodeURIComponent(item.name)}`}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold transition shrink-0"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Ofertar Vagas</span>
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
};
