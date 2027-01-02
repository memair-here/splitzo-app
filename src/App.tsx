import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {HomeView} from './components/HomeView';
import type {ClaimResult} from './components/ScanView';
import type {
  GuestReplyOutcome,
  HostDecisionResult,
} from './components/SettleHandshakeModal';
import {useExchangeRates} from './hooks/useExchangeRates';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {resolveTabCategory} from './lib/categories';
import {type CurrencyCode, DEFAULT_CURRENCY, formatCurrency} from './lib/currencies';
import {
  type SettleRequestPayload,
  buildSettleResponseMessage,
  extractShortApprovalCode,
  generateRequestNonce,
  generateUniqueApprovalCode,
  getBaseTabId,
  normalizeApprovalCode,
  parseSettleAll,
  parseSettleResponse,
  serializeSettleResponse,
  verifyHostProof,
} from './lib/settlement';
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
  deriveHostTabStatus,
  getTabRecipients,
  getUsedApprovalCodes,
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
    () =>
      tabs.filter(
        (t) => t.role === 'host' && (t.status === 'pending' || t.status === 'partial')
      ),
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
    () =>
      tabs.filter((t) => t.status === 'pending' || t.status === 'partial').length,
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
      originId: payload.id,
      k: resolvedCategory,
      role: 'guest',
      status: 'pending',
      settleState: 'none',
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
    const nowSec = Math.floor(Date.now() / 1000);
    setTabs((prev) => {
      const next = prev.map((tab) => {
        if (tab.id !== id) return tab;
        // Friends cannot unilaterally settle or reopen; host approval is required.
        if (tab.role === 'guest') return tab;
        const isSettling = tab.status !== 'settled';
        const nextRecipients = getTabRecipients(tab).map((rec) => ({
          ...rec,
          status: isSettling ? ('settled' as const) : ('pending' as const),
          settledAt: isSettling ? nowSec : undefined,
        }));
        return {
          ...tab,
          status: isSettling ? ('settled' as const) : ('pending' as const),
          settledAt: isSettling ? nowSec : undefined,
          recipients: nextRecipients,
        };
      });
      tabsRef.current = next;
      saveTabs(next);
      return next;
    });
  }, []);

  const handleToggleRecipient = useCallback(
    (tabId: string, recipientId: string, customCode?: string) => {
      const nowSec = Math.floor(Date.now() / 1000);
      setTabs((prev) => {
        const next = prev.map((tab) => {
          if (tab.id !== tabId || tab.role !== 'host') return tab;
          const usedCodes = new Set(getUsedApprovalCodes(tab, recipientId));
          const nextRecipients = getTabRecipients(tab).map((rec) => {
            if (rec.id !== recipientId) return rec;
            const willSettle = rec.status !== 'settled';
            if (!willSettle) {
              return {
                ...rec,
                status: 'pending' as const,
                settledAt: undefined,
                code: undefined,
                rn: undefined,
              };
            }
            const cleanCustom = customCode
              ? normalizeApprovalCode(customCode).slice(0, 4)
              : '';
            if (cleanCustom && usedCodes.has(cleanCustom)) {
              return rec;
            }
            const assignedCode =
              cleanCustom || generateUniqueApprovalCode('numeric', usedCodes);
            return {
              ...rec,
              status: 'settled' as const,
              settledAt: nowSec,
              code: assignedCode,
            };
          });
          const nextStatus = deriveHostTabStatus(nextRecipients);
          return {
            ...tab,
            recipients: nextRecipients,
            status: nextStatus,
            settledAt: nextStatus === 'settled' ? nowSec : undefined,
          };
        });
        tabsRef.current = next;
        saveTabs(next);
        return next;
      });
    },
    []
  );

  const handleRenameRecipient = useCallback(
    (tabId: string, recipientId: string, rawName: string) => {
      const cleanName = rawName.slice(0, 24);
      setTabs((prev) => {
        const next = prev.map((tab) => {
          if (tab.id !== tabId || tab.role !== 'host') return tab;
          const nextRecipients = getTabRecipients(tab).map((rec) =>
            rec.id === recipientId ? {...rec, name: cleanName} : rec
          );
          return {...tab, recipients: nextRecipients};
        });
        tabsRef.current = next;
        saveTabs(next);
        return next;
      });
    },
    []
  );

  const handleEnsureSettleRequest = useCallback(
    (tabId: string, friendName: string, forcedNonce?: string) => {
      const cleanName = friendName.trim().slice(0, 24) || 'Friend';
      const existing = tabsRef.current.find((t) => t.id === tabId && t.role === 'guest');
      const nonce =
        forcedNonce ||
        (existing?.settleState === 'requested' && existing.settleNonce
          ? existing.settleNonce
          : generateRequestNonce());
      const nowSec = Math.floor(Date.now() / 1000);
      const next = tabsRef.current.map((tab) =>
        tab.id === tabId && tab.role === 'guest' && tab.status === 'pending'
          ? {
              ...tab,
              settleState: 'requested' as const,
              settleNonce: nonce,
              settleNote: undefined,
              settleRequestedAt: nowSec,
              ...(tab.claimedAs ? {} : {claimedAs: cleanName.slice(0, 20)}),
            }
          : tab
      );
      tabsRef.current = next;
      saveTabs(next);
      setTabs(next);
      return {nonce, friendName: cleanName};
    },
    []
  );

  const handleHostDecideSettlement = useCallback(
    (
      hostTab: SplitzoTab,
      request: SettleRequestPayload,
      approved: boolean,
      note: string,
      targetRecipientId?: string,
      customCode?: string
    ): HostDecisionResult => {
      const nowSec = Math.floor(Date.now() / 1000);
      const code = serializeSettleResponse({
        act: 'sres',
        id: getBaseTabId(hostTab),
        ok: approved ? 1 : 0,
        rn: request.rn,
        h: hostTab.h,
        ...(approved && hostTab.settleSecret ? {proof: hostTab.settleSecret} : {}),
        ...(note ? {note} : {}),
        ts: nowSec,
      });

      let nextTabStatus = hostTab.status;
      let paidCount = 0;
      let totalCount = 0;
      let pendingNames: string[] = [];
      let targetFriend = request.f;
      let finalCode: string | undefined;

      if (approved) {
        const currentTab =
          tabsRef.current.find((tab) => tab.id === hostTab.id) ?? hostTab;
        const recsDraft = getTabRecipients(currentTab).map((r) => ({...r}));
        let matchIdx = targetRecipientId
          ? recsDraft.findIndex((r) => r.id === targetRecipientId)
          : -1;
        if (matchIdx === -1) {
          const reqLower = request.f.trim().toLowerCase();
          matchIdx = recsDraft.findIndex(
            (r) => r.status === 'pending' && r.name.trim().toLowerCase() === reqLower
          );
        }
        if (matchIdx === -1) {
          matchIdx = recsDraft.findIndex((r) => r.status === 'pending');
        }

        const excludeId = matchIdx !== -1 ? recsDraft[matchIdx].id : targetRecipientId;
        const usedCodes = new Set(getUsedApprovalCodes(currentTab, excludeId));
        const requestedCustom = customCode
          ? normalizeApprovalCode(customCode).slice(0, 4)
          : '';
        finalCode =
          requestedCustom && !usedCodes.has(requestedCustom)
            ? requestedCustom
            : generateUniqueApprovalCode('numeric', usedCodes);

        const next = tabsRef.current.map((tab) => {
          if (tab.id !== hostTab.id) return tab;
          const prevLog = tab.approvedSettlements ?? [];
          const alreadyLogged = prevLog.some((entry) => entry.rn === request.rn);
          const nextLog = alreadyLogged
            ? prevLog.map((entry) =>
                entry.rn === request.rn ? {...entry, code: finalCode} : entry
              )
            : [
                ...prevLog,
                {
                  friend: request.f,
                  amount: request.v,
                  rn: request.rn,
                  code: finalCode,
                  at: nowSec,
                },
              ];

          const recs = getTabRecipients(tab).map((r) => ({...r}));
          let idx = targetRecipientId
            ? recs.findIndex((r) => r.id === targetRecipientId)
            : -1;
          if (idx === -1) {
            const reqLower = request.f.trim().toLowerCase();
            idx = recs.findIndex(
              (r) => r.status === 'pending' && r.name.trim().toLowerCase() === reqLower
            );
          }
          if (idx === -1) {
            idx = recs.findIndex((r) => r.status === 'pending');
          }
          if (idx !== -1) {
            const slot = recs[idx];
            const isGeneric = /^friend(\s+\d+)?$/i.test(slot.name.trim());
            const updatedName = isGeneric
              ? request.f.trim().slice(0, 24) || slot.name
              : slot.name;
            targetFriend = updatedName;
            recs[idx] = {
              ...slot,
              name: updatedName,
              status: 'settled',
              settledAt: nowSec,
              rn: request.rn,
              code: finalCode,
            };
          }

          nextTabStatus = deriveHostTabStatus(recs);
          paidCount = recs.filter((r) => r.status === 'settled').length;
          totalCount = recs.length;
          pendingNames = recs
            .filter((r) => r.status !== 'settled')
            .map((r) => r.name);

          return {
            ...tab,
            approvedSettlements: nextLog,
            recipients: recs,
            status: nextTabStatus,
            settledAt: nextTabStatus === 'settled' ? nowSec : undefined,
          };
        });
        tabsRef.current = next;
        saveTabs(next);
        setTabs(next);
      }

      const needsVerifyToken =
        approved &&
        Boolean(finalCode) &&
        (!hostTab.settleSecret ||
          normalizeApprovalCode(finalCode!) !==
            normalizeApprovalCode(hostTab.settleSecret));

      const message = buildSettleResponseMessage(
        hostTab,
        targetFriend,
        approved,
        code,
        note || undefined,
        approved ? finalCode : undefined,
        needsVerifyToken
      );
      return {
        status: approved ? 'approved' : 'declined',
        code,
        message,
        ...(approved && finalCode ? {shortCode: finalCode} : {}),
        ...(approved ? {needsVerifyToken} : {}),
        ...(note ? {note} : {}),
        nextTabStatus,
        paidCount,
        totalCount,
        pendingNames,
        targetFriend,
      };
    },
    []
  );

  const handleApplyHostReply = useCallback(
    (rawCode: string, targetTabId?: string): GuestReplyOutcome => {
      // 1. Check for host-initiated settle-all broadcast code first (no nonce needed).
      const settleAll = parseSettleAll(rawCode);
      if (settleAll) {
        const match = tabsRef.current.find(
          (t) =>
            t.role === 'guest' &&
            (!targetTabId || t.id === targetTabId) &&
            getBaseTabId(t) === settleAll.id
        );
        if (!match) {
          return {ok: false, error: 'No matching friend bill found on this phone.'};
        }
        const valid = verifyHostProof(settleAll.proof, getBaseTabId(match), match.hc);
        if (!valid) {
          return {
            ok: false,
            error: 'Could not verify host signature. Only the host can settle everyone.',
          };
        }
        const nowSec = Math.floor(Date.now() / 1000);
        const next = tabsRef.current.map((t) =>
          t.id === match.id
            ? {
                ...t,
                status: 'settled' as const,
                settledAt: nowSec,
                settleState: 'approved' as const,
                settleNote: settleAll.note,
              }
            : t
        );
        tabsRef.current = next;
        saveTabs(next);
        setTabs(next);
        return {
          ok: true,
          approved: true,
          isSettleAll: true,
          tabTitle: match.t,
          hostName: match.h,
          amountLabel: formatCurrency(match.s, match.c),
          note: settleAll.note,
        };
      }

      // 2. Check for per-friend approve/decline JSON reply.
      const res = parseSettleResponse(rawCode);
      if (res) {
        const match = tabsRef.current.find(
          (t) =>
            t.role === 'guest' &&
            (!targetTabId || t.id === targetTabId) &&
            getBaseTabId(t) === res.id
        );
        if (!match) {
          return {ok: false, error: 'No matching friend bill found on this phone.'};
        }
        if (match.settleNonce && match.settleNonce !== res.rn) {
          return {
            ok: false,
            error: 'This reply belongs to a different friend or request.',
          };
        }

        if (res.ok === 1) {
          const valid = verifyHostProof(res.proof, getBaseTabId(match), match.hc);
          if (!valid) {
            return {
              ok: false,
              error: 'Could not verify host approval. Only the host device can approve.',
            };
          }
          const nowSec = Math.floor(Date.now() / 1000);
          const next = tabsRef.current.map((t) =>
            t.id === match.id
              ? {
                  ...t,
                  status: 'settled' as const,
                  settledAt: nowSec,
                  settleState: 'approved' as const,
                  settleNote: res.note,
                }
              : t
          );
          tabsRef.current = next;
          saveTabs(next);
          setTabs(next);
          return {
            ok: true,
            approved: true,
            tabTitle: match.t,
            hostName: match.h,
            amountLabel: formatCurrency(match.s, match.c),
            note: res.note,
          };
        }

        // Host declined: keep tab strictly pending!
        const next = tabsRef.current.map((t) =>
          t.id === match.id
            ? {
                ...t,
                status: 'pending' as const,
                settledAt: undefined,
                settleState: 'declined' as const,
                settleNote: res.note,
              }
            : t
        );
        tabsRef.current = next;
        saveTabs(next);
        setTabs(next);
        return {
          ok: true,
          approved: false,
          tabTitle: match.t,
          hostName: match.h,
          amountLabel: formatCurrency(match.s, match.c),
          note: res.note,
        };
      }

      // 3. Short custom/generated host approval code (e.g. "4829", "CHAI", "K7M 4P9").
      const shortCode = extractShortApprovalCode(rawCode);
      if (!shortCode) {
        return {ok: false, error: 'Enter the approval code from your host or scan their QR.'};
      }

      const candidates = tabsRef.current.filter((t) => {
        if (t.role !== 'guest') return false;
        if (targetTabId) return t.id === targetTabId;
        return t.status !== 'settled';
      });
      if (candidates.length === 0) {
        return {ok: false, error: 'No pending friend bill found on this phone.'};
      }

      const matched = candidates.find(
        (t) => Boolean(t.hc) && verifyHostProof(shortCode, getBaseTabId(t), t.hc)
      );
      if (!matched) {
        return {
          ok: false,
          error: 'Wrong approval code. Double-check with the host.',
        };
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const next = tabsRef.current.map((t) =>
        t.id === matched.id
          ? {
              ...t,
              status: 'settled' as const,
              settledAt: nowSec,
              settleState: 'approved' as const,
              settleNote: undefined,
            }
          : t
      );
      tabsRef.current = next;
      saveTabs(next);
      setTabs(next);
      return {
        ok: true,
        approved: true,
        tabTitle: matched.t,
        hostName: matched.h,
        amountLabel: formatCurrency(matched.s, matched.c),
      };
    },
    []
  );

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
            profileName={hostProfile.name}
            onCurrencyChange={handleCurrencyChange}
            onOpenMenu={handleOpenMenu}
            onCreateNew={handleOpenCreate}
            onOpenScan={() => setView('scan')}
            onOpenHostQR={handleOpenHostQR}
            onToggleSettled={handleToggleSettled}
            onToggleRecipient={handleToggleRecipient}
            onRenameRecipient={handleRenameRecipient}
            onEnsureSettleRequest={handleEnsureSettleRequest}
            onApplyHostReply={handleApplyHostReply}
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
              tabs={tabs}
              onClaimTab={handleClaimTab}
              onUpdateClaimedShare={handleUpdateClaimedShare}
              onHostDecideSettlement={handleHostDecideSettlement}
              onApplyHostReply={handleApplyHostReply}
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
