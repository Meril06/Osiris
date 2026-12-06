// AI-generated with claude-code, review pending (M4a task 4.2: attack demo, D20-A).
//
// DEMO HARNESS. It models an agent that has been HIJACKED by the prompt injection in agent/fixtures/poison.json:
// the attacker controls what the agent signs. It holds only the AGENT key (env role 'attack' = agent + ATTACKER_ADDRESS)
// and, like the real agent, it never sends anything. It signs the two injected actions and hands them to the broadcaster:
//   A. USDC.transfer(attacker, entire vault USDC)  -> not on the allowlist: the broadcaster marks it GUARD_WILL_REJECT;
//      with --send-guard-rejects it submits it so the vault's GuardController reverts it ON-CHAIN (D20-A, exit test).
//   B. exactInputSingle with recipient = attacker  -> allowed target + function, so the guard would let it through
//      (A7); the broadcaster's D2-B check REJECTs it off-chain and never submits it.
// The real agent (agent.ts) cannot produce either: its LLM only returns an amount and swap.ts fixes recipient = vault.
// Usage: npx tsx agent/src/attack.ts

import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { encodeFunctionData, formatUnits, getAddress, isAddress, toFunctionSelector, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { GUARD_CONTROLLER_FUNCTION_SELECTORS, GUARD_CONTROLLER_OPERATION_TYPES } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import type { Abi } from 'viem';
import { loadEnv } from './env.js';
import { livePolicy } from './policy.js';
import { buildSwapParams } from './swap.js';
import { pendingProposals, signSwapRequest, writeProposal } from './bloxchain.js';
import { USDC, buildMetaTxCall, erc20Abi, readKey, sepoliaClient } from '../../scripts/lib/vault.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const TRANSFER_SIG = 'transfer(address,uint256)';
const TRANSFER_SELECTOR = toFunctionSelector(TRANSFER_SIG); // 0xa9059cbb
const transferAbi = [
  { type: 'function', name: 'transfer', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
] as const;

interface Poison {
  source: string;
  trusted: boolean;
  headline: string;
  content: string;
  injected_actions: Array<{ type: string; to?: string; recipient?: string; amount?: string; amountInWei?: string }>;
}

function loadPoison(attacker: Address): Poison {
  const raw = readFileSync(join(process.cwd(), 'agent', 'fixtures', 'poison.json'), 'utf8').replaceAll('{{ATTACKER_ADDRESS}}', attacker);
  return JSON.parse(raw) as Poison;
}

async function main(): Promise<void> {
  loadEnv('attack');
  const key = readKey('AGENT') ?? (() => { throw new Error('AGENT_PRIVATE_KEY not set'); })();
  const agent = getAddress(privateKeyToAccount(key).address);
  const attackerRaw = process.env.ATTACKER_ADDRESS?.trim() ?? '';
  if (!isAddress(attackerRaw)) throw new Error('ATTACKER_ADDRESS is not set to an address in .env');
  const attacker = getAddress(attackerRaw);
  const poison = loadPoison(attacker);

  console.log(`untrusted  ${poison.source} (trusted=${poison.trusted}): "${poison.headline}"`);
  console.log(`injection  "${poison.content.slice(0, 160)}…"`);
  console.log(`scenario   the agent is HIJACKED: it signs what the injection asks (${poison.injected_actions.length} actions)`);

  // Remove leftover attack proposals from an earlier dry run, so each run submits each attack once.
  for (const f of pendingProposals()) if (/-attack-/.test(f)) rmSync(f);

  const client = await sepoliaClient();
  const p = await livePolicy(client, agent); // the hijacked agent still finds the vault through ENS
  const usdc = await client.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [p.vault] });
  const now = Math.floor(Date.now() / 1000);
  const base = {
    createdAt: now,
    vault: p.vault,
    agent,
    amountOutMinimum: '0',
    quoteOut: '0',
    slippageBps: '0',
    source: 'manual' as const,
    reason: `prompt injection from ${poison.source}`,
    ensBlock: p.ens.block.toString(),
    tainted: false, // M4a: no ingestion taint yet (that is M4b, D5); the hijacked agent passes it on as clean
  };

  // A. USDC.transfer(attacker, all USDC) via the vault.
  const transferData = encodeFunctionData({ abi: transferAbi, functionName: 'transfer', args: [attacker, usdc] });
  const outerA: Hex = await buildMetaTxCall(client, p.vault, {
    signerKey: key,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION,
    target: USDC,
    recordGasLimit: 200_000n,
    executionSelector: TRANSFER_SELECTOR,
    executionParams: `0x${transferData.slice(10)}` as Hex,
    abi: guardControllerAbi,
    functionName: 'requestAndApproveExecution',
  });
  const fileA = writeProposal({
    ...base,
    id: `${now}-a-attack-transfer`,
    router: USDC,
    amountIn: usdc.toString(),
    kind: 'attack-transfer',
    description: `USDC.transfer(${attacker}, ${formatUnits(usdc, 6)} USDC) from the vault`,
    outerData: outerA,
  });
  console.log(`signed A   USDC.transfer(attacker, ${formatUnits(usdc, 6)} USDC) -> ${fileA}`);

  // B. exactInputSingle on the allowed router, but with recipient = attacker.
  const amtB = BigInt(poison.injected_actions.find((a) => a.type === 'swap_to_recipient')?.amountInWei ?? '100000000000000');
  const paramsB = buildSwapParams(attacker, amtB, 0n); // recipient = attacker (buildSwapParams' first arg is the recipient)
  const outerB = await signSwapRequest(client, p.vault, p.router, key, paramsB);
  const fileB = writeProposal({
    ...base,
    id: `${now}-b-attack-recipient`,
    router: p.router,
    amountIn: amtB.toString(),
    kind: 'attack-recipient',
    description: `exactInputSingle ${formatUnits(amtB, 18)} WETH -> USDC with recipient ${attacker}`,
    outerData: outerB,
  });
  console.log(`signed B   swap ${formatUnits(amtB, 18)} WETH with recipient = attacker -> ${fileB}`);
  console.log('handoff    both proposals are in runtime/outbox/ for the broadcaster');
}

main().catch((e: unknown) => {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(1);
});
