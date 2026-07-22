import React, { useEffect, useCallback, useState } from 'react';
import { AppProvider } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import { useStore } from './store';
import { isCloudConfigured } from './lib/supabase/client';
import { fetchCurrentProfile, onAuthStateChange } from './lib/supabase/authService';
import { LoginScreen } from './components/auth/LoginScreen';
import { TermsGateModal } from './components/legal/TermsGateModal';
import { WelcomeModal } from './components/modals/WelcomeModal';
import { ProjectSaveConflictModal } from './components/modals/ProjectSaveConflictModal';
import { Header } from './components/layout/Header';
import { SessionRecoveryBanner, StorageStatusBanner, ProjectAreaBar } from './components/layout/Navigation';
import { PWAUpdateBanner } from './components/layout/PWAUpdateBanner';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Sidebar } from './components/layout/Sidebar';
import { WorkflowChrome } from './components/layout/WorkflowChrome';
import { GlobalSettings } from './components/GlobalSettings';
import { GlobalSearch } from './components/shared/GlobalSearch';
import { SetupStep } from './components/tabs/SetupStep';
import { PaintingSystemsStep } from './components/tabs/PaintingSystemsStep';
import { PaintingHub } from './components/tabs/PaintingHub';
import { GettingStartedWizard } from './components/shared/GettingStartedWizard';
import { OrganizationsPanel } from './components/settings/OrganizationsPanel';
import { acceptOrgInvite } from './lib/supabase/orgService';
import { InsulationTab } from './components/tabs/InsulationTab';
import { ResourcesTab } from './components/tabs/ResourcesTab';
import { AdditionalTab } from './components/tabs/AdditionalTab';
import { SummaryTab } from './components/tabs/SummaryTab';
import { LibraryTab } from './components/tabs/LibraryTab';
import { TeamTab } from './components/tabs/TeamTab';
import { PreferencesTab } from './components/tabs/PreferencesTab';
import { ProgressTab } from './components/tabs/ProgressTab';
import { HRHub } from './components/hr/HRHub';
import { ProjectDashboard } from './components/dashboard/ProjectDashboard';
import { ScaffoldTab } from './components/tabs/ScaffoldTab';
import { ActivityLogTab } from './components/tabs/ActivityLogTab';
import type { TabId } from './types';

function TabContent() {
  const { activeTab } = useStore();
  switch (activeTab) {
    case 'setup':        return <SetupStep />;
    case 'dashboard':    return <ProjectDashboard />;
    case 'painting':     return <PaintingHub />;
    case 'systems':      return <PaintingSystemsStep />;
    case 'insulation':   return <InsulationTab />;
    case 'resources':    return <ResourcesTab />;
    case 'additional':   return <AdditionalTab />;
    case 'scaffolding':  return <ScaffoldTab />;
    case 'summary':      return <SummaryTab />;
    case 'library':      return <LibraryTab />;
    case 'team':         return <TeamTab />;
    case 'hr':           return <HRHub />;
    case 'activity':     return <ActivityLogTab />;
    case 'org':          return <OrganizationsPanel />;
    case 'preferences':  return <PreferencesTab />;
    case 'progress':     return <ProgressTab />;
    default:             return <SetupStep />;
  }
}

function AppInner() {
  const {
    currentUser, activeTab, setTab, takeSnapshot, can, showWelcome, bootstrapPersistence, loginCloud, logout,
    hasAcceptedCurrentLegal, acceptLegalDocs, legalCheckPending,
  } = useStore();
  const [acceptingLegal, setAcceptingLegal] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [inviteBanner, setInviteBanner] = useState<{ status: 'pending' | 'ok' | 'error'; message?: string } | null>(null);

  // Accepts an org invite carried as ?invite=<token> in the URL (see
  // OrganizationsPanel / orgService.acceptOrgInvite + the invite-org-member
  // edge function). Runs once the person is actually signed in, since
  // accept_org_invite() needs their auth.uid(). Strips the param afterward
  // so refreshing/sharing the URL doesn't re-trigger it.
  useEffect(() => {
    if (!currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('invite');
    if (!token) return;
    setInviteBanner({ status: 'pending' });
    acceptOrgInvite(token)
      .then(() => setInviteBanner({ status: 'ok', message: "You've joined the organization." }))
      .catch((e: any) => setInviteBanner({ status: 'error', message: e?.message ?? 'Could not accept this invite.' }))
      .finally(() => {
        params.delete('invite');
        const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
        window.history.replaceState({}, '', next);
      });
  }, [currentUser]);

  // Runs once on mount: migrates any pre-Phase-0 localStorage data into
  // IndexedDB, then hydrates the project library and snapshot history.
  useEffect(() => {
    bootstrapPersistence();
  }, [bootstrapPersistence]);

  // Cloud auth bootstrap (Phase 1). No-ops entirely in demo/local mode.
  // On mount, checks for an existing Supabase session (e.g. after a magic
  // link or OAuth redirect) and subscribes to future sign-in/sign-out events.
  useEffect(() => {
    if (!isCloudConfigured()) return;
    let cancelled = false;
    fetchCurrentProfile().then(profile => {
      if (!cancelled && profile) loginCloud(profile);
    });
    const unsubscribe = onAuthStateChange((profile) => {
      if (profile) loginCloud(profile);
      else logout();
    });
    return () => { cancelled = true; unsubscribe(); };
  }, [loginCloud, logout]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!currentUser) return;
    const isMac = navigator.platform.toLowerCase().includes('mac');
    const ctrl = isMac ? e.metaKey : e.ctrlKey;
    const tag = (e.target as HTMLElement).tagName;
    const inField = ['INPUT','TEXTAREA','SELECT'].includes(tag);

    if (ctrl && e.key === 's') {
      e.preventDefault();
      if (can('manageSnapshots')) {
        takeSnapshot(`Auto ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`);
      }
    }
    if (ctrl && e.key === 'p') { e.preventDefault(); setTab('summary'); }
    if (ctrl && e.key === 'k') { e.preventDefault(); setSearchOpen(true); }
    if (!ctrl && !e.altKey && !e.shiftKey && !inField) {
      const tabs: TabId[] = ['dashboard','systems','additional','scaffolding','summary','progress','library','team','org','hr','activity','preferences'];
      const idx = parseInt(e.key) - 1;
      if (idx >= 0 && idx < tabs.length) setTab(tabs[idx]);
    }
  }, [currentUser, can, takeSnapshot, setTab]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!currentUser) return <LoginScreen />;

  // Beta requirement: block access until the current Terms/Privacy versions
  // are accepted. legalCheckPending covers the brief window right after a
  // cloud login while we ask the server whether this account already
  // accepted (avoids a flash of the gate for returning users).
  if (!legalCheckPending && !hasAcceptedCurrentLegal()) {
    return (
      <TermsGateModal
        submitting={acceptingLegal}
        onAccept={async () => {
          setAcceptingLegal(true);
          await acceptLegalDocs();
          setAcceptingLegal(false);
        }}
      />
    );
  }

  return (
    <div className="h-screen flex overflow-hidden" style={{ backgroundColor: 'var(--color-bg, #f9fafb)' }}>
      {showWelcome && <WelcomeModal />}
      <ProjectSaveConflictModal />
      <GlobalSettings />
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      <GettingStartedWizard />

      {/* Left sidebar — persistent guided-workflow nav on desktop, drawer on mobile */}
      <Sidebar mobileOpen={mobileSidebarOpen} onMobileOpenChange={setMobileSidebarOpen} />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Fixed top stack — never scrolls */}
        <div className="flex-shrink-0">
          <Header onOpenSearch={() => setSearchOpen(true)} onOpenMenu={() => setMobileSidebarOpen(true)} />
          <ProjectAreaBar />
          {inviteBanner && (
            <div className={`px-4 py-1.5 text-xs font-medium flex items-center justify-between
              ${inviteBanner.status === 'pending' ? 'bg-blue-50 text-blue-700' : inviteBanner.status === 'ok' ? 'bg-teal-50 text-teal-700' : 'bg-red-50 text-red-700'}`}>
              <span>{inviteBanner.status === 'pending' ? 'Joining organization…' : inviteBanner.message}</span>
              {inviteBanner.status !== 'pending' && (
                <button onClick={() => setInviteBanner(null)} className="opacity-60 hover:opacity-100">Dismiss</button>
              )}
            </div>
          )}
          <StorageStatusBanner />
          <SessionRecoveryBanner />
          <PWAUpdateBanner />
        </div>

        {/* Scrollable content area — each step/tab manages its own scroll.
            Bottom padding on mobile reserves room for the fixed bottom nav
            (its own height + safe-area inset for notched/gesture-bar phones). */}
        <main className="flex-1 overflow-hidden min-h-0 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0">
          <WorkflowChrome tabId={activeTab}>
            <TabContent />
          </WorkflowChrome>
        </main>

        <MobileBottomNav />
      </div>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <AppInner />
      </AppProvider>
    </ThemeProvider>
  );
}

export default App;

