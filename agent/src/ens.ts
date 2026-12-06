// AI-generated with claude-code, review pending (M2 task 2.4: live ENS policy resolution).
//
// CLAUDE.md §2.2: the agent resolves guard.<name> on EVERY action (no caching) to find the active vault and
// read the policy text records. ENS records enforce nothing on-chain; the guard and the broadcaster do.
// READ-ONLY: this module never writes ENS records and never touches a key. The owner writes records in the ENS app.
//
// Every call reads fresh from chain. All reads of one resolution are pinned to the same block, so the vault
// address and the policy always come from one consistent snapshot.

import { getAddress, isAddress, type Address, type PublicClient } from 'viem';
import { normalize } from 'viem/ens';

export const GUARD_TEXT_KEYS = ['max_trade', 'hourly_cap', 'allowed_router', 'agent-context', 'agent-endpoint[web]'] as const;
export const VAULT_TEXT_KEYS = ['status', 'flagged_recipient', 'incident_hash', 'url'] as const;

export interface GuardResolution {
  name: string;
  block: bigint;
  vault: Address | null; // ETH address (coin 60) of guard.<name>
  text: Record<(typeof GUARD_TEXT_KEYS)[number], string | null>;
  maxTradeWei: bigint | null;
  hourlyCapWei: bigint | null;
  allowedRouter: Address | null;
  problems: string[]; // missing or malformed records; non-empty means the agent must not trade
}

export interface VaultRecordResolution {
  name: string;
  block: bigint;
  address: Address | null;
  text: Record<(typeof VAULT_TEXT_KEYS)[number], string | null>;
}

/** ENS name of the guard pointer, from .env (ENS_GUARD_NAME). The only configured value. */
export function guardName(): string {
  const raw = process.env.ENS_GUARD_NAME?.trim();
  if (!raw) throw new Error('ENS_GUARD_NAME is not set in .env');
  return normalize(raw);
}

async function textAt(client: PublicClient, name: string, key: string, blockNumber: bigint): Promise<string | null> {
  const v = await client.getEnsText({ name, key, blockNumber });
  return v === null || v === undefined || v === '' ? null : v.trim();
}

function parseWei(key: string, raw: string | null, problems: string[]): bigint | null {
  if (raw === null) {
    problems.push(`${key} not set`);
    return null;
  }
  if (!/^\d+$/.test(raw)) {
    problems.push(`${key} is not an integer number of wei: "${raw}"`);
    return null;
  }
  return BigInt(raw);
}

/** Resolve guard.<name>: active vault + policy. Fresh read every call; never cached. */
export async function resolveGuard(client: PublicClient, name: string = guardName()): Promise<GuardResolution> {
  const block = await client.getBlockNumber();
  const problems: string[] = [];

  const addr = await client.getEnsAddress({ name, blockNumber: block });
  const vault = addr ? getAddress(addr) : null;
  if (!vault) problems.push('ETH address (active vault) not set');

  const entries = await Promise.all(GUARD_TEXT_KEYS.map(async (k) => [k, await textAt(client, name, k, block)] as const));
  const text = Object.fromEntries(entries) as GuardResolution['text'];

  const maxTradeWei = parseWei('max_trade', text.max_trade, problems);
  const hourlyCapWei = parseWei('hourly_cap', text.hourly_cap, problems);
  let allowedRouter: Address | null = null;
  if (text.allowed_router === null) problems.push('allowed_router not set');
  else if (!isAddress(text.allowed_router)) problems.push(`allowed_router is not an address: "${text.allowed_router}"`);
  else allowedRouter = getAddress(text.allowed_router);
  if (maxTradeWei !== null && hourlyCapWei !== null && maxTradeWei > hourlyCapWei) problems.push('max_trade is larger than hourly_cap');

  return { name, block, vault, text, maxTradeWei, hourlyCapWei, allowedRouter, problems };
}

/** Fail closed: return the policy only if every required record is present and valid. */
export function requirePolicy(r: GuardResolution): { vault: Address; maxTradeWei: bigint; hourlyCapWei: bigint; allowedRouter: Address } {
  if (r.problems.length > 0 || !r.vault || r.maxTradeWei === null || r.hourlyCapWei === null || !r.allowedRouter) {
    throw new Error(`ENS policy at ${r.name} is incomplete (block ${r.block}): ${r.problems.join('; ')}`);
  }
  return { vault: r.vault, maxTradeWei: r.maxTradeWei, hourlyCapWei: r.hourlyCapWei, allowedRouter: r.allowedRouter };
}

/** Resolve a per-vault name (vault-0N.<parent>): address + status/tombstone records. */
export async function resolveVaultRecord(client: PublicClient, name: string): Promise<VaultRecordResolution> {
  const n = normalize(name);
  const block = await client.getBlockNumber();
  const addr = await client.getEnsAddress({ name: n, blockNumber: block });
  const entries = await Promise.all(VAULT_TEXT_KEYS.map(async (k) => [k, await textAt(client, n, k, block)] as const));
  return { name: n, block, address: addr ? getAddress(addr) : null, text: Object.fromEntries(entries) as VaultRecordResolution['text'] };
}
