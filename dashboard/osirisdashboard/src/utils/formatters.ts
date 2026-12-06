import type { ChronicleExecution, VaultAsset } from '../types';

export const DEFAULT_GUARD_ENS = 'guard.osiris.eth';

export type AppView = 'home' | 'dashboard';

export function resolveInitialView(search: string): AppView {
  if (!search) return 'home';
  const params = new URLSearchParams(search);
  if (params.get('view') === 'dashboard' || params.get('autostart') === '1') {
    return 'dashboard';
  }
  const guardParam = params.get('guard');
  if (guardParam && guardParam.trim().length > 0) {
    return 'dashboard';
  }
  return 'home';
}

export function parseGuardParam(search: string, fallback = DEFAULT_GUARD_ENS): string {
  if (!search) return fallback;
  const params = new URLSearchParams(search);
  const raw = params.get('guard');
  if (!raw) return fallback;
  const trimmed = raw.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function validateEnsName(input: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = input.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Enter an ENS name such as guard.osiris.eth.' };
  }
  const ensPattern = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.eth$/;
  if (!ensPattern.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'ENS name must be a valid .eth domain or subdomain (e.g. guard.osiris.eth).',
    };
  }
  return { valid: true, normalized };
}

export function truncateAddress(address: string, head = 6, tail = 4): string {
  if (!address) return '';
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

export function sepoliaAddressUrl(address: string): string {
  return `https://sepolia.etherscan.io/address/${encodeURIComponent(address)}`;
}

export function sepoliaTxUrl(txHash: string): string {
  return `https://sepolia.etherscan.io/tx/${encodeURIComponent(txHash)}`;
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function computeTotalTreasuryUsd(assets: VaultAsset[]): number {
  return assets.reduce((sum, asset) => sum + asset.usdValue, 0);
}

export type ExecutionFilter = 'ALL' | 'EXECUTED' | 'BLOCKED';

export function filterChronicleExecutions(
  executions: ChronicleExecution[],
  filter: ExecutionFilter,
  query: string,
): ChronicleExecution[] {
  const normalizedQuery = query.trim().toLowerCase();
  return executions.filter((item) => {
    if (filter === 'EXECUTED' && item.status !== 'EXECUTED') return false;
    if (filter === 'BLOCKED' && item.status === 'EXECUTED') return false; // blocked, rejected, held, cancelled, failed
    if (!normalizedQuery) return true;
    return (
      item.action.toLowerCase().includes(normalizedQuery) ||
      item.routeSummary.toLowerCase().includes(normalizedQuery) ||
      item.amountLabel.toLowerCase().includes(normalizedQuery) ||
      item.txHash.toLowerCase().includes(normalizedQuery)
    );
  });
}
