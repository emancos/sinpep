import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Home,
  CalendarCheck,
  Tv,
  Layers,
  Send,
  Calendar,
  Users,
  BarChart3,
  FileSpreadsheet,
  Building2,
  PlusCircle,
  FileText,
  User,
  CornerDownLeft,
  X,
  Loader2,
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import api from '../services/api';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  subtitle?: string;
  category: 'Atalhos' | 'Pacientes' | 'Solicitações';
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const permissions = useAuthStore((state) => state.permissions);
  const activeProfile = useAuthStore((state) => state.activeProfile);
  const isAdmin = activeProfile?.name === 'Administrador' || permissions.includes('admin:access');

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [remoteItems, setRemoteItems] = useState<PaletteItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const staticShortcuts = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        label: 'Dashboard Principal',
        subtitle: 'Indicadores e visão geral da rede',
        category: 'Atalhos',
        path: '/',
        icon: Home,
        keywords: 'inicio home indicadores kpi',
      },
    ];

    if (permissions.includes('rooms:read') || isAdmin) {
      items.push(
        {
          id: 'nav-reception',
          label: 'Agenda & Recepção',
          subtitle: 'Check-in unificado e-SUS & SINPeP',
          category: 'Atalhos',
          path: '/reception',
          icon: CalendarCheck,
          keywords: 'recepcao check-in fila esus sinpep chave',
        },
        {
          id: 'nav-reception-tv',
          label: 'Painel TV de Chamada',
          subtitle: 'Tela cheia para sala de espera',
          category: 'Atalhos',
          path: '/reception/tv',
          icon: Tv,
          keywords: 'tv painel chamada sala espera som',
        },
        {
          id: 'nav-rooms',
          label: 'Ambulatórios & Salas',
          subtitle: 'Alocação de consultórios do dia',
          category: 'Atalhos',
          path: '/rooms',
          icon: Building2,
          keywords: 'salas consultorios ambulatorios',
        },
      );
    }

    if (permissions.includes('regulation-operator:read') || isAdmin) {
      items.push(
        {
          id: 'nav-reg-inbox',
          label: 'Central de Regulação (Triagem)',
          subtitle: 'Avaliar, autorizar, devolver e agendar solicitações',
          category: 'Atalhos',
          path: '/regulation/inbox',
          icon: Layers,
          keywords: 'regulacao triagem fila operador inbox sla',
        },
        {
          id: 'nav-reg-wait',
          label: 'Fila de Espera & Auto-Agendamento',
          subtitle: 'Motor de priorização e vagas automáticas',
          category: 'Atalhos',
          path: '/regulation/waiting-list',
          icon: Calendar,
          keywords: 'espera auto agendamento motor',
        },
      );
    }

    if (permissions.includes('regulation-solicitor:read') || isAdmin) {
      items.push({
        id: 'nav-reg-solicitor',
        label: 'Painel do Solicitante (UBS)',
        subtitle: 'Acompanhar pedidos e devoluções da unidade',
        category: 'Atalhos',
        path: '/regulation/solicitor',
        icon: Send,
        keywords: 'solicitacao ubs pedidos devolvidas',
      });
    }

    if (permissions.includes('regulation-solicitor:write') || isAdmin) {
      items.push({
        id: 'nav-reg-new',
        label: 'Nova Solicitação de Regulação',
        subtitle: 'Emitir novo pedido de consulta ou exame',
        category: 'Atalhos',
        path: '/regulation/solicitor/new',
        icon: PlusCircle,
        keywords: 'nova solicitacao encaminhamento pedido',
      });
    }

    if (permissions.includes('schedules:read') || isAdmin) {
      items.push({
        id: 'nav-schedules',
        label: 'Agendas & Escalas',
        subtitle: 'Gestão de escalas médicas e ofertas de vagas',
        category: 'Atalhos',
        path: '/schedules',
        icon: Calendar,
        keywords: 'escalas agendas vagas oferta',
      });
    }

    if (permissions.includes('schedules:write') || isAdmin) {
      items.push({
        id: 'nav-schedules-new',
        label: 'Nova Escala de Atendimento',
        subtitle: 'Criar nova oferta de vagas na unidade executante',
        category: 'Atalhos',
        path: '/schedules/new',
        icon: PlusCircle,
        keywords: 'nova escala criar agenda vagas',
      });
    }

    if (permissions.includes('patients:read') || isAdmin) {
      items.push({
        id: 'nav-patients',
        label: 'Pacientes',
        subtitle: 'Cadastro, histórico e prontuários',
        category: 'Atalhos',
        path: '/patients',
        icon: Users,
        keywords: 'pacientes cidadaos prontuario cpf cns',
      });
    }

    if (permissions.includes('reports:read') || isAdmin) {
      items.push({
        id: 'nav-reports',
        label: 'Relatórios & BI',
        subtitle: 'Indicadores gerenciais e exportações',
        category: 'Atalhos',
        path: '/reports',
        icon: BarChart3,
        keywords: 'relatorios bi estatisticas',
      });
    }

    if (permissions.includes('bpa:access') || isAdmin) {
      items.push({
        id: 'nav-bpa',
        label: 'Produção BPA (DATASUS)',
        subtitle: 'Geração de arquivos BPA-I e BPA-C',
        category: 'Atalhos',
        path: '/bpa',
        icon: FileSpreadsheet,
        keywords: 'bpa datasus faturamento producao',
      });
    }

    return items;
  }, [permissions, isAdmin]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setRemoteItems([]);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const canSearchPatients = permissions.includes('patients:read') || isAdmin;
  const canSearchRegulation = permissions.includes('regulation-operator:read') || isAdmin;

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setRemoteItems([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const found: PaletteItem[] = [];

      try {
        const tasks: Promise<void>[] = [];

        if (canSearchPatients) {
          tasks.push(
            api
              .get('/patients', { params: { search: trimmed, limit: 4 } })
              .then((res) => {
                const list = res.data?.data || [];
                list.forEach((p: any) => {
                  found.push({
                    id: `pat-${p.id}`,
                    label: p.name,
                    subtitle: [p.cpf ? `CPF: ${p.cpf}` : null, p.cns ? `CNS: ${p.cns}` : null]
                      .filter(Boolean)
                      .join(' • '),
                    category: 'Pacientes',
                    path: `/patients/${p.id}`,
                    icon: User,
                  });
                });
              })
              .catch(() => {}),
          );
        }

        if (canSearchRegulation) {
          tasks.push(
            api
              .get('/regulation/inbox', { params: { search: trimmed, limit: 4 } })
              .then((res) => {
                const list = res.data?.data || [];
                list.forEach((req: any) => {
                  found.push({
                    id: `reg-${req.id}`,
                    label: `${req.protocolNumber} — ${req.patient?.name || 'Paciente'}`,
                    subtitle: `${req.procedure?.name || req.specialty?.name || 'Solicitação'} • ${req.status}`,
                    category: 'Solicitações',
                    path: `/regulation/requests/${req.id}`,
                    icon: FileText,
                  });
                });
              })
              .catch(() => {}),
          );
        }

        await Promise.all(tasks);
        if (!cancelled) {
          setRemoteItems(found);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen, canSearchPatients, canSearchRegulation]);

  const filteredShortcuts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return staticShortcuts.slice(0, 8);
    return staticShortcuts.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
        (item.keywords && item.keywords.toLowerCase().includes(q)),
    );
  }, [query, staticShortcuts]);

  const allItems = useMemo(
    () => [...remoteItems, ...filteredShortcuts],
    [remoteItems, filteredShortcuts],
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [allItems.length]);

  const handleSelect = (item: PaletteItem) => {
    onClose();
    navigate(item.path);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (allItems.length > 0 ? (prev + 1) % allItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        allItems.length > 0 ? (prev - 1 + allItems.length) % allItems.length : 0,
      );
    } else if (e.key === 'Enter' && allItems[selectedIndex]) {
      e.preventDefault();
      handleSelect(allItems[selectedIndex]);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Busca Global"
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar paciente (Nome/CPF/CNS), protocolo, chave SB-... ou tela..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          />
          {isSearching && <Loader2 className="w-4 h-4 text-blue-500 animate-spin shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer"
            title="Fechar (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {allItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum resultado encontrado para "{query}".
            </div>
          ) : (
            allItems.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-900/40 text-blue-900 dark:text-blue-100'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{item.label}</div>
                      {item.subtitle && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {item.category}
                    </span>
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-blue-500" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>↑↓ Navegar</span>
            <span>↵ Abrir</span>
            <span>Esc Fechar</span>
          </div>
          <span>Busca Global SINPeP</span>
        </div>
      </div>
    </div>
  );
};
