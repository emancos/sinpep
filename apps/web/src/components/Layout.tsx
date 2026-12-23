import { Link, useLocation, useNavigate, Outlet } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/useAuthStore';
import { useTranslation } from 'react-i18next';
import {
  Home,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Users,
  User,
  Settings,
  CalendarCheck,
  Stethoscope,
  Building2,
  Send,
  Layers,
  ShieldCheck,
  Calendar,
  BarChart3,
  FileSpreadsheet,
  Search,
  Activity,
  BookOpen,
} from 'lucide-react';
import { Suspense, useState, useEffect } from 'react';
import { RouteLoadingFallback } from './RouteLoadingFallback';
import { ErrorBoundary } from './ErrorBoundary';
import { Breadcrumb } from './Breadcrumb';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';
import { FontSizeControls } from './FontSizeControls';
import { CachedAvatar } from './CachedAvatar';
import { useCurrentDoctor } from '../hooks/useDoctors';
import { SwitchProfileModal } from './SwitchProfileModal';
import { SwitchHealthCenterModal } from './SwitchHealthCenterModal';
import { CommandPalette } from './CommandPalette';
import { ChangelogModal } from './ChangelogModal';
import { APP_VERSION } from '../config/version';
import {
  registerChangelogAccessAndCheckBadge,
  markChangelogAsClicked,
} from '../config/changelog';
import { hasAnyPermission, OCI_READ_PERMISSIONS } from '../config/routePermissions';

export const Layout = () => {
  const {
    token,
    user,
    permissions,
    activeProfile,
    availableProfiles,
    activeHealthCenter,
    availableHealthCenters,
    logout,
  } = useAuthStore();
  const { t } = useTranslation();
  const location = useLocation();
  const isAdmin = activeProfile?.name === 'Administrador' || permissions.includes('admin:access');
  const isCoordinator = activeProfile?.name === 'Coordenador de Unidade';
  const { data: currentDoctor } = useCurrentDoctor();
  const isDoctor = !isAdmin && Boolean(currentDoctor?.id);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isSwitchProfileOpen, setIsSwitchProfileOpen] = useState(false);
  const [isSwitchHealthCenterOpen, setIsSwitchHealthCenterOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [showNewVersionBadge, setShowNewVersionBadge] = useState(false);

  // Registra acesso do usuário atual à versão e controla exibição do badge "Novo" (até 3 acessos ou clique)
  useEffect(() => {
    if (!user?.id) {
      setShowNewVersionBadge(false);
      return;
    }
    const shouldShow = registerChangelogAccessAndCheckBadge(user.id, APP_VERSION, token);
    setShowNewVersionBadge(shouldShow);
  }, [user?.id, token]);

  const handleOpenChangelog = () => {
    markChangelogAsClicked(user?.id, APP_VERSION);
    setShowNewVersionBadge(false);
    setIsChangelogOpen(true);
  };

  // Atalho global Ctrl+K / Cmd+K para Busca Global (Command Palette)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleLogout = () => {
    setUserMenuOpen(false);
    sessionStorage.removeItem('redirect_after_login');
    sessionStorage.setItem('explicit_logout', 'true');
    queryClient.clear();
    logout();
    navigate('/login', { replace: true });
  };

  const toggleMenu = (path: string) => {
    setExpandedMenus(prev => ({ ...prev, [path]: !prev[path] }));
  };

  interface MenuItem {
    name: string;
    path: string;
    icon: any;
    subItems?: { name: string; path: string }[];
  }

  const menuItems: MenuItem[] = [
    { name: t('Dashboard'), path: '/', icon: Home },
    ...((permissions.includes('rooms:read') || isAdmin) && !isDoctor ? [
      { name: 'Agenda & Recepção', path: '/reception', icon: CalendarCheck },
    ] : []),
    ...((permissions.includes('regulation-solicitor:read') || isAdmin) ? [
      { name: 'Solicitação', path: '/regulation/solicitor', icon: Send },
    ] : []),
    ...((permissions.includes('regulation-operator:read') || isAdmin) ? [
      {
        name: 'Central de Regulação',
        path: '/regulation',
        icon: Layers,
        subItems: [
          { name: 'Triagem & Avaliação', path: '/regulation/inbox' },
          { name: 'Fila de Espera (Auto)', path: '/regulation/waiting-list' },
          { name: 'Regras de Agendamento', path: '/regulation/auto-scheduling/rules' },
          { name: 'Importação e-SUS', path: '/regulation/esus-import' },
        ],
      },
    ] : []),
    ...((permissions.includes('schedules:read') || isAdmin) ? [
      { name: 'Agendas & Escalas', path: '/schedules', icon: Calendar },
    ] : []),
    ...((permissions.includes('rooms:read') || isAdmin) && !isDoctor ? [
      { name: 'Ambulatórios', path: '/rooms', icon: Building2 },
    ] : []),
    ...(permissions.includes('patients:read') || isAdmin ? [
      { name: 'Pacientes', path: '/patients', icon: Users },
    ] : []),
    ...(hasAnyPermission(permissions, OCI_READ_PERMISSIONS, isAdmin) ? [
      { name: 'Gestão de OCIs', path: '/oci', icon: Activity },
    ] : []),

    ...(permissions.includes('procedures:read') && isDoctor ? [
      { name: 'Procedimentos', path: '/procedures', icon: Stethoscope },
    ] : []),
    ...(permissions.includes('reports:read') || isAdmin ? [
      { name: 'Relatórios & BI', path: '/reports', icon: BarChart3 },
    ] : []),
    ...((permissions.includes('bpa:access') || isAdmin || isCoordinator) ? [
      { name: 'Produção BPA', path: '/bpa', icon: FileSpreadsheet },
    ] : []),
  ];

  const adminSubItems = [
    ...(permissions.includes('health-centers:write') || isAdmin ? [
      { name: 'Unidades de Saúde', path: '/health-centers' }
    ] : []),
    ...(permissions.includes('doctors:write') || isAdmin ? [
      { name: 'Médicos', path: '/doctors' }
    ] : []),
    ...(isAdmin ? [
      { name: 'Ambulatórios & Salas', path: '/rooms' }
    ] : []),
    ...(permissions.includes('specialties:write') || isAdmin ? [
      { name: 'Especialidades Médicas', path: '/specialties' }
    ] : []),
    ...(isAdmin ? [
      { name: 'Procedimentos', path: '/procedures' }
    ] : []),
    ...(isAdmin ? [
      { name: 'Medicamentos', path: '/medications' }
    ] : []),
    ...(isAdmin ? [
      { name: 'Gestão de Utilizadores', path: '/users' },
    ] : []),
    ...(isAdmin ? [
      { name: 'Municípios & Identidade', path: '/municipalities' },
    ] : []),
  ];

  if (isAdmin && adminSubItems.length > 0) {
    menuItems.push({
      name: 'Administração',
      path: '/admin',
      icon: Settings,
      subItems: adminSubItems
    });
  }

  return (
    <div className="h-screen max-h-screen bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex font-sans relative overflow-hidden">
      {/* Sidebar - Desktop */}
      <aside className={`hidden md:flex flex-col h-screen max-h-screen ${isCollapsed ? 'w-20' : 'w-64'} bg-[#003B77]/95 dark:bg-[#002244]/95 backdrop-blur-xl border-r border-white/10 dark:border-[#001122] z-40 shrink-0 transition-all duration-300 relative`}>
        {/* Toggle Button */}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="absolute -right-3.5 top-[15px] w-7 h-7 bg-white dark:bg-[#003B77] rounded-full flex items-center justify-center border border-slate-200 dark:border-[#0051A2] cursor-pointer text-[#003B77] dark:text-blue-200 hover:text-[#0051A2] dark:hover:text-white hover:scale-110 z-50 shadow-md transition-all"
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        <div className={`h-12 lg:h-14 flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-4 lg:px-6'} border-b border-white/10 dark:border-[#001122]/50 transition-all duration-300 shrink-0`}>
          <img src="/logo.svg" alt="Logo" className="w-10 h-10 shrink-0 drop-shadow-md" />
          {!isCollapsed && <span className="font-bold text-lg text-white tracking-wide truncate">{import.meta.env.VITE_APP_NAME}</span>}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 min-h-0 px-2 py-3 lg:px-3 lg:py-5 space-y-0.5 lg:space-y-1 custom-sidebar-scroll">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path || (item.subItems && item.subItems.some((sub: any) => location.pathname === sub.path));
            const isExpanded = expandedMenus[item.path] || isActive;
            const Icon = item.icon;

            if (item.subItems && item.subItems.length > 0) {
              return (
                <div key={item.path} className="flex flex-col">
                  <button
                    onClick={() => !isCollapsed && toggleMenu(item.path)}
                    title={isCollapsed ? item.name : undefined}
                    className={`flex items-center ${isCollapsed ? 'justify-center px-0' : 'justify-between px-2.5 lg:px-3'} py-2 lg:py-2.5 rounded-md text-sm font-medium transition-all duration-300 group ${isActive
                      ? 'bg-white/15 border-l-2 border-white text-white shadow-md'
                      : 'text-blue-200 hover:text-white hover:bg-white/10 border-l-2 border-transparent'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-5 h-5 transition-transform duration-300 group-hover:scale-110 ${isActive ? 'text-white' : 'text-blue-300 group-hover:text-white'} shrink-0`} />
                      {!isCollapsed && <span className="whitespace-nowrap">{item.name}</span>}
                    </div>
                    {!isCollapsed && (isExpanded ? <ChevronUp className="w-4 h-4 shrink-0 ml-1" /> : <ChevronDown className="w-4 h-4 shrink-0 ml-1" />)}
                  </button>
                  {isExpanded && !isCollapsed && (
                    <div className="mt-1 flex flex-col space-y-1 pl-9 pr-1">
                      {item.subItems.map((sub: any) => {
                        const isSubActive = location.pathname === sub.path;
                        return (
                          <Link
                            key={sub.path}
                            to={sub.path}
                            className={`px-2.5 py-1.5 rounded-md text-xs lg:text-sm transition-colors whitespace-nowrap truncate ${isSubActive
                              ? 'text-white bg-blue-500/10 font-medium'
                              : 'text-blue-200 hover:text-white hover:bg-white/10'
                              }`}
                          >
                            {sub.name}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.path}
                to={item.path}
                title={isCollapsed ? item.name : undefined}
                className={`flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5 lg:px-3'} py-2 lg:py-2.5 rounded-md text-sm font-medium transition-all duration-300 group ${isActive
                  ? 'bg-white/15 border-l-2 border-white text-white shadow-md'
                  : 'text-blue-200 hover:text-white hover:bg-white/10 border-l-2 border-transparent'
                  }`}
              >
                <Icon className={`w-5 h-5 transition-transform duration-300 group-hover:scale-110 ${isActive ? 'text-white' : 'text-blue-300 group-hover:text-white'} shrink-0`} />
                {!isCollapsed && <span className="whitespace-nowrap">{item.name}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Footer info in sidebar */}
        <div className={`p-4 border-t border-white/10 dark:border-[#002244]/50 text-xs flex items-center justify-center gap-2 text-blue-200/70 transition-all duration-300 shrink-0 ${isCollapsed ? 'hidden' : 'flex'}`}>
          <button
            type="button"
            onClick={handleOpenChangelog}
            className="inline-flex items-center justify-center gap-1.5 text-blue-200/70 hover:text-white transition-colors cursor-pointer"
            title="Clique para ver as novidades da versão"
          >
            <span>v{APP_VERSION} &copy; {new Date().getFullYear()}</span>
            {showNewVersionBadge && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold leading-none rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/35">
                Novo
              </span>
            )}
          </button>
          <span className="text-blue-200/30 select-none">|</span>
          <Link
            to="/docs"
            title="Documentação"
            aria-label="Documentação"
            className={`inline-flex items-center justify-center transition-colors ${
              location.pathname.startsWith('/docs')
                ? 'text-white'
                : 'text-blue-200/70 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </Link>
        </div>
      </aside>

      {/* Mobile Menu Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar - Mobile Drawer */}
      <aside className={`fixed inset-y-0 left-0 w-64 bg-[#003B77] border-r border-white/10 dark:border-[#002244] z-40 transform transition-transform duration-300 md:hidden flex flex-col h-full max-h-screen ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-12 lg:h-14 flex items-center justify-between px-4 lg:px-6 border-b border-white/10 dark:border-[#002244]/50 shrink-0">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="Logo" className="w-8 h-8 shrink-0 drop-shadow-md" />
            <span className="font-bold text-lg text-white truncate">{import.meta.env.VITE_APP_NAME}</span>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="text-blue-200 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Mobile Active Profile Bar */}
        {activeProfile && (
          <div className="px-4 py-2.5 bg-black/20 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-blue-300 shrink-0" />
              <div className="text-left min-w-0">
                <span className="text-[10px] uppercase text-blue-200/70 block leading-tight">Perfil Ativo</span>
                <span className="text-xs font-bold text-white block truncate">{activeProfile.name}</span>
              </div>
            </div>
            {availableProfiles.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsSwitchProfileOpen(true);
                }}
                className="text-[11px] px-2 py-1 rounded bg-white/15 text-white hover:bg-white/25 transition-colors font-medium shrink-0"
              >
                Alternar
              </button>
            )}
          </div>
        )}

        <nav className="flex-1 min-h-0 px-2 py-3 lg:px-4 lg:py-6 space-y-0.5 lg:space-y-1 custom-sidebar-scroll">
          {menuItems.filter(item => !['/', '/patients'].includes(item.path)).map((item) => {
            const isActive = location.pathname === item.path || (item.subItems && item.subItems.some((sub: any) => location.pathname === sub.path));
            const Icon = item.icon;

            if (item.subItems && item.subItems.length > 0) {
              return (
                <div key={item.path} className="flex flex-col space-y-1 pt-1">
                  <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-blue-300/80">
                    <Icon className="w-4 h-4 text-blue-300 shrink-0" />
                    <span className="whitespace-nowrap">{item.name}</span>
                  </div>
                  <div className="pl-4 flex flex-col space-y-1">
                    {item.subItems.map((sub: any) => {
                      const isSubActive = location.pathname === sub.path;
                      return (
                        <Link
                          key={sub.path}
                          to={sub.path}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 ${isSubActive
                            ? 'bg-white/15 text-white font-bold'
                            : 'text-blue-200 hover:text-white hover:bg-white/10'
                            }`}
                        >
                          {sub.name}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            }

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2 lg:gap-3 px-3 py-2 lg:px-4 lg:py-2.5 rounded-md text-sm font-medium transition-all duration-200 ${isActive
                  ? 'bg-white/15 border-l-2 border-white text-white'
                  : 'text-blue-200 hover:text-white hover:bg-white/10'
                  }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-blue-200'} shrink-0`} />
                <span className="whitespace-nowrap">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer info in mobile sidebar */}
        <div className="p-4 border-t border-white/10 dark:border-[#002244]/50 text-xs flex items-center justify-center gap-2 text-blue-200/70 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              handleOpenChangelog();
            }}
            className="inline-flex items-center justify-center gap-1.5 text-blue-200/70 hover:text-white transition-colors cursor-pointer"
            title="Clique para ver as novidades da versão"
          >
            <span>v{APP_VERSION} &copy; {new Date().getFullYear()}</span>
            {showNewVersionBadge && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold leading-none rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/35">
                Novo
              </span>
            )}
          </button>
          <span className="text-blue-200/30 select-none">|</span>
          <Link
            to="/docs"
            onClick={() => setMobileMenuOpen(false)}
            title="Documentação"
            aria-label="Documentação"
            className={`inline-flex items-center justify-center transition-colors ${
              location.pathname.startsWith('/docs')
                ? 'text-white'
                : 'text-blue-200/70 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </Link>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen">
        {/* Sticky Header */}
        <header className="z-30 shrink-0 h-12 lg:h-14 bg-[#003B77] dark:bg-[#002244] border-b border-white/10 dark:border-[#001122] flex items-center justify-between px-3 sm:px-4 lg:px-6">
          {/* Spacer on Desktop, Brand on mobile */}
          <div className="md:hidden flex items-center gap-2 text-white font-bold">
            <img src="/logo.svg" alt="Logo" className="w-7 h-7 shrink-0 drop-shadow-md" />
            <span className="truncate">{import.meta.env.VITE_APP_NAME || "Base"}</span>
          </div>

          <div className="hidden md:block">
            <Breadcrumb />
          </div>

          {/* Quick Search (Ctrl+K), Active Context Pill, ThemeToggle, NotificationBell, User profile dropdown and Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Global Search (Ctrl+K) Trigger */}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              className="h-9 px-2.5 sm:px-3 flex items-center gap-2 rounded-lg border border-white/20 hover:border-white/35 bg-white/10 hover:bg-white/15 text-white/90 hover:text-white transition-all text-xs font-medium shadow-sm cursor-pointer"
              title="Busca Global (Ctrl+K)"
              aria-label="Abrir Busca Global"
            >
              <Search className="w-3.5 h-3.5 text-blue-200 shrink-0" />
              <span className="hidden xl:inline text-white/80">Buscar...</span>
              <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white/15 text-blue-100 rounded border border-white/20">
                Ctrl+K
              </kbd>
            </button>

            {/* Persistent Active Profile Pill (1-click switch when multiple profiles) */}
            {activeProfile && (
              <button
                type="button"
                onClick={() => {
                  if (availableProfiles.length > 1) setIsSwitchProfileOpen(true);
                }}
                className={`hidden xl:flex h-9 px-2.5 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 text-white text-xs font-semibold shadow-sm max-w-[170px] ${
                  availableProfiles.length > 1
                    ? 'hover:bg-white/15 hover:border-white/30 cursor-pointer'
                    : 'cursor-default'
                }`}
                title={`Perfil Ativo: ${activeProfile.name}`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">{activeProfile.name}</span>
              </button>
            )}

            {/* Quick Health Center Switcher */}
            {availableHealthCenters && availableHealthCenters.length > 0 && (
              <button
                type="button"
                onClick={() => setIsSwitchHealthCenterOpen(true)}
                className="h-9 px-2.5 sm:px-3 flex items-center gap-1.5 sm:gap-2 rounded-lg border border-white/20 hover:border-white/30 bg-white/10 hover:bg-white/15 text-white transition-all text-xs sm:text-sm font-medium shadow-sm cursor-pointer max-w-[130px] sm:max-w-[210px]"
                title={activeHealthCenter ? `Unidade Ativa: ${activeHealthCenter.name}` : 'Alternar Unidade de Saúde'}
              >
                <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-200 shrink-0" />
                <span className="truncate">
                  {activeHealthCenter ? activeHealthCenter.name : 'Unidade'}
                </span>
                {availableHealthCenters.length > 1 && (
                  <ChevronDown className="w-3.5 h-3.5 text-white/70 shrink-0 hidden sm:block" />
                )}
              </button>
            )}

            <FontSizeControls variant="header" />
            <ThemeToggle />
            <NotificationBell />

            {/* Profile Button with Dropdown Menu */}
            <div className="relative">
              {/* Desktop Profile Button */}
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="hidden md:flex h-9 px-3 items-center gap-2.5 rounded-lg border border-white/20 hover:border-white/30 bg-white/10 hover:bg-white/15 text-white transition-all duration-200 cursor-pointer shadow-sm group"
                title={activeProfile ? `Perfil Ativo: ${activeProfile.name}` : "Meu Perfil"}
              >
                <div className="w-6 h-6 rounded-full border border-white/40 overflow-hidden shrink-0 flex items-center justify-center bg-blue-400/20">
                  <CachedAvatar src={user?.avatar} alt={user?.name} />
                </div>
                <span className="text-white font-bold text-sm max-w-[150px] truncate">{user?.name}</span>
              </button>

              {/* Mobile Profile Avatar Button */}
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg border border-white/20 hover:border-white/30 bg-white/10 hover:bg-white/15 text-white transition-all cursor-pointer shadow-sm overflow-hidden"
                title="Meu Perfil"
              >
                <div className="w-6 h-6 rounded-full border border-white/40 overflow-hidden shrink-0 flex items-center justify-center bg-blue-400/20">
                  <CachedAvatar src={user?.avatar} alt={user?.name} />
                </div>
              </button>

              {/* Profile Dropdown Menu */}
              {userMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setUserMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden flex flex-col py-1">
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{user?.name}</p>
                      {activeProfile && (
                        <div className="flex items-center gap-1.5 mt-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <p className="text-xs text-blue-600 dark:text-blue-400 font-medium truncate">
                            {activeProfile.name}
                          </p>
                        </div>
                      )}
                    </div>

                    {availableProfiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setIsSwitchProfileOpen(true);
                        }}
                        className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <ShieldCheck className="w-4 h-4 text-blue-500" />
                          <span>Alternar Perfil</span>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-semibold">
                          {availableProfiles.length}
                        </span>
                      </button>
                    )}

                    {availableHealthCenters && availableHealthCenters.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setIsSwitchHealthCenterOpen(true);
                        }}
                        className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Building2 className="w-4 h-4 text-emerald-500" />
                          <span>Alternar Unidade</span>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-semibold">
                          {availableHealthCenters.length}
                        </span>
                      </button>
                    )}

                    <Link
                      to="/profile"
                      onClick={() => setUserMenuOpen(false)}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Meu Perfil</span>
                    </Link>

                    <div className="border-t border-slate-100 dark:border-slate-800 my-1" />

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="px-4 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t('Logout')}</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Logout Button (Sair) - exact match to mockup image */}
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3.5 flex items-center gap-1.5 rounded-lg bg-[#E52222] hover:bg-[#CC1E1E] text-white font-bold text-sm shadow-sm transition-all duration-200 cursor-pointer active:scale-95 shrink-0"
              title={t('Logout')}
            >
              <LogOut className="w-4 h-4" />
              <span>{t('Logout')}</span>
            </button>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto min-h-0 p-3 lg:p-6 pb-20 md:pb-6 relative">
          <ErrorBoundary variant="inline" resetKeys={[location.pathname]}>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Switch Profile Modal */}
        <SwitchProfileModal
          isOpen={isSwitchProfileOpen}
          onClose={() => setIsSwitchProfileOpen(false)}
        />

        {/* Switch Health Center Modal */}
        <SwitchHealthCenterModal
          isOpen={isSwitchHealthCenterOpen}
          onClose={() => setIsSwitchHealthCenterOpen(false)}
        />

        {/* Global Command Palette (Ctrl+K) */}
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
        />

        {/* Release Notes / Changelog Modal */}
        <ChangelogModal
          isOpen={isChangelogOpen}
          onClose={() => setIsChangelogOpen(false)}
        />

        {/* Mobile Bottom Navigation */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-30 flex items-center justify-around px-2 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] pb-safe">
          <Link to="/" className={`flex flex-col items-center justify-center w-full h-full gap-1 ${location.pathname === '/' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Início</span>
          </Link>
          {(permissions.includes('patients:read') || isAdmin) && (
            <Link to="/patients" className={`flex flex-col items-center justify-center w-full h-full gap-1 ${location.pathname.startsWith('/patients') ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
              <Users className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Pacientes</span>
            </Link>
          )}


          <button onClick={() => setMobileMenuOpen(true)} className="flex flex-col items-center justify-center w-full h-full gap-1 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};

