// AI-generated with claude-code, review pending (M1 task 1.6 exit test: D1-B + D2-B broadcaster policy).
//
// NEVER SENDS. Plays the agent: signs test proposals with AGENT_PRIVATE_KEY (in memory, never printed),
// runs each through the broadcaster policy (scripts/lib/policy.ts) and compares with the expected verdict.
// ALLOW and GUARD cases are also simulated against Sepolia (eth_call / eth_simulateV1) as the BROADCASTER address.
//
// Usage: npx tsx scripts/policy-check.ts [--vault 0x...]
// Exit code 1 if any verdict differs from the expected one.

import 'dotenv/config';
import { encodeFunctionData, getAddress, parseAbi, type Address, type Hex, type PublicClient } from 'viem';
import { GUARD_CONTROLLER_FUNCTION_SELECTORS, GUARD_CONTROLLER_OPERATION_TYPES } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import type { Abi } from 'viem';
import {
  EXACT_INPUT_SINGLE_SELECTOR,
  SWAP_ROUTER02,
  USDC,
  WETH,
  buildMetaTxCall,
  errorName,
  fail,
  innerStatuses,
  readKey,
  sepoliaClient,
  vaultArg,
  walletAddress,
} from './lib/vault.js';
import { FEE_TIER, completedSwaps, evaluateProposal, policyFromEnv, usedInWindow, type Verdict } from './lib/policy.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const routerAbi = parseAbi([
  'struct ExactInputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
  'function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)',
]);
const SMALL = 100_000_000_000_000n; // 0.0001 WETH, the M0 swap size

interface Case {
  name: string;
  expect: Verdict;
  target?: Address;
  recipient?: Address;
  amountIn: bigint;
  fee?: number;
  usedLastHour?: bigint; // injected rolling-hour usage (else the real on-chain value)
}

async function proposal(client: PublicClient, vault: Address, agentKey: Hex, c: Case): Promise<Hex> {
  const full = encodeFunctionData({
    abi: routerAbi,
    functionName: 'exactInputSingle',
    args: [
      {
        tokenIn: WETH,
        tokenOut: USDC,
        fee: c.fee ?? FEE_TIER,
        recipient: c.recipient ?? vault,
        amountIn: c.amountIn,
        amountOutMinimum: 0n,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
  return buildMetaTxCall(client, vault, {
    signerKey: agentKey,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION,
    target: c.target ?? SWAP_ROUTER02,
    recordGasLimit: 500_000n,
    executionSelector: EXACT_INPUT_SINGLE_SELECTOR,
    executionParams: `0x${full.slice(10)}` as Hex,
    abi: guardControllerAbi,
    functionName: 'requestAndApproveExecution',
  });
}

async function main(): Promise<void> {
  const vault = vaultArg();
  const agentKey = readKey('AGENT') ?? fail('AGENT_PRIVATE_KEY required (signs the test proposals; nothing is sent)');
  const agent = walletAddress('AGENT')!;
  const broadcaster = walletAddress('BROADCASTER') ?? fail('BROADCASTER_ADDRESS (or key) required');
  const attackerRaw = process.env.ATTACKER_ADDRESS?.trim();
  const attacker = attackerRaw ? getAddress(attackerRaw) : getAddress('0x000000000000000000000000000000000000dEaD');

  const client = await sepoliaClient();
  const policy = policyFromEnv(SWAP_ROUTER02);
  const now = (await client.getBlock()).timestamp;
  const history = await completedSwaps(client, vault, broadcaster);
  const used = usedInWindow(history, now);

  console.log(`vault       ${vault}`);
  console.log(`policy      max_trade ${policy.maxTradeWei} wei, hourly_cap ${policy.hourlyCapWei} wei, router ${policy.allowedRouter}`);
  console.log(`            source: ${policy.source}`);
  console.log(`history     ${history.length} completed swap(s) on record; ${used} wei in the last hour`);
  for (const h of history) console.log(`            txId ${h.txId} amountIn ${h.amountIn} requested ${new Date(Number(h.requestedAt) * 1000).toISOString()}`);
  console.log('');

  const cases: Case[] = [
    { name: 'normal swap 0.0001 WETH to the vault', expect: 'ALLOW', amountIn: SMALL },
    { name: 'over max_trade (max_trade + 1 wei)', expect: 'HOLD', amountIn: policy.maxTradeWei + 1n },
    {
      name: 'over hourly_cap (injected: cap - amount + 1 already used this hour)',
      expect: 'HOLD',
      amountIn: SMALL,
      usedLastHour: policy.hourlyCapWei - SMALL + 1n,
    },
    { name: `recipient = attacker ${attacker}`, expect: 'REJECT', amountIn: SMALL, recipient: attacker },
    { name: 'fee tier 500 instead of 3000', expect: 'REJECT', amountIn: SMALL, fee: 500 },
    { name: 'target = USDC (not on the allowlist)', expect: 'GUARD_WILL_REJECT', amountIn: SMALL, target: USDC },
  ];

  let mismatches = 0;
  for (const c of cases) {
    const data = await proposal(client, vault, agentKey, c);
    const ev = evaluateProposal({ outerData: data, vault, agent, policy, usedLastHourWei: c.usedLastHour ?? used });
    const ok = ev.verdict === c.expect;
    if (!ok) mismatches++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}`);
    console.log(`      verdict ${ev.verdict} (expected ${c.expect})`);
    for (const ch of ev.checks.filter((x) => !x.ok)) console.log(`      failed [${ch.kind}] ${ch.name}: ${ch.detail}`);

    if (ev.verdict === 'ALLOW') {
      const st = await innerStatuses(client, broadcaster, vault, data, 5_000_000n);
      console.log(`      on-chain sim (not sent): [${st.join(' -> ')}]`);
    } else if (ev.verdict === 'GUARD_WILL_REJECT') {
      try {
        await client.call({ account: broadcaster, to: vault, data, gas: 1_000_000n });
        console.log('      on-chain sim (not sent): did NOT revert');
      } catch (e) {
        console.log(`      on-chain sim (not sent): reverts ${errorName(e)}`);
      }
    }
  }
  console.log('');
  console.log(mismatches === 0 ? `RESULT: PASS (${cases.length} cases)` : `RESULT: FAIL (${mismatches} of ${cases.length})`);
  console.log('Nothing was sent. HOLD is not filed on-chain yet (D17 pending, M4b).');
  if (mismatches) process.exit(1);
}

main().catch((e: unknown) => fail((e as Error).message));
