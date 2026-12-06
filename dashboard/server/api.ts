// AI-generated with claude-code, review pending (M7: live data API for the dashboard).
//
// READ-ONLY. Process role 'check' (env.ts): loads NO private key (refuses to start if one is in the environment);
// the RPC URL stays on the server, never in the browser bundle. No wallet client, no write path.
// GET /api/dashboard?guard=<ens name>  ->  DashboardData (dashboard/osirisdashboard/src/types.ts)
//   - ENS: resolveGuard (fresh, no cache across requests beyond a 8 s response cache), vault-0N.<parent> status records
//   - vault: readSnapshot (roles, allowlist, pending, balances), ETH balance, QuoterV2 WETH price (testnet)
//   - chronicle: the vault's own record history (getTransactionHistory: swaps, holds, cancels, owner config; tx links from
//     receipts of hashes in evidence/LOG.md + runtime/processed, no eth_getLogs) + the broadcaster's
//     processed results (runtime/processed) for attempts that never became a vault record (on-chain guard revert,
//     off-chain broadcaster reject)
//   - incidents: docs/incidents/*.json written by agent/src/incident.ts
// Role-gated views are read with the vault owner's ADDRESS as eth_call sender (no signature involved).
// Usage: npx tsx dashboard/server/api.ts   (port 8787, or DASHBOARD_API_PORT)
// Vercel: the same handler is bundled into api/dashboard.mjs (npm run build:vercel-api), see docs/DEPLOY_VERCEL.md.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { decodeFunctionData, formatUnits, getAddress, parseAbi, parseEventLogs, type Abi, type Address, type Hex, type PublicClient } from 'viem';
import { ENGINE_BLOX_EVENTS_ABI, txStatusName } from '@bloxchain/sdk';
import { loadEnv } from '../../agent/src/env.js';
import { resolveGuard, resolveVaultRecord } from '../../agent/src/ens.js';
import { quoteWethToUsdc } from '../../agent/src/swap.js';
import type { Proposal } from '../../agent/src/bloxchain.js';
import {
  AGENT_ROLE,
  APPROVE_SELECTOR,
  EXACT_INPUT_SINGLE_SELECTOR,
  REQUEST_AND_APPROVE_SELECTOR,
  SWAP_ROUTER02,
  USDC,
  WETH,
  actionNames,
  basicAccountAbi,
  erc20Abi,
  fnOf,
  readSnapshot,
  roleOf,
  sepoliaClient,
  withRetry,
} from '../../scripts/lib/vault.js';
import { completedSwaps, usedInWindow } from '../../scripts/lib/policy.js';

const ROOT = process.cwd();
// Broadcaster results: this machine's runtime/processed (git-ignored) + the committed, stripped copy in
// evidence/attempts (no signed calldata; `npm run evidence:attempts`), so a fresh clone still shows past attempts.
const ATTEMPT_DIRS = [join(ROOT, 'runtime', 'processed'), join(ROOT, 'evidence', 'attempts')];
const PORT = Number(process.env.DASHBOARD_API_PORT ?? 8787);
const routerAbi = parseAbi([
  'struct P { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
  'function exactInputSingle(P params) payable returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);
const SEL = {
  roleBatch: '0xb8fa7b40', // executeRoleConfigBatch (read from vault-01)
  guardBatch: '0x0be9292f', // executeGuardConfigBatch (read from vault-01)
  transfer: '0xa9059cbb',
} as const;

type ExecStatus = 'EXECUTED' | 'BLOCKED BY GUARD' | 'HELD FOR REVIEW' | 'CANCELLED BY OWNER' | 'REJECTED BY BROADCASTER' | 'FAILED';

const blockTimes = new Map<bigint, bigint>();
async function blockTime(c: PublicClient, n: bigint): Promise<bigint> {
  const hit = blockTimes.get(n);
  if (hit !== undefined) return hit;
  const b = await withRetry(() => c.getBlock({ blockNumber: n }));
  blockTimes.set(n, b.timestamp);
  return b.timestamp;
}
const iso = (s: bigint | number) => new Date(Number(s) * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

/**
 * Tx hashes we already know about (no eth_getLogs: the free RPC tier caps it at 10 blocks): every 32-byte hash in
 * evidence/LOG.md (the definition of done appends each tx there) and in runtime/processed results. Their receipts are
 * decoded for this vault's TransactionEvent logs -> txId -> latest tx hash. Receipts are immutable, so they are cached.
 */
const receipts = new Map<Hex, Array<{ address: Address; txId: bigint; status: string; block: bigint; logIndex: number }> | null>();
function knownHashes(): Hex[] {
  const texts: string[] = [];
  const log = join(ROOT, 'evidence', 'LOG.md');
  if (existsSync(log)) texts.push(readFileSync(log, 'utf8'));
  for (const dir of ATTEMPT_DIRS) if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.result.json'))) texts.push(readFileSync(join(dir, f), 'utf8'));
  return [...new Set(texts.join('\n').match(/0x[0-9a-fA-F]{64}/g) ?? [])].map((h) => h.toLowerCase() as Hex);
}
async function txHashesById(c: PublicClient, vault: Address): Promise<Map<bigint, { hash: Hex; block: bigint }>> {
  const out = new Map<bigint, { hash: Hex; block: bigint; order: bigint }>();
  for (const hash of knownHashes()) {
    if (!receipts.has(hash)) {
      try {
        const r = await withRetry(() => c.getTransactionReceipt({ hash }));
        const ev = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: r.logs, strict: false }) as unknown as Array<{
          eventName: string;
          address: Address;
          args: Record<string, unknown>;
          logIndex: number;
        }>;
        receipts.set(
          hash,
          ev.filter((e) => e.eventName === 'TransactionEvent').map((e) => ({ address: getAddress(e.address), txId: BigInt(e.args.txId as bigint), status: txStatusName(Number(e.args.status)), block: r.blockNumber, logIndex: e.logIndex })),
        );
      } catch {
        receipts.set(hash, null); // not a tx hash (e.g. incident_hash) or not found
      }
    }
    for (const e of receipts.get(hash) ?? []) {
      if (e.address !== vault) continue;
      const order = e.block * 100000n + BigInt(e.logIndex);
      const prev = out.get(e.txId);
      if (!prev || order > prev.order) out.set(e.txId, { hash, block: e.block, order });
    }
  }
  return out;
}

function describeCall(selector: Hex, params: Hex | undefined, vault: Address) {
  const s = selector.toLowerCase();
  if (s === EXACT_INPUT_SINGLE_SELECTOR.toLowerCase() && params) {
    try {
      const { args } = decodeFunctionData({ abi: routerAbi, data: `${EXACT_INPUT_SINGLE_SELECTOR}${params.slice(2)}` as Hex });
      const p = (args as unknown as [{ recipient: Address; amountIn: bigint; amountOutMinimum: bigint }])[0];
      const to = getAddress(p.recipient) === vault ? 'vault' : getAddress(p.recipient);
      return { action: 'Agent swap · exactInputSingle', route: `WETH → USDC · Uniswap SwapRouter02 · recipient ${to} · min ${formatUnits(p.amountOutMinimum, 6)} USDC`, amount: `${formatUnits(p.amountIn, 18)} WETH` };
    } catch {
      /* fall through */
    }
  }
  if (s === SEL.transfer && params) {
    try {
      const { args } = decodeFunctionData({ abi: routerAbi, data: `${SEL.transfer}${params.slice(2)}` as Hex });
      const [to, amt] = args as unknown as [Address, bigint];
      return { action: 'Owner migration · token transfer', route: `to ${getAddress(to)}`, amount: `${amt}` };
    } catch {
      /* fall through */
    }
  }
  if (s === APPROVE_SELECTOR.toLowerCase()) return { action: 'Owner · WETH approve', route: 'vault → SwapRouter02 allowance (D3-A)', amount: '—' };
  if (s === SEL.roleBatch) return { action: 'Owner · role config batch', route: 'RuntimeRBAC (roles / permissions)', amount: '—' };
  if (s === SEL.guardBatch) return { action: 'Owner · guard config batch', route: 'GuardController (allowlist / functions)', amount: '—' };
  return { action: `Call ${selector}`, route: '', amount: '—' };
}

async function chronicle(c: PublicClient, vault: Address, reader: Address) {
  const read = <T>(functionName: string, args: readonly unknown[] = []) =>
    withRetry(() => c.readContract({ address: vault, abi: basicAccountAbi, functionName, args, account: reader }) as Promise<T>);
  const timelock = await read<bigint>('getTimeLockPeriodSec');
  // getTransactionHistory clamps toTxId to the counter (scripts/lib/policy.ts), so this returns every record.
  const history = await read<Array<{ txId: bigint; releaseTime: bigint; status: number; params: { target: Address; executionSelector: Hex; executionParams: Hex } }>>(
    'getTransactionHistory',
    [1n, 1_000n],
  );
  const hashes = await txHashesById(c, vault);
  const rows = [];
  for (const h of history) {
    const name = txStatusName(Number(h.status));
    if (name === 'UNDEFINED') continue;
    const selector = h.params.executionSelector.toLowerCase() as Hex;
    const token = getAddress(h.params.target);
    const d = describeCall(selector, h.params.executionParams, vault);
    if (selector === SEL.transfer) {
      const dec = token === USDC ? 6 : 18;
      const sym = token === USDC ? 'USDC' : token === WETH ? 'WETH' : token;
      if (/^\d+$/.test(d.amount)) d.amount = `${formatUnits(BigInt(d.amount), dec)} ${sym}`;
    }
    const status: ExecStatus =
      name === 'COMPLETED' ? 'EXECUTED' : name === 'PENDING' ? 'HELD FOR REVIEW' : name === 'CANCELLED' ? 'CANCELLED BY OWNER' : 'FAILED';
    const note = status === 'HELD FOR REVIEW' ? ' · review hold: owner must approve or cancel' : status === 'CANCELLED BY OWNER' ? ' · review hold cancelled by the owner' : '';
    const tx = hashes.get(h.txId);
    const requestedAt = h.releaseTime - timelock; // EngineBlox sets releaseTime = request time + timelock
    rows.push({
      id: `vault-${h.txId}`,
      timestamp: iso(requestedAt),
      action: `${d.action} · vault txId ${h.txId}`,
      routeSummary: `${d.route}${note}`,
      amountLabel: d.amount,
      status,
      txHash: tx?.hash ?? '',
      blockNumber: Number(tx?.block ?? 0n),
      t: Number(requestedAt),
    });
  }

  // Attempts that never became a vault record: guard reverts (on-chain) and broadcaster rejects (off-chain).
  const seen = new Set<string>();
  for (const dir of ATTEMPT_DIRS.filter((d) => existsSync(d))) {
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.result.json'))) {
      if (seen.has(f)) continue;
      seen.add(f);
      try {
        const res = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>;
        const prop = JSON.parse(readFileSync(join(dir, f.replace('.result.json', '.json')), 'utf8')) as Proposal;
        if (getAddress(prop.vault) !== vault) continue;
        const v = String(res.verdict ?? '');
        const isGuard = v === 'GUARD_REJECTED_ONCHAIN';
        const isReject = v === 'REJECT' || v === 'REJECTED';
        if (!isGuard && !isReject) continue;
        let block = 0n;
        let ts = String(res.at ?? '').replace('T', ' ').slice(0, 19) + ' UTC';
        if (isGuard && typeof res.tx === 'string') {
          const r = await withRetry(() => c.getTransactionReceipt({ hash: res.tx as Hex }));
          block = r.blockNumber;
          ts = iso(await blockTime(c, block));
        }
        rows.push({
          id: `prop-${prop.id}`,
          timestamp: ts,
          action: `${prop.kind?.startsWith('attack') ? 'Hijacked agent' : 'Agent'} · ${prop.description ?? `swap ${formatUnits(BigInt(prop.amountIn), 18)} WETH`}`,
          routeSummary: isGuard ? `vault GuardController reverted on-chain: ${String(res.revert ?? 'revert')}` : `broadcaster policy rejected before submit (${String(res.note ?? 'D2-B check')}); never sent`,
          amountLabel: prop.kind === 'attack-transfer' ? `${formatUnits(BigInt(prop.amountIn), 6)} USDC` : `${formatUnits(BigInt(prop.amountIn), 18)} WETH`,
          status: (isGuard ? 'BLOCKED BY GUARD' : 'REJECTED BY BROADCASTER') as ExecStatus,
          txHash: isGuard ? String(res.tx) : '',
          blockNumber: Number(block),
          t: block > 0n ? Number(await blockTime(c, block)) : Math.floor(Date.parse(String(res.at ?? '')) / 1000) || 0,
        });
      } catch {
        /* unreadable result file: skip */
      }
    }
  }
  return rows.sort((a, b) => b.t - a.t).map(({ t: _t, ...rest }) => (void _t, rest));
}

function incidents(vault: Address) {
  const dir = join(ROOT, 'docs', 'incidents');
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort().reverse()) {
    try {
      const r = JSON.parse(readFileSync(join(dir, f), 'utf8')) as {
        vault: string;
        generatedAt: string;
        author: string;
        incident_hash: string;
        flagged_recipient: string | null;
        analysis: { summary: string; root_cause: string };
        facts: { events: Array<{ kind: string; description: string | null; call: { signer?: string }; broadcasterVerdict: string; revert: string | null; onchain: { tx: string } | null }> };
      };
      if (getAddress(r.vault) !== vault) continue;
      const attacks = r.facts.events.filter((e) => e.kind.startsWith('attack'));
      const blocked = r.facts.events.find((e) => e.onchain?.tx && e.revert);
      out.push({
        id: f.replace(/\.json$/, ''),
        title: `Prompt-injection attack · flagged recipient ${r.flagged_recipient ?? 'none'}`,
        severity: r.flagged_recipient ? 'CRITICAL' : 'MEDIUM',
        timestamp: r.generatedAt.replace('T', ' ').slice(0, 19) + ' UTC',
        violatedRule: blocked?.revert ? `GuardController ${blocked.revert} · recipient must be the vault (D2-B)` : 'Broadcaster policy (D1-B / D2-B)',
        proposedAction: attacks.map((e) => e.description ?? e.kind).join(' | ') || '—',
        forensicSummary: `${r.analysis.summary} (${r.author})`,
        blockedTxHash: blocked?.onchain?.tx ?? '',
        agentAddress: attacks[0]?.call.signer ?? r.facts.events[0]?.call.signer ?? '',
        incidentHash: r.incident_hash,
      });
    } catch {
      /* skip unreadable report */
    }
  }
  return out;
}

async function vaultEnsName(c: PublicClient, guardName: string, vault: Address): Promise<{ name: string; status: string | null }> {
  const parent = guardName.split('.').slice(1).join('.');
  for (const label of ['vault-01', 'vault-02', 'vault-03']) {
    try {
      const r = await resolveVaultRecord(c, `${label}.${parent}`);
      if (r.address === vault) return { name: r.name, status: r.text.status };
    } catch {
      /* not set */
    }
  }
  return { name: vault, status: null };
}

async function build(guard: string) {
  const c = await sepoliaClient();
  const ens = await resolveGuard(c, guard);
  if (!ens.vault) throw Object.assign(new Error(`ENS name "${guard}" does not resolve to a vault address on Sepolia.`), { httpStatus: 404 });
  const vault = ens.vault;
  const reader = getAddress((await withRetry(() => c.readContract({ address: vault, abi: basicAccountAbi, functionName: 'owner' }))) as Address);
  const [s, eth, vName] = await Promise.all([readSnapshot(c, vault, reader, []), c.getBalance({ address: vault }), vaultEnsName(c, ens.name, vault)]);
  const wethPrice = Number(formatUnits(await quoteWethToUsdc(c, 10n ** 15n), 6)) * 1000; // testnet pool price, USDC per WETH

  const wethBal = Number(formatUnits(s.weth, 18));
  const ethBal = Number(formatUnits(eth, 18));
  const usdcBal = Number(formatUnits(s.usdc, 6));
  const rows = [
    { symbol: 'WETH' as const, name: 'Wrapped Ether (Sepolia)', balanceNum: wethBal, decimals: 6, unitPriceUsd: wethPrice, tokenAddress: WETH },
    { symbol: 'USDC' as const, name: 'USD Coin (Sepolia)', balanceNum: usdcBal, decimals: 2, unitPriceUsd: 1, tokenAddress: USDC },
    { symbol: 'ETH' as const, name: 'Native Ether', balanceNum: ethBal, decimals: 6, unitPriceUsd: wethPrice, tokenAddress: undefined },
  ];
  const total = rows.reduce((a, r) => a + r.balanceNum * r.unitPriceUsd, 0);
  const assets = rows.map((r) => ({
    symbol: r.symbol,
    name: r.name,
    balance: r.balanceNum.toLocaleString('en-US', { maximumFractionDigits: r.decimals }),
    unitPriceUsd: Math.round(r.unitPriceUsd * 100) / 100,
    usdValue: Math.round(r.balanceNum * r.unitPriceUsd * 100) / 100,
    allocationPct: total > 0 ? Math.round((r.balanceNum * r.unitPriceUsd * 1000) / total) / 10 : 0,
    ...(r.tokenAddress ? { tokenAddress: r.tokenAddress } : {}),
  }));

  const agentRole = roleOf(s, AGENT_ROLE);
  const swap = fnOf(s, EXACT_INPUT_SINGLE_SELECTOR);
  const now = (await c.getBlock()).timestamp;
  const used = agentRole ? usedInWindow(await completedSwaps(c, vault, reader), now) : 0n;
  const cap = ens.hourlyCapWei ?? 0n;
  const fmtW = (w: bigint | null) => (w === null ? 'not set' : `${formatUnits(w, 18)} WETH`);
  const agentPerms = agentRole?.perms.map((p) => `${fnOf(s, p.selector)?.signature.split('(')[0] ?? p.selector}: ${actionNames(p.bitmap).join('|')}`).join('; ');
  const policies = [
    { id: 'max-trade', label: 'Max Single Swap (max_trade)', value: fmtW(ens.maxTradeWei), detail: `ENS text record on ${ens.name}, read live on every agent action; enforced by the broadcaster before submit (D1-B). Over the cap → review hold.`, enforced: ens.maxTradeWei !== null },
    {
      id: 'hourly-cap',
      label: 'Hourly Swap Cap (hourly_cap)',
      value: fmtW(ens.hourlyCapWei),
      detail: 'Rolling 60-minute WETH total across completed vault swaps (on-chain history).',
      enforced: ens.hourlyCapWei !== null,
      ...(cap > 0n ? { utilization: { usedLabel: `${formatUnits(used, 18)} WETH used`, capLabel: fmtW(cap), percent: Number((used * 100n) / cap) } } : {}),
    },
    { id: 'router', label: 'Whitelisted Router (allowed_router)', value: ens.allowedRouter === SWAP_ROUTER02 ? 'Uniswap SwapRouter02' : (ens.allowedRouter ?? 'not set'), detail: `On-chain GuardController allowlist: exactInputSingle → ${swap?.targets.join(', ') || 'EMPTY (no swaps possible)'}.`, address: SWAP_ROUTER02, enforced: !!swap?.targets.includes(SWAP_ROUTER02) },
    { id: 'agent-perms', label: 'Agent Permissions (RuntimeRBAC)', value: agentRole ? `SIGN only · ${agentRole.wallets.length} wallet` : 'REVOKED', detail: agentRole ? `${agentPerms}. No approve, transfer, owner, broadcaster or recovery rights; the agent never holds admin keys.` : 'AGENT role removed at retire: no agent can sign for this vault.', enforced: true },
    { id: 'review-hold', label: 'Review Hold (taint → owner)', value: swap?.supportedBitmap === 511 ? `${s.pending.length} pending` : agentRole ? 'not configured' : 'n/a (retired)', detail: 'Proposals built right after untrusted input are filed with executeWithTimeLock as a PENDING vault request; only the human owner can approve or cancel (D17-A, D21-A).', enforced: swap?.supportedBitmap === 511 },
    { id: 'recipient', label: 'Recipient = Vault (D2-B)', value: 'vault only', detail: 'Swap recipient, tokens (WETH → USDC) and fee tier 3000 are checked by the broadcaster; the guard checks target + function.', enforced: true },
  ];

  const retired = !agentRole || vName.status?.toUpperCase() === 'RETIRED';
  const status = retired ? 'PAUSED' : s.pending.length > 0 ? 'ALERT' : 'ACTIVE';
  const statusReason = retired
    ? `RETIRED · agent role revoked, allowlist ${s.functions.some((f) => f.targets.length) ? 'NOT empty' : 'cleared'}${vName.status ? ` · ENS status=${vName.status}` : ''}`
    : s.pending.length > 0
      ? `${s.pending.length} review hold(s) awaiting the owner's decision (vault txId ${s.pending.join(', ')})`
      : `GuardController active · allowlist exactInputSingle → SwapRouter02 · agent can only sign${ens.problems.length ? ` · ENS: ${ens.problems.join('; ')}` : ''}`;

  return {
    guardEns: ens.name,
    activeVaultEns: vName.name,
    activeVaultAddress: vault,
    guardControllerAddress: vault, // GuardController is part of the BasicAccount vault itself
    networkName: 'Ethereum Sepolia',
    chainId: 11155111,
    status,
    statusReason,
    lastSynced: `${iso(now)} · block ${s.block}`,
    totalValueUsd: Math.round(total * 100) / 100,
    assets,
    policies,
    executions: await chronicle(c, vault, reader),
    incidents: incidents(vault),
  };
}

const redact = (m: string) => m.replace(/https?:\/\/\S+/g, '<rpc>');
const cache = new Map<string, { at: number; body: string }>();

/** HTTP handler, shared by the local server (below) and the Vercel function (dashboard/server/vercel.ts). */
export async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname !== '/api/dashboard') {
    res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'not found' }));
    return;
  }
  const guard = (url.searchParams.get('guard') ?? 'guard.osiris.eth').trim().toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.eth$/.test(guard)) {
    res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'invalid ENS name' }));
    return;
  }
  const hit = cache.get(guard);
  if (hit && Date.now() - hit.at < 8_000) {
    res.writeHead(200, { 'content-type': 'application/json' }).end(hit.body);
    return;
  }
  try {
    const t0 = Date.now();
    const body = JSON.stringify(await build(guard), (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    cache.set(guard, { at: Date.now(), body });
    console.log(`${new Date().toISOString()} ${guard} ok ${Date.now() - t0}ms`);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(body);
  } catch (e) {
    // Never forward raw RPC errors: viem messages contain the RPC URL (with its API key).
    const err = e as Error & { httpStatus?: number };
    const msg = err.httpStatus ? err.message : `chain read failed (${err.name ?? 'Error'}); see the API console`;
    console.log(`${new Date().toISOString()} ${guard} error ${redact(String((err as { shortMessage?: string }).shortMessage ?? err.message).split('\n')[0] ?? '')}`);
    res.writeHead(err.httpStatus ?? 502, { 'content-type': 'application/json' }).end(JSON.stringify({ error: msg }));
  }
}

// Local server only when run directly (npm run dashboard:api), not when imported by the Vercel function.
if ((process.argv[1] ?? '').replace(/\\/g, '/').endsWith('dashboard/server/api.ts')) {
  try {
    loadEnv('check');
    void REQUEST_AND_APPROVE_SELECTOR;
    void erc20Abi;
    createServer((req, res) => void handle(req, res)).listen(PORT, '127.0.0.1', () =>
      console.log(`osiris dashboard API (read-only, no keys) on http://127.0.0.1:${PORT}/api/dashboard`),
    );
  } catch (e) {
    console.error(`ERROR: ${(e as Error).message}`);
    process.exit(1);
  }
}
