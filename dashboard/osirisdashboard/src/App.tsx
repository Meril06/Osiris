import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { fetchDashboardData } from './data';
import type { DashboardData } from './types';
import {
  DEFAULT_GUARD_ENS,
  parseGuardParam,
  resolveInitialView,
  type AppView,
} from './utils/formatters';
import { HomePage } from './components/HomePage';
import { SanctumHeader } from './components/SanctumHeader';
import { TreasuryVaultBalances } from './components/TreasuryVaultBalances';
import { MaatPolicyTablet } from './components/MaatPolicyTablet';
import { ChronicleExecutions } from './components/ChronicleExecutions';
import { ScarabIncidentReports } from './components/ScarabIncidentReports';

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading treasury sanctum data" className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-44 rounded-sm border border-[#D4AF37]/20 bg-[#16130F] p-5 animate-pulse"
          />
        ))}
      </div>
      <div className="h-64 rounded-sm border border-[#D4AF37]/20 bg-[#16130F] p-5 animate-pulse" />
      <div className="h-72 rounded-sm border border-[#D4AF37]/20 bg-[#16130F] p-5 animate-pulse" />
    </div>
  );
}

export default function App() {
  const initialView = resolveInitialView(window.location.search);
  const initialGuard = parseGuardParam(window.location.search);

  const [view, setView] = useState<AppView>(initialView);
  const [ensInput, setEnsInput] = useState(initialGuard);
  const [activeGuardEns, setActiveGuardEns] = useState(initialGuard);
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(initialView === 'dashboard');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadGuard = useCallback(async (ensName: string, syncUrl = true) => {
    setIsLoading(true);
    setErrorMessage(null);

    if (syncUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'dashboard');
      if (ensName === DEFAULT_GUARD_ENS) {
        url.searchParams.delete('guard');
      } else {
        url.searchParams.set('guard', ensName);
      }
      window.history.replaceState({}, '', url.toString());
    }

    try {
      const result = await fetchDashboardData(ensName);
      setData(result);
      setActiveGuardEns(result.guardEns);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to resolve ENS guard record on Sepolia.';
      setErrorMessage(message);
      setData(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'dashboard' && !data && !errorMessage) {
      void loadGuard(activeGuardEns, false);
    }
  }, [view, data, errorMessage, activeGuardEns, loadGuard]);

  // Live view: silent refresh every 15 s so holds, cancels, swaps and retire show up without a reload.
  useEffect(() => {
    if (view !== 'dashboard' || !data) return;
    const id = window.setInterval(() => {
      fetchDashboardData(activeGuardEns)
        .then((next) => setData(next))
        .catch(() => {
          /* keep the last good snapshot; the next tick retries */
        });
    }, 15_000);
    return () => window.clearInterval(id);
  }, [view, data, activeGuardEns]);

  useEffect(() => {
    const handlePopState = () => {
      const nextView = resolveInitialView(window.location.search);
      const nextGuard = parseGuardParam(window.location.search);
      setView(nextView);
      setEnsInput(nextGuard);
      if (nextView === 'dashboard') {
        void loadGuard(nextGuard, false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [loadGuard]);

  const handleOpenDashboard = (guardEns = DEFAULT_GUARD_ENS) => {
    const targetGuard = guardEns.trim().toLowerCase() || DEFAULT_GUARD_ENS;
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'dashboard');
    if (targetGuard === DEFAULT_GUARD_ENS) {
      url.searchParams.delete('guard');
    } else {
      url.searchParams.set('guard', targetGuard);
    }
    window.history.pushState({}, '', url.toString());

    setView('dashboard');
    setEnsInput(targetGuard);
    window.scrollTo({ top: 0, behavior: 'auto' });
    void loadGuard(targetGuard, false);
  };

  const handleGoHome = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    url.searchParams.delete('guard');
    url.searchParams.delete('autostart');
    window.history.pushState({}, '', url.toString());

    setView('home');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleResolve = (ensName: string) => {
    setEnsInput(ensName);
    void loadGuard(ensName, true);
  };

  const handleRestoreDefault = () => {
    setEnsInput(DEFAULT_GUARD_ENS);
    void loadGuard(DEFAULT_GUARD_ENS, true);
  };

  if (view === 'home') {
    return <HomePage onOpenDashboard={handleOpenDashboard} />;
  }

  return (
    <div className="min-h-screen bg-[#0B0A08] text-[#F5EFE0]">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        {/* Section 1: Sanctum Header & ENS Resolver Bar */}
        <SanctumHeader
          ensInput={ensInput}
          onEnsInputChange={setEnsInput}
          onResolve={handleResolve}
          onGoHome={handleGoHome}
          data={data}
          isLoading={isLoading}
        />

        <main className="space-y-9">
          {isLoading && !data ? (
            <DashboardSkeleton />
          ) : errorMessage ? (
            <section
              role="alert"
              className="rounded-sm border border-red-500/45 bg-[#16130F] p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between font-mono"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="h-4 w-4 text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#F5EFE0]">
                    ENS Guard Resolution Failed
                  </h2>
                  <p className="text-xs text-[#DED5C3]">{errorMessage}</p>
                  <p className="text-[11px] text-[#B4A890]">
                    Try resolving <span className="text-[#D4AF37]">guard.osiris.eth</span> and check that the backend is running (npm run dashboard:api).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRestoreDefault}
                className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-[#D4AF37]/60 bg-[#0B0A08] px-3.5 py-1.5 text-[11px] font-semibold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0B0A08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Restore {DEFAULT_GUARD_ENS}</span>
              </button>
            </section>
          ) : data ? (
            <>
              {/* Section 2: Treasury Vault Balances */}
              <TreasuryVaultBalances
                assets={data.assets}
                totalValueUsd={data.totalValueUsd}
                lastSynced={data.lastSynced}
              />

              <div aria-hidden="true" className="h-px bg-[#D4AF37]/20" />

              {/* Section 3: Ma'at Guardrail Policy Tablet */}
              <MaatPolicyTablet
                policies={data.policies}
                guardControllerAddress={data.guardControllerAddress}
              />

              <div aria-hidden="true" className="h-px bg-[#D4AF37]/20" />

              {/* Section 4: Chronicle of Executions */}
              <ChronicleExecutions executions={data.executions} />

              <div aria-hidden="true" className="h-px bg-[#D4AF37]/20" />

              {/* Section 5: Scarab Forensic Incident Reports */}
              <ScarabIncidentReports incidents={data.incidents} />
            </>
          ) : null}
        </main>

        <footer className="pt-5 pb-4 border-t border-[#D4AF37]/15 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11px] font-mono text-[#B4A890]">
          <span>OSIRIS — Autonomous Treasury Guard</span>
          <span>
            Active Guard: {activeGuardEns} · Ethereum Sepolia
          </span>
        </footer>
      </div>
    </div>
  );
}
