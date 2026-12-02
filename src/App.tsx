import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileEdit,
  FileSearch,
  FolderKanban,
  FolderLock,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './api/client';
import { AuthScreen, OnboardingScreen } from './components/AuthOnboarding';
import { BidWorkspaceView } from './components/BidWorkspaceView';
import { BOQCalculatorView } from './components/BOQCalculatorView';
import { CompanyProfileView, DocumentVaultView } from './components/CompanyVaultView';
import { ComplianceView } from './components/ComplianceView';
import { DashboardView } from './components/DashboardView';
import { DocumentAnalysisView } from './components/DocumentAnalysisView';
import { LandingPage } from './components/LandingPage';
import {
  AdminAuditView,
  BillingView,
  NotificationsView,
  SettingsView,
  TeamManagementView,
} from './components/OperationsViews';
import { TenderReportView } from './components/TenderReportView';
import { TenderDetailView, TendersDiscoveryView } from './components/TendersView';
import { MotionConfig } from 'motion/react';
import { ProgressBar, ToastProvider, ViewTransitionShell } from './components/ui';
import { TRANSLATIONS } from './i18n/translations';
import type {
  CompanyDocument,
  CompanyProfile,
  ComplianceCheck,
  ExtractedRequirement,
  LanguageCode,
  Tenant,
  Tender,
  TenderFile,
  TenderNote,
  UserAccount,
  WorkspaceNotification,
  WorkspaceRole,
  WorkspaceTask,
} from './types/domain';

type AppRoute = 'landing' | 'auth' | 'onboarding' | 'workspace';

export type WorkspaceView =
  | 'dashboard'
  | 'tenders'
  | 'tender-detail'
  | 'analysis'
  | 'compliance'
  | 'company-profile'
  | 'documents'
  | 'boq'
  | 'bid-workspace'
  | 'report'
  | 'team'
  | 'notifications'
  | 'billing'
  | 'admin'
  | 'settings';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </MotionConfig>
  );
}

function AppShell() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [activeView, setActiveView] = useState<WorkspaceView>('dashboard');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // Header interactive popovers
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const notifWrapRef = useRef<HTMLDivElement | null>(null);
  const userMenuWrapRef = useRef<HTMLDivElement | null>(null);

  const [user, setUser] = useState<UserAccount | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [role, setRole] = useState<WorkspaceRole>('OWNER');
  const [memberships, setMemberships] = useState<
    Array<{ id: string; tenantId: string; tenantName: string; plan: string; role: string }>
  >([]);

  const [tenders, setTenders] = useState<Tender[]>([]);
  const [profiles, setProfiles] = useState<CompanyProfile[]>([]);
  const [documents, setDocuments] = useState<CompanyDocument[]>([]);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>('');

  const [selectedTenderId, setSelectedTenderId] = useState<string>('');
  const [selectedTenderDetail, setSelectedTenderDetail] = useState<{
    tender: Tender;
    files: TenderFile[];
    requirements: ExtractedRequirement[];
    compliance: ComplianceCheck[];
    tasks: WorkspaceTask[];
    notes: TenderNote[];
  } | null>(null);

  const hydrateSessionWorkspace = useCallback(
    async (me: {
      user: UserAccount;
      tenant: Tenant;
      role: WorkspaceRole;
      memberships: typeof memberships;
    }) => {
      setUser(me.user);
      setTenant(me.tenant);
      setRole(me.role);
      setMemberships(me.memberships);
      setLanguage(me.user.language || 'en');

      if (!me.tenant.onboardingCompleted) {
        setRoute('onboarding');
        return;
      }

      const [tRes, pRes, dRes, nRes] = await Promise.all([
        apiFetch<{ tenders: Tender[] }>('/api/tenders'),
        apiFetch<{ profiles: CompanyProfile[] }>('/api/profiles'),
        apiFetch<{ documents: CompanyDocument[] }>('/api/documents'),
        apiFetch<{ notifications: WorkspaceNotification[] }>('/api/notifications'),
      ]);

      setTenders(tRes.tenders);
      setProfiles(pRes.profiles);
      setDocuments(dRes.documents);
      setNotifications(nRes.notifications);

      if (pRes.profiles.length > 0 && !activeProfileId) {
        setActiveProfileId(pRes.profiles[0].id);
      }

      const targetTenderId = selectedTenderId || tRes.tenders[0]?.id || '';
      if (targetTenderId) {
        setSelectedTenderId(targetTenderId);
      } else {
        setSelectedTenderId('');
        setSelectedTenderDetail(null);
      }

      setRoute('workspace');
    },
    [activeProfileId, selectedTenderId]
  );

  const loadWorkspaceData = useCallback(async () => {
    const me = await apiFetch<{
      user: UserAccount;
      tenant: Tenant;
      role: WorkspaceRole;
      memberships: typeof memberships;
    }>('/api/auth/me');
    await hydrateSessionWorkspace(me);
  }, [hydrateSessionWorkspace]);

  const loadTenderDetail = useCallback(async (tndId: string) => {
    if (!tndId) return;
    const detail = await apiFetch<typeof selectedTenderDetail>(`/api/tenders/${tndId}`);
    setSelectedTenderDetail(detail);
  }, []);

  useEffect(() => {
    if (route === 'workspace' && selectedTenderId) {
      loadTenderDetail(selectedTenderId);
    }
  }, [route, selectedTenderId, loadTenderDetail]);

  const handleLaunchDemo = useCallback(async () => {
    setDemoLoading(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/demo', { method: 'POST' });
      setAuthToken(res.token);
      await loadWorkspaceData();
    } finally {
      setDemoLoading(false);
    }
  }, [loadWorkspaceData]);

  // Restore HttpOnly cookie session on page reload OR launch ?autostart=1 demo
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      handleLaunchDemo();
      return;
    }
    apiFetch<
      | { authenticated: false }
      | {
          authenticated: true;
          user: UserAccount;
          tenant: Tenant;
          role: WorkspaceRole;
          memberships: typeof memberships;
        }
    >('/api/auth/session')
      .then((session) => {
        if (session.authenticated) {
          return hydrateSessionWorkspace(session);
        }
      })
      .catch(() => {
        // Stay on landing page cleanly
      });
  }, [handleLaunchDemo, hydrateSessionWorkspace]);

  // Keyboard Cmd/Ctrl+K shortcut & outside-click dismissal for popovers
  useEffect(() => {
    if (route !== 'workspace') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) setSearchOpen(false);
      if (notifWrapRef.current && !notifWrapRef.current.contains(target)) setNotifOpen(false);
      if (userMenuWrapRef.current && !userMenuWrapRef.current.contains(target))
        setUserMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [route]);

  const handleSwitchLanguage = async (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (user) {
      await apiFetch('/api/users/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ language: nextLang }),
      });
    }
  };

  const handleSelectTender = async (tenderId: string, view: WorkspaceView = 'tender-detail') => {
    setSelectedTenderId(tenderId);
    setActiveView(view);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setGlobalQuery('');
  };

  const handleMarkNotifRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await loadWorkspaceData();
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network errors
    } finally {
      setAuthToken(null);
      setUser(null);
      setTenant(null);
      setTenders([]);
      setProfiles([]);
      setDocuments([]);
      setNotifications([]);
      setSelectedTenderId('');
      setSelectedTenderDetail(null);
      setActiveProfileId('');
      setActiveView('dashboard');
      setUserMenuOpen(false);
      setNotifOpen(false);
      setRoute('landing');
    }
  };

  const t = TRANSLATIONS[language];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{ id: WorkspaceView; label: string; icon: React.ReactNode; badge?: number }>;
  }> = useMemo(
    () => [
      {
        groupLabel: 'Overview',
        items: [
          { id: 'dashboard', label: t.menuDashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'tenders', label: t.menuTenders, icon: <Search className="w-4 h-4" /> },
        ],
      },
      {
        groupLabel: 'Tender Intelligence',
        items: [
          { id: 'tender-detail', label: t.menuTenderDetail, icon: <FolderKanban className="w-4 h-4" /> },
          { id: 'analysis', label: t.menuAnalysis, icon: <FileSearch className="w-4 h-4" /> },
          { id: 'compliance', label: t.menuCompliance, icon: <ShieldCheck className="w-4 h-4" /> },
          { id: 'boq', label: t.menuBoq, icon: <Calculator className="w-4 h-4" /> },
          { id: 'bid-workspace', label: t.menuBid, icon: <FileEdit className="w-4 h-4" /> },
          { id: 'report', label: t.menuReport, icon: <ClipboardList className="w-4 h-4" /> },
        ],
      },
      {
        groupLabel: 'Company & Assets',
        items: [
          { id: 'company-profile', label: t.menuCompany, icon: <Building2 className="w-4 h-4" /> },
          { id: 'documents', label: t.menuDocuments, icon: <FolderLock className="w-4 h-4" /> },
        ],
      },
      {
        groupLabel: 'Workspace & Governance',
        items: [
          { id: 'team', label: t.menuTeam, icon: <Users className="w-4 h-4" /> },
          {
            id: 'notifications',
            label: t.menuNotifications,
            icon: <Bell className="w-4 h-4" />,
            badge: unreadCount > 0 ? unreadCount : undefined,
          },
          { id: 'billing', label: t.menuBilling, icon: <CreditCard className="w-4 h-4" /> },
          { id: 'admin', label: t.menuAdmin, icon: <Shield className="w-4 h-4" /> },
          { id: 'settings', label: t.menuSettings, icon: <Settings className="w-4 h-4" /> },
        ],
      },
    ],
    [t, unreadCount]
  );

  const flatNavItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
  const activeNavLabel =
    flatNavItems.find((item) => item.id === activeView)?.label ?? t.menuDashboard;
  const activeTender = selectedTenderDetail?.tender ?? tenders[0] ?? null;

  const quickSearchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    const matchedViews = flatNavItems
      .filter((item) => !q || item.label.toLowerCase().includes(q))
      .slice(0, 5);
    const matchedTenders = tenders
      .filter(
        (tnd) =>
          !q ||
          tnd.title.toLowerCase().includes(q) ||
          tnd.tenderRef.toLowerCase().includes(q) ||
          tnd.procuringEntity.toLowerCase().includes(q)
      )
      .slice(0, 5);
    return { matchedViews, matchedTenders };
  }, [flatNavItems, tenders, globalQuery]);

  if (route === 'landing') {
    return (
      <LandingPage
        language={language}
        onToggleLanguage={() => handleSwitchLanguage(language === 'en' ? 'bn' : 'en')}
        onLaunchDemo={handleLaunchDemo}
        onOpenAuth={(mode) => {
          setAuthMode(mode);
          setRoute('auth');
        }}
        demoLoading={demoLoading}
      />
    );
  }

  if (route === 'auth') {
    return (
      <AuthScreen
        initialMode={authMode}
        onBack={() => setRoute('landing')}
        onAuthenticated={loadWorkspaceData}
        onDemoLogin={handleLaunchDemo}
        demoLoading={demoLoading}
      />
    );
  }

  if (route === 'onboarding' && tenant) {
    return (
      <OnboardingScreen
        organizationName={tenant.name}
        initialLanguage={language}
        onComplete={async (lang) => {
          setLanguage(lang);
          await loadWorkspaceData();
        }}
      />
    );
  }

  const userInitials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'TP';

  const renderSidebarNav = (isMobile = false) => (
    <nav
      className="px-2.5 py-3 space-y-5 overflow-y-auto tp-scroll flex-1"
      aria-label="Workspace navigation"
    >
      {navGroups.map((group) => (
        <div key={group.groupLabel}>
          {(!sidebarCollapsed || isMobile) && (
            <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/40">
              {group.groupLabel}
            </p>
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={sidebarCollapsed && !isMobile ? item.label : undefined}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveView(item.id);
                    if (isMobile) setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center ${
                    sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-2.5'
                  } py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#D95D16] text-white font-semibold shadow-xs'
                      : 'text-[#FAF9F6]/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    {(!sidebarCollapsed || isMobile) && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </span>
                  {(!sidebarCollapsed || isMobile) && item.badge !== undefined && (
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#D95D16]/25 text-[#FDBA74]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0B192C] flex">
      {/* Desktop Collapsible Dark Navy Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 bg-[#0B192C] text-[#FAF9F6] flex-col justify-between border-r border-white/10 no-print transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div
            className={`px-4 py-4 border-b border-white/10 flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'justify-between'
            } gap-2`}
          >
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <span className="font-display text-base font-bold tracking-tight text-white block truncate">
                  {t.brand}
                </span>
                {tenant && (
                  <p className="text-[11px] text-[#FAF9F6]/55 mt-0.5 truncate">{tenant.name}</p>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {renderSidebarNav(false)}
        </div>

        <div className="p-3 border-t border-white/10 space-y-2.5 text-xs">
          {tenant && !sidebarCollapsed && (
            <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-white/60">{t.aiCredits}</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {tenant.aiCreditsUsed}/{tenant.aiCreditsLimit}
                </span>
              </div>
              <ProgressBar
                value={tenant.aiCreditsUsed}
                max={Math.max(1, tenant.aiCreditsLimit)}
                label="AI credits usage"
                tone="accent"
              />
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            aria-label={t.signOut}
            title={sidebarCollapsed ? t.signOut : undefined}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'gap-2 px-3'
            } py-2 text-[#FAF9F6]/75 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{t.signOut}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#0B192C] text-white flex flex-col justify-between overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
              <div className="min-w-0">
                <span className="font-display text-base font-bold">{t.brand}</span>
                {tenant && (
                  <p className="text-[11px] text-white/55 truncate">{tenant.name}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav(true)}
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white/80 hover:text-white rounded-lg hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.signOut}</span>
              </button>
            </div>
          </div>
          <div
            className="flex-1 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-[#0B192C]/10 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-[#0B192C]/15 shrink-0 hover:bg-[#FAF9F6]"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Breadcrumbs */}
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-[#0B192C]/55 shrink-0">
              <span className="font-medium text-[#0B192C]/75 truncate max-w-[140px]">
                {tenant?.name || t.brand}
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold text-[#0B192C]">{activeNavLabel}</span>
            </div>

            {/* Global Quick Search */}
            <div ref={searchWrapRef} className="relative flex-1 max-w-[260px] hidden lg:block">
              <Search className="w-3.5 h-3.5 text-[#0B192C]/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Quick search tenders and workspace views"
                value={globalQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Jump to tender or module... (Ctrl+K)"
                className="w-full h-8 pl-8 pr-3 text-xs bg-[#FAF9F6] border border-[#0B192C]/12 rounded-lg placeholder:text-[#0B192C]/45 focus:outline-none focus:bg-white focus:border-[#D95D16]"
              />

              {searchOpen && (
                <div className="absolute left-0 right-0 sm:w-[340px] mt-1.5 bg-white border border-[#0B192C]/15 rounded-xl shadow-xl overflow-hidden z-40">
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#0B192C]/10">
                    {quickSearchResults.matchedTenders.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#0B192C]/45">
                          Tender Packages
                        </p>
                        {quickSearchResults.matchedTenders.map((tnd) => (
                          <button
                            key={tnd.id}
                            type="button"
                            onClick={() => handleSelectTender(tnd.id, 'analysis')}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#FAF9F6] text-xs cursor-pointer"
                          >
                            <p className="font-semibold text-[#0B192C] truncate">{tnd.title}</p>
                            <p className="text-[11px] font-mono text-[#0B192C]/55 truncate">
                              {tnd.tenderRef} · {tnd.district}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                    {quickSearchResults.matchedViews.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#0B192C]/45">
                          Workspace Modules
                        </p>
                        {quickSearchResults.matchedViews.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveView(item.id);
                              setSearchOpen(false);
                              setGlobalQuery('');
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FAF9F6] text-xs font-medium text-[#0B192C] cursor-pointer"
                          >
                            <span className="text-[#D95D16]">{item.icon}</span>
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {quickSearchResults.matchedTenders.length === 0 &&
                      quickSearchResults.matchedViews.length === 0 && (
                        <p className="p-4 text-xs text-[#0B192C]/55 text-center">
                          No matching tenders or workspace modules.
                        </p>
                      )}
                  </div>
                </div>
              )}
            </div>

            {/* Active Tender Switcher */}
            {tenders.length > 0 && (
              <select
                aria-label="Active tender package"
                value={selectedTenderId}
                onChange={(e) => setSelectedTenderId(e.target.value)}
                className="flex-1 min-w-0 w-full sm:w-auto sm:flex-initial sm:max-w-[260px] h-8 px-2 sm:px-2.5 text-xs font-semibold border border-[#0B192C]/15 rounded-lg bg-[#FAF9F6] truncate focus:outline-none focus:border-[#D95D16]"
              >
                {tenders.map((tnd) => (
                  <option key={tnd.id} value={tnd.id}>
                    {tnd.tenderRef} — {tnd.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {memberships.length > 1 && tenant && (
              <select
                aria-label="Switch organization workspace"
                value={tenant.id}
                onChange={async (e) => {
                  const res = await apiFetch<{ token: string }>('/api/tenants/switch', {
                    method: 'POST',
                    body: JSON.stringify({ tenantId: e.target.value }),
                  });
                  setAuthToken(res.token);
                  await loadWorkspaceData();
                }}
                className="hidden md:block h-8 px-2.5 text-xs border border-[#0B192C]/15 rounded-lg bg-white"
              >
                {memberships.map((m) => (
                  <option key={m.tenantId} value={m.tenantId}>
                    {m.tenantName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => handleSwitchLanguage(language === 'en' ? 'bn' : 'en')}
              aria-label="Switch interface language"
              className="inline-flex items-center gap-1.5 h-8 px-2 sm:px-2.5 text-xs font-medium border border-[#0B192C]/15 rounded-lg hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="hidden sm:block w-3.5 h-3.5 text-[#0B192C]/70" />
              <span>{t.langToggle}</span>
            </button>

            {/* Notifications Popover */}
            <div ref={notifWrapRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
                aria-label="Open notifications"
                aria-expanded={notifOpen}
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#0B192C]/15 hover:bg-[#FAF9F6] cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-[#0B192C]/75" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded bg-[#D95D16] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white border border-[#0B192C]/15 rounded-xl shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-2.5 border-b border-[#0B192C]/10 flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#0B192C]">
                      Alerts & Deadlines ({unreadCount} unread)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setActiveView('notifications');
                      }}
                      className="text-[11px] font-semibold text-[#D95D16] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#0B192C]/10">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#0B192C]/60 text-center">
                        No alerts in workspace queue.
                      </p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div key={n.id} className="p-3 text-xs space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={
                                n.read
                                  ? 'text-[#0B192C]/70 font-medium'
                                  : 'text-[#0B192C] font-semibold'
                              }
                            >
                              {n.title}
                            </p>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => handleMarkNotifRead(n.id)}
                                className="text-[10px] font-semibold text-[#D95D16] shrink-0 cursor-pointer"
                              >
                                Read
                              </button>
                            )}
                          </div>
                          <p className="text-[#0B192C]/60 line-clamp-2">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Account Menu */}
            {user && (
              <div ref={userMenuWrapRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  aria-label="Open account menu"
                  aria-expanded={userMenuOpen}
                  className="inline-flex items-center gap-2 h-8 pl-1.5 pr-2.5 rounded-lg border border-[#0B192C]/15 hover:bg-[#FAF9F6] cursor-pointer"
                >
                  <span className="w-5 h-5 rounded bg-[#0B192C] text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                    {userInitials}
                  </span>
                  <span className="hidden sm:inline text-xs font-medium text-[#0B192C] max-w-[110px] truncate">
                    {user.fullName}
                  </span>
                  <ChevronDown className="w-3 h-3 text-[#0B192C]/50 hidden sm:inline" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-60 bg-white border border-[#0B192C]/15 rounded-xl shadow-xl overflow-hidden z-40">
                    <div className="px-4 py-3 border-b border-[#0B192C]/10 bg-[#FAF9F6]">
                      <p className="text-xs font-semibold text-[#0B192C] truncate">
                        {user.fullName}
                      </p>
                      <p className="text-[11px] text-[#0B192C]/60 truncate">{user.email}</p>
                      <p className="text-[10px] font-mono font-semibold text-[#D95D16] mt-1">
                        Role: {role} · {tenant?.plan}
                      </p>
                    </div>
                    <div className="p-1.5 space-y-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveView('settings');
                          setUserMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#FAF9F6] text-[#0B192C] cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#0B192C]/60" />
                        <span>{t.menuSettings}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveView('billing');
                          setUserMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#FAF9F6] text-[#0B192C] cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-[#0B192C]/60" />
                        <span>{t.menuBilling}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#B91C1C]/8 text-[#B91C1C] cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t.signOut}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto min-w-0">
          <ViewTransitionShell viewKey={`${activeView}-${activeTender?.id ?? 'none'}`}>
            {activeView === 'dashboard' && tenant && (
              <DashboardView
                language={language}
                tenant={tenant}
                tenders={tenders}
                documents={documents}
                notifications={notifications}
                onSelectTender={(id, tab) => handleSelectTender(id, tab)}
                onNavigate={(view) => setActiveView(view)}
              />
            )}

            {activeView === 'tenders' && (
              <TendersDiscoveryView
                tenders={tenders}
                onRefresh={loadWorkspaceData}
                onOpenTender={(id, tab) => handleSelectTender(id, tab || 'tender-detail')}
              />
            )}

            {activeView === 'tender-detail' && activeTender && selectedTenderDetail && (
              <TenderDetailView
                tender={activeTender}
                requirements={selectedTenderDetail.requirements}
                tasks={selectedTenderDetail.tasks}
                notes={selectedTenderDetail.notes}
                onRefreshDetail={() => loadTenderDetail(activeTender.id)}
                onNavigateTab={(tab) => setActiveView(tab)}
              />
            )}

            {activeView === 'analysis' && activeTender && selectedTenderDetail && (
              <DocumentAnalysisView
                tender={activeTender}
                files={selectedTenderDetail.files}
                requirements={selectedTenderDetail.requirements}
                onRefresh={() => loadTenderDetail(activeTender.id)}
                onNavigateTab={(tab) => setActiveView(tab)}
              />
            )}

            {activeView === 'compliance' && activeTender && selectedTenderDetail && (
              <ComplianceView
                language={language}
                tender={activeTender}
                profiles={profiles}
                activeProfileId={activeProfileId}
                onSelectProfile={setActiveProfileId}
                compliance={selectedTenderDetail.compliance}
                onRefresh={() => loadTenderDetail(activeTender.id)}
              />
            )}

            {activeView === 'company-profile' && (
              <CompanyProfileView
                profiles={profiles}
                activeProfileId={activeProfileId}
                onSelectProfile={setActiveProfileId}
                onRefresh={loadWorkspaceData}
                onOpenVault={() => setActiveView('documents')}
              />
            )}

            {activeView === 'documents' && (
              <DocumentVaultView
                profiles={profiles}
                documents={documents}
                onRefresh={loadWorkspaceData}
              />
            )}

            {activeView === 'boq' && activeTender && <BOQCalculatorView tender={activeTender} />}

            {activeView === 'bid-workspace' && activeTender && (
              <BidWorkspaceView
                language={language}
                tender={activeTender}
                profiles={profiles}
                activeProfileId={activeProfileId}
                onSelectProfile={setActiveProfileId}
              />
            )}

            {activeView === 'report' && activeTender && <TenderReportView tender={activeTender} />}

            {activeView === 'team' && <TeamManagementView />}

            {activeView === 'notifications' && (
              <NotificationsView notifications={notifications} onRefresh={loadWorkspaceData} />
            )}

            {activeView === 'billing' && tenant && (
              <BillingView tenant={tenant} onRefresh={loadWorkspaceData} />
            )}

            {activeView === 'admin' && <AdminAuditView />}

            {activeView === 'settings' && user && (
              <SettingsView
                user={user}
                language={language}
                onChangeLanguage={handleSwitchLanguage}
                onRefreshUser={loadWorkspaceData}
              />
            )}
          </ViewTransitionShell>
        </main>
      </div>
    </div>
  );
}
