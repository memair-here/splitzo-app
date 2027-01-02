import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {HomeView} from './components/HomeView';
import type {ClaimResult} from './components/ScanView';
import {useExchangeRates} from './hooks/useExchangeRates';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {resolveTabCategory} from './lib/categories';
import {type CurrencyCode, DEFAULT_CURRENCY} from './lib/currencies';
import {
  type AppTheme,
  clearAllSplitzoData,
  loadCurrency,
  loadHostProfile,
  loadTabs,
  loadTheme,
  saveCurrency,
  saveHostProfile,
  saveTabs,
  saveTheme,
} from './lib/storage';
import {
  type AppView,
  type HostProfile,
  type SplitzoQRPayload,
  type SplitzoTab,
  pickRandomClaimBadge,
} from './types/tab';

const CreateView = lazy(() =>
  import('./components/CreateView').then((m) => ({default: m.CreateView}))
);
const HostQRView = lazy(() =>
  import('./components/HostQRView').then((m) => ({default: m.HostQRView}))
);
const ScanView = lazy(() =>
  import('./components/ScanView').then((m) => ({default: m.ScanView}))
);
const SideMenuDrawer = lazy(() =>
  import('./components/SideMenuDrawer').then((m) => ({default: m.SideMenuDrawer}))
);

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [tabs, setTabs] = useState<SplitzoTab[]>(() => loadTabs());
  const [currency, setCurrency] = useState<CurrencyCode>(() => loadCurrency());
  const [theme, setTheme] = useState<AppTheme>(() => loadTheme());
  const [hostProfile, setHostProfile] = useState<HostProfile>(() => loadHostProfile());
  const [activeQRTabId, setActiveQRTabId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const isOnline = useOnlineStatus();
  const fx = useExchangeRates(isOnline);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#09090B' : '#F4F4F5');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
  }, [view]);

  const unsettledHostTabs = useMemo(
    () => tabs.filter((t) => t.role === 'host' && t.status === 'pending'),
    [tabs]
  );

  const hasAnyHostTabs = useMemo(
    () => tabs.some((t) => t.role === 'host'),
    [tabs]
  );

  const activeQRTab = useMemo(() => {
    if (activeQRTabId) {
      const match = tabs.find((t) => t.id === activeQRTabId);
      if (match) return match;
    }
    return unsettledHostTabs[0] ?? null;
  }, [tabs, activeQRTabId, unsettledHostTabs]);

  const pendingCount = useMemo(
    () => tabs.filter((t) => t.status === 'pending').length,
    [tabs]
  );

  const handleSetTheme = useCallback((next: AppTheme) => {
    setTheme(next);
  }, []);

  const handleOpenMenu = useCallback(() => {
    setMenuOpen(true);
  }, []);

  const handleCurrencyChange = useCallback((code: CurrencyCode) => {
    setCurrency(code);
    saveCurrency(code);
  }, []);

  const handleUpdateHostProfile = useCallback((profile: HostProfile) => {
    setHostProfile(profile);
    saveHostProfile(profile);
  }, []);

  const handleClearAllData = useCallback(() => {
    clearAllSplitzoData();
    tabsRef.current = [];
    setTabs([]);
    setHostProfile({name: '', raastId: ''});
    setCurrency(DEFAULT_CURRENCY);
    setActiveQRTabId(null);
    setView('home');
  }, []);

  const handleOpenCreate = useCallback(() => {
    setView('create');
  }, []);

  const handleCreateTab = useCallback((newTab: SplitzoTab) => {
    setTabs((prev) => {
      const next = [newTab, ...prev];
      saveTabs(next);
      return next;
    });
    setCurrency(newTab.c);
    saveCurrency(newTab.c);
    setActiveQRTabId(newTab.id);
    setView('host-qr');
  }, []);

  const handleClaimTab = useCallback((payload: SplitzoQRPayload): ClaimResult => {
    const existingHost = tabsRef.current.find(
      (t) => t.id === payload.id && t.role === 'host'
    );
    const guestId = existingHost ? `${payload.id}_c` : payload.id;
    const existingGuest = tabsRef.current.find(
      (t) => t.id === guestId && t.role === 'guest'
    );
    if (existingGuest) {
      return {tab: existingGuest, alreadyClaimed: true};
    }

    const resolvedCategory = resolveTabCategory(payload.k, payload.t, payload.pn);
    const claimedTab: SplitzoTab = {
      ...payload,
      id: guestId,
      k: resolvedCategory,
      role: 'guest',
      status: 'pending',
      claimBadge: pickRandomClaimBadge(resolvedCategory),
      ...(payload.pn ? {place: {name: payload.pn}} : {}),
    };

    const next = [claimedTab, ...tabsRef.current];
    tabsRef.current = next;
    saveTabs(next);
    setTabs(next);

    return {tab: claimedTab, alreadyClaimed: false};
  }, []);

  const handleUpdateClaimedShare = useCallback(
    (tabId: string, participantName: string, amount: number) => {
      const safeAmount = Math.max(0, Math.round(amount));
      const next = tabsRef.current.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              s: safeAmount,
              claimedAs: participantName.trim().slice(0, 20),
            }
          : tab
      );
      tabsRef.current = next;
      saveTabs(next);
      setTabs(next);
    },
    []
  );

  const handleToggleSettled = useCallback((id: string) => {
    setTabs((prev) => {
      const next = prev.map((tab) => {
        if (tab.id !== id) return tab;
        const isSettling = tab.status === 'pending';
        return {
          ...tab,
          status: isSettling ? ('settled' as const) : ('pending' as const),
          settledAt: isSettling ? Math.floor(Date.now() / 1000) : undefined,
        };
      });
      saveTabs(next);
      return next;
    });
  }, []);

  const handleDeleteTab = useCallback((id: string) => {
    setTabs((prev) => {
      const next = prev.filter((tab) => tab.id !== id);
      saveTabs(next);
      return next;
    });
    setActiveQRTabId((current) => (current === id ? null : current));
  }, []);

  const handleOpenHostQR = useCallback((tab: SplitzoTab) => {
    setActiveQRTabId(tab.id);
    setView('host-qr');
  }, []);

  const handleSelectQRTab = useCallback((id: string) => {
    setActiveQRTabId(id);
  }, []);

  const handleNavigate = useCallback(
    (nextView: AppView) => {
      if (nextView === 'host-qr') {
        const currentIsPendingHost =
          activeQRTabId !== null &&
          unsettledHostTabs.some((t) => t.id === activeQRTabId);
        if (!currentIsPendingHost) {
          setActiveQRTabId(unsettledHostTabs[0]?.id ?? null);
        }
      }
      setView(nextView);
    },
    [activeQRTabId, unsettledHostTabs]
  );

  return (
    <div className="min-h-dvh bg-zinc-100 text-zinc-900 dark:bg-[#09090B] dark:text-zinc-50">
      <BottomNav
        activeView={view}
        onNavigate={handleNavigate}
        hasActiveQR={unsettledHostTabs.length > 0}
        isOnline={isOnline}
        pendingCount={pendingCount}
        onOpenMenu={handleOpenMenu}
      />

      <main className="min-h-dvh lg:pl-64">
        {view === 'home' && (
          <HomeView
            tabs={tabs}
            currency={currency}
            isOnline={isOnline}
            rates={fx.rates}
            ratesSource={fx.source}
            onCurrencyChange={handleCurrencyChange}
            onOpenMenu={handleOpenMenu}
            onCreateNew={handleOpenCreate}
            onOpenScan={() => setView('scan')}
            onOpenHostQR={handleOpenHostQR}
            onToggleSettled={handleToggleSettled}
            onDeleteTab={handleDeleteTab}
          />
        )}

        <Suspense fallback={null}>
          {view === 'create' && (
            <CreateView
              hostProfile={hostProfile}
              currency={currency}
              onCurrencyChange={handleCurrencyChange}
              onUpdateHostProfile={handleUpdateHostProfile}
              onCreateTab={handleCreateTab}
              onBack={() => setView('home')}
              onOpenMenu={handleOpenMenu}
            />
          )}

          {view === 'host-qr' && (
            <HostQRView
              tab={activeQRTab}
              pendingTabs={unsettledHostTabs}
              hasAnyHostTabs={hasAnyHostTabs}
              activeCurrency={currency}
              rates={fx.rates}
              onSelectTab={handleSelectQRTab}
              onBack={() => setView('home')}
              onCreateNew={() => handleOpenCreate()}
              onToggleSettled={handleToggleSettled}
              onOpenMenu={handleOpenMenu}
            />
          )}

          {view === 'scan' && (
            <ScanView
              onClaimTab={handleClaimTab}
              onUpdateClaimedShare={handleUpdateClaimedShare}
              onBack={() => setView('home')}
              onViewTabs={() => setView('home')}
              onOpenMenu={handleOpenMenu}
            />
          )}
        </Suspense>
      </main>

      {menuOpen && (
        <Suspense fallback={null}>
          <SideMenuDrawer
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            hostProfile={hostProfile}
            onSaveProfile={handleUpdateHostProfile}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            rates={fx.rates}
            ratesSource={fx.source}
            ratesRefreshing={fx.refreshing}
            onRefreshRates={fx.refresh}
            theme={theme}
            onSetTheme={handleSetTheme}
            tabCount={tabs.length}
            onClearAllData={handleClearAllData}
          />
        </Suspense>
      )}
    </div>
  );
}
