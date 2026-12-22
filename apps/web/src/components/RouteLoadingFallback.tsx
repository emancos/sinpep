import React from 'react';
import { Loader2 } from 'lucide-react';

interface RouteLoadingFallbackProps {
  fullScreen?: boolean;
}

export const RouteLoadingFallback: React.FC<RouteLoadingFallbackProps> = ({
  fullScreen = false,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando página"
      className={`flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400 ${
        fullScreen ? 'min-h-screen bg-slate-50 dark:bg-slate-950' : 'min-h-[50vh] w-full'
      }`}
    >
      <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" />
      <span className="text-sm font-medium">Carregando módulo...</span>
    </div>
  );
};
