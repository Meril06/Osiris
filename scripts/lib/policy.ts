// AI-generated with claude-code, review pending (M1 task 1.6: D1-B + D2-B broadcaster policy check).
//
// The guard checks only target + function (A7). D1-B and D2-B (approved 2026-12-06) put the rest here,
// in the broadcaster, before it submits an agent proposal. This check is OFF-CHAIN; say so in docs and demo.
//
// Input: the exact outer calldata the broadcaster would send (requestAndApproveExecution(signed metaTx)).
// Verdicts:
//   ALLOW              every check passes; the broadcaster may submit
//   HOLD               over max_trade or over hourly_cap (D1-B): route to the review hold. Filing the hold
//                      on-chain needs D17 (pending) and M4b; until then a HOLD is not submitted.
//   REJECT             calldata violates policy the guard cannot see (D2-B): recipient, tokens, fee, value,
//                      vault, signer. Never submitted.
//   GUARD_WILL_REJECT  wrong target or function: the on-chain guard reverts it (D20-A keeps this path for
//                      the M4a demo's on-chain evidence). The caller decides whether to send it.
// Precedence: GUARD_WILL_REJECT > REJECT > HOLD > ALLOW.

import { decodeFunctionData, getAddress, parseAbi, type Abi, type Address, type Hex, type PublicClient } from 'viem';
import { GUARD_CONTROLLER_FUNCTION_SELECTORS, TxStatus } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import { EXACT_INPUT_SINGLE_SELECTOR, USDC, WETH, basicAccountAbi, withRetry } from './vault.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
export const FEE_TIER = 3000; // D13-A
const HOUR = 3600n;

const routerAbi = parseAbi([
  'struct ExactInputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
  'function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)',
]);

export interface Policy {
  maxTradeWei: bigint; // ENS max_trade (D1): max WETH per swap
  hourlyCapWei: bigint; // ENS hourly_cap (D1): max WETH per rolling hour
  allowedRouter: Address; // ENS allowed_router
  source: string; // where the values came from (printed, never secret)
}

export type Verdict = 'ALLOW' | 'HOLD' | 'REJECT' | 'GUARD_WILL_REJECT';
export type CheckKind = 'guard' | 'reject' | 'hold';

export interface Check {
  name: string;
  kind: CheckKind;
  ok: boolean;
  detail: string;
}

export interface Evaluation {
  verdict: Verdict;
  checks: Check[];
  amountIn?: bigint;
  recipient?: Address;
  usedLastHourWei: bigint;
}

export interface SwapRecord {
  txId: bigint;
  requestedAt: bigint;
  amountIn: bigint;
}

interface DecodedSwap {
  tokenIn: Address;
  tokenOut: Address;
  fee: number;
  recipient: Address;
  amountIn: bigint;
}

function decodeSwapParams(executionParams: Hex): DecodedSwap | undefined {
  try {
    // executionParams are the args only; the guard prepends the selector (EngineBlox.buildCallData).
    const { args } = decodeFunctionData({ abi: routerAbi, data: `${EXACT_INPUT_SINGLE_SELECTOR}${executionParams.slice(2)}` as Hex });
    const p = args[0];
    return { tokenIn: getAddress(p.tokenIn), tokenOut: getAddress(p.tokenOut), fee: Number(p.fee), recipient: getAddress(p.recipient), amountIn: p.amountIn };
  } catch {
    return undefined;
  }
}

/**
 * COMPLETED exactInputSingle executions on the vault with their request time.
 * requestedAt = releaseTime - timeLockPeriodSec (EngineBlox.sol:811 sets releaseTime = block.timestamp + timelock
 * when the request is created). Assumes the timelock has not been changed since; it is fixed in this project.
 */
export async function completedSwaps(client: PublicClient, vault: Address, reader: Address, lookback = 200n): Promise<SwapRecord[]> {
  const read = <T>(functionName: string, args: readonly unknown[] = []) =>
    withRetry(() => client.readContract({ address: vault, abi: basicAccountAbi, functionName, args, account: reader }) as Promise<T>);
  const timelock = await read<bigint>('getTimeLockPeriodSec');
  // getTransactionHistory clamps toTxId to the counter, so a large upper bound returns up to the latest record.
  const all = await read<Array<{ txId: bigint; releaseTime: bigint; status: number; params: { executionSelector: Hex; executionParams: Hex } }>>(
    'getTransactionHistory',
    [1n, 1_000n],
  );
  const recent = all.slice(-Number(lookback));
  const out: SwapRecord[] = [];
  for (const r of recent) {
    if (r.status !== TxStatus.COMPLETED) continue;
    if (r.params.executionSelector.toLowerCase() !== EXACT_INPUT_SINGLE_SELECTOR.toLowerCase()) continue;
    const swap = decodeSwapParams(r.params.executionParams);
    if (!swap) continue;
    out.push({ txId: r.txId, requestedAt: r.releaseTime - timelock, amountIn: swap.amountIn });
  }
  return out;
}

export function usedInWindow(history: SwapRecord[], now: bigint): bigint {
  return history.filter((h) => h.requestedAt > now - HOUR).reduce((sum, h) => sum + h.amountIn, 0n);
}

/**
 * Evaluate an agent proposal. `outerData` is the calldata the broadcaster would send to the vault.
 * `usedLastHourWei` is WETH already swapped in the rolling hour (from completedSwaps + usedInWindow).
 */
export function evaluateProposal(args: { outerData: Hex; vault: Address; agent: Address; policy: Policy; usedLastHourWei: bigint }): Evaluation {
  const { outerData, vault, agent, policy, usedLastHourWei } = args;
  const checks: Check[] = [];
  const add = (name: string, kind: CheckKind, ok: boolean, detail: string) => checks.push({ name, kind, ok, detail });

  const outerSel = outerData.slice(0, 10).toLowerCase();
  const expectedOuter = (GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as string).toLowerCase();
  if (outerSel !== expectedOuter) {
    add('outer call is requestAndApproveExecution', 'reject', false, outerSel);
    return { verdict: 'REJECT', checks, usedLastHourWei };
  }
  const { args: decoded } = decodeFunctionData({ abi: guardControllerAbi, data: outerData });
  const meta = (decoded as unknown as [
    {
      txRecord: { params: { requester: Address; target: Address; value: bigint; executionSelector: Hex; executionParams: Hex } };
      params: { handlerContract: Address; signer: Address };
    },
  ])[0];
  const p = meta.txRecord.params;

  add('meta-tx is for this vault', 'reject', getAddress(meta.params.handlerContract) === vault, meta.params.handlerContract);
  add('signed by the AGENT wallet', 'reject', getAddress(meta.params.signer) === agent && getAddress(p.requester) === agent, meta.params.signer);
  add('no ETH value', 'reject', p.value === 0n, `${p.value}`);

  const selOk = p.executionSelector.toLowerCase() === EXACT_INPUT_SINGLE_SELECTOR.toLowerCase();
  add('function is exactInputSingle', 'guard', selOk, p.executionSelector);
  add('target is allowed_router', 'guard', getAddress(p.target) === policy.allowedRouter, p.target);

  let amountIn: bigint | undefined;
  let recipient: Address | undefined;
  if (selOk) {
    const swap = decodeSwapParams(p.executionParams);
    if (!swap) {
      add('swap params decode', 'reject', false, 'undecodable');
    } else {
      amountIn = swap.amountIn;
      recipient = swap.recipient;
      add('recipient is the vault (D2)', 'reject', swap.recipient === vault, swap.recipient);
      add('tokenIn is WETH', 'reject', swap.tokenIn === WETH, swap.tokenIn);
      add('tokenOut is USDC', 'reject', swap.tokenOut === USDC, swap.tokenOut);
      add(`fee tier is ${FEE_TIER}`, 'reject', swap.fee === FEE_TIER, `${swap.fee}`);
      add('amountIn > 0', 'reject', swap.amountIn > 0n, `${swap.amountIn}`);
      add('amountIn <= max_trade (D1)', 'hold', swap.amountIn <= policy.maxTradeWei, `${swap.amountIn} vs ${policy.maxTradeWei}`);
      add(
        'hour total <= hourly_cap (D1)',
        'hold',
        usedLastHourWei + swap.amountIn <= policy.hourlyCapWei,
        `${usedLastHourWei} used + ${swap.amountIn} vs ${policy.hourlyCapWei}`,
      );
    }
  }

  const failed = (k: CheckKind) => checks.some((c) => c.kind === k && !c.ok);
  const verdict: Verdict = failed('guard') ? 'GUARD_WILL_REJECT' : failed('reject') ? 'REJECT' : failed('hold') ? 'HOLD' : 'ALLOW';
  return { verdict, checks, amountIn, recipient, usedLastHourWei };
}

/** Broadcaster policy values. Until M2 they come from .env (or the defaults below); M2 compares them with ENS. */
export function policyFromEnv(allowedRouter: Address): Policy {
  const num = (name: string, fallback: bigint): [bigint, boolean] => {
    const raw = process.env[name]?.trim();
    if (!raw) return [fallback, false];
    if (!/^\d+$/.test(raw)) throw new Error(`${name} must be an integer number of wei`);
    return [BigInt(raw), true];
  };
  const [maxTradeWei, a] = num('POLICY_MAX_TRADE_WEI', 1_000_000_000_000_000n); // 0.001 WETH
  const [hourlyCapWei, b] = num('POLICY_HOURLY_CAP_WEI', 3_000_000_000_000_000n); // 0.003 WETH
  return { maxTradeWei, hourlyCapWei, allowedRouter, source: a && b ? '.env' : 'defaults (POLICY_* not set in .env)' };
}

