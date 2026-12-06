import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Home,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { DashboardData, GuardStatus } from '../types';
import { sepoliaAddressUrl, truncateAddress, validateEnsName } from '../utils/formatters';
import { TempleCornerFiligree } from './TempleOrnament';

interface SanctumHeaderProps {
  ensInput: string;
  onEnsInputChange: (value: string) => void;
  onResolve: (ensName: string) => void;
  onGoHome: () => void;
  data: DashboardData | null;
  isLoading: boolean;
}

function StatusSeal({ status }: { status: GuardStatus }) {
  if (status === 'ACTIVE') {
    return (
      <div
        data-testid="status-seal"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#14B8A6]/60 bg-[#14B8A6]/12 text-[#2DD4BF] font-mono text-[11px] font-semibold tracking-wider whitespace-nowrap shrink-0"
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>ACTIVE</span>
      </div>
    );
  }
  if (status === 'PAUSED') {
    return (
      <div
        data-testid="status-seal"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-amber-500/60 bg-amber-500/12 text-amber-300 font-mono text-[11px] font-semibold tracking-wider whitespace-nowrap shrink-0"
      >
        <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>PAUSED</span>
      </div>
    );
  }
  return (
    <div
      data-testid="status-seal"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-red-500/65 bg-red-500/15 text-red-300 font-mono text-[11px] font-semibold tracking-wider whitespace-nowrap shrink-0"
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>ALERT</span>
    </div>
  );
}

export function SanctumHeader({
  ensInput,
  onEnsInputChange,
  onResolve,
  onGoHome,
  data,
  isLoading,
}: SanctumHeaderProps) {
  const [copied, setCopied] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateEnsName(ensInput);
    if (!check.valid) {
      setValidationError(check.error ?? 'Invalid ENS name.');
      return;
    }
    setValidationError(null);
    onResolve(check.normalized);
  };

  const handleCopyAddress = async () => {
    if (!data?.activeVaultAddress) return;
    try {
      await navigator.clipboard.writeText(data.activeVaultAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <header className="relative rounded-sm border border-[#D4AF37]/30 bg-[#16130F] p-5 sm:p-6 font-mono">
      <TempleCornerFiligree />
      <h1 className="sr-only">OSIRIS Treasury Governance Dashboard</h1>

      {/* Top Controls Row: Home Icon Button + Status Seal */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#D4AF37]/20">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Home"
          title="Back to Home"
          className="inline-flex items-center justify-center rounded-sm border border-[#D4AF37]/40 bg-[#0B0A08] p-2 text-[#D4AF37] hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0B0A08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] transition-colors shrink-0 cursor-pointer"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center shrink-0">
          {data ? (
            <StatusSeal status={data.status} />
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-sm border border-[#D4AF37]/30 bg-[#0B0A08] text-[#B4A890] font-mono text-[11px] whitespace-nowrap">
              <span>RESOLVING</span>
            </div>
          )}
        </div>
      </div>

      {/* ENS Resolver Bar */}
      <div className="pt-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label
              htmlFor="guard-ens-input"
              className="block text-[11px] font-medium text-[#D4AF37] mb-1.5"
            >
              Guard ENS Name
            </label>
            <input
              id="guard-ens-input"
              type="text"
              value={ensInput}
              onChange={(e) => {
                onEnsInputChange(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="guard.osiris.eth"
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              className="w-full rounded-sm border border-[#D4AF37]/35 bg-[#0B0A08] px-3 py-2 font-mono text-xs text-[#F5EFE0] placeholder:text-[#786E5C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus:border-[#D4AF37] transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B0A08] hover:bg-[#E2C25B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5EFE0] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isLoading ? 'Resolving...' : 'Resolve & Refresh'}</span>
          </button>
        </form>

        {validationError && (
          <p role="alert" className="mt-2 text-[11px] text-red-400 font-medium">
            {validationError}
          </p>
        )}
      </div>

      {/* Resolved Active Vault Readout */}
      {data && (
        <div className="mt-4 pt-3.5 pb-1 border-t border-[#D4AF37]/20 space-y-1.5 text-[11px]">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="text-[#B4A890]">Active Vault:</span>
              <span
                data-testid="active-vault-ens"
                className="font-semibold text-[#F5EFE0]"
              >
                {data.activeVaultEns}
              </span>
              <span
                className="text-[#D4AF37] tabular-nums"
                title={data.activeVaultAddress}
              >
                <span className="hidden sm:inline">{data.activeVaultAddress}</span>
                <span className="sm:hidden">{truncateAddress(data.activeVaultAddress, 8, 6)}</span>
              </span>

              <button
                type="button"
                onClick={handleCopyAddress}
                aria-label="Copy active vault address"
                className="inline-flex items-center gap-1 rounded-sm border border-[#D4AF37]/30 bg-[#0B0A08] px-2 py-0.5 text-[10px] text-[#F5EFE0] hover:border-[#D4AF37] hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[#14B8A6]" aria-hidden="true" />
                    <span className="text-[#14B8A6]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <a
                href={sepoliaAddressUrl(data.activeVaultAddress)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-[#60A5FA] hover:text-[#93C5FD] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Sepolia Etherscan</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            <div className="flex items-center gap-2 text-[#B4A890] whitespace-nowrap shrink-0">
              <span>{data.networkName}</span>
              <span aria-hidden="true" className="text-[#D4AF37]/40">·</span>
              <span className="tabular-nums">Chain {data.chainId}</span>
            </div>
          </div>

          <p className="text-[#B4A890] leading-relaxed">{data.statusReason}</p>
        </div>
      )}
    </header>
  );
}
