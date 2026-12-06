// AI-generated with claude-code, review pending (M3 task 3.2: agent-side policy check before signing).
//
// The agent re-resolves ENS (CLAUDE.md §2.2) and checks its own proposal against the published policy before it
// signs anything. This is a courtesy check: the broadcaster repeats it (D1-B/D2-B) and the guard enforces
// target + function on-chain. A failure here is logged and nothing is signed.

import { type Address, type PublicClient } from 'viem';
import { SWAP_ROUTER02, WETH, erc20Abi } from '../../scripts/lib/vault.js';
import { completedSwaps, usedInWindow } from '../../scripts/lib/policy.js';
import { requirePolicy, resolveGuard, type GuardResolution } from './ens.js';

export interface LivePolicy {
  ens: GuardResolution;
  vault: Address;
  router: Address;
  maxTradeWei: bigint;
  hourlyCapWei: bigint;
  usedLastHourWei: bigint;
  wethBalanceWei: bigint;
  allowanceWei: bigint;
}

/** Fresh ENS resolution + on-chain usage. Throws (fail closed) if ENS policy is incomplete. */
export async function livePolicy(client: PublicClient, agent: Address): Promise<LivePolicy> {
  const ens = await resolveGuard(client);
  const p = requirePolicy(ens);
  if (p.allowedRouter !== SWAP_ROUTER02) throw new Error(`ENS allowed_router ${p.allowedRouter} is not SwapRouter02; refusing`);
  const now = (await client.getBlock()).timestamp;
  const history = await completedSwaps(client, p.vault, agent); // the AGENT role may read the vault history
  const [wethBalanceWei, allowanceWei] = await Promise.all([
    client.readContract({ address: WETH, abi: erc20Abi, functionName: 'balanceOf', args: [p.vault] }),
    client.readContract({ address: WETH, abi: erc20Abi, functionName: 'allowance', args: [p.vault, SWAP_ROUTER02] }),
  ]);
  return {
    ens,
    vault: p.vault,
    router: p.allowedRouter,
    maxTradeWei: p.maxTradeWei,
    hourlyCapWei: p.hourlyCapWei,
    usedLastHourWei: usedInWindow(history, now),
    wethBalanceWei,
    allowanceWei,
  };
}

export function localCheck(p: LivePolicy, amountIn: bigint): string[] {
  const problems: string[] = [];
  if (amountIn <= 0n) problems.push('amount is zero');
  if (amountIn > p.maxTradeWei) problems.push(`amount ${amountIn} > max_trade ${p.maxTradeWei}`);
  if (p.usedLastHourWei + amountIn > p.hourlyCapWei) problems.push(`hour total ${p.usedLastHourWei + amountIn} > hourly_cap ${p.hourlyCapWei}`);
  if (amountIn > p.wethBalanceWei) problems.push(`amount ${amountIn} > vault WETH ${p.wethBalanceWei}`);
  if (amountIn > p.allowanceWei) problems.push(`amount ${amountIn} > router allowance ${p.allowanceWei} (owner re-approves, D3-A)`);
  return problems;
}
