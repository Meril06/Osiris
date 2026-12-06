import type { DashboardData } from './types';

/**
 * Live data only (M7): the read-only Osiris backend (dashboard/server/api.ts, `npm run dashboard:api` at the repo
 * root) reads ENS + Sepolia and serves /api/dashboard; Vite proxies /api to it. The RPC URL and every key stay on the
 * backend, never in this browser bundle.
 */
export class EnsResolutionError extends Error {
  readonly ensName: string;

  constructor(ensName: string, message: string) {
    super(message);
    this.name = 'EnsResolutionError';
    this.ensName = ensName;
  }
}

export async function fetchDashboardData(guardEns: string): Promise<DashboardData> {
  const normalized = guardEns.trim().toLowerCase() || 'guard.osiris.eth';

  let res: Response;
  try {
    res = await fetch(`/api/dashboard?guard=${encodeURIComponent(normalized)}`, { cache: 'no-store' });
  } catch {
    throw new EnsResolutionError(normalized, 'Osiris API unreachable. Start it from the repo root: npm run dashboard:api');
  }
  const body = (await res.json().catch(() => null)) as (DashboardData & { error?: string }) | null;
  if (!res.ok || !body || body.error) {
    throw new EnsResolutionError(
      normalized,
      body?.error ?? (res.status === 502 || res.status === 504 ? 'Osiris API unreachable. Start it from the repo root: npm run dashboard:api' : `Osiris API error (HTTP ${res.status})`),
    );
  }
  return body;
}
