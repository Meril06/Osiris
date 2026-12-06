// AI-generated with claude-code, review pending (M3 task 3.4: AGENT-signed Bloxchain request + agent/broadcaster handoff).
//
// The agent signs an EIP-712 meta-transaction for GuardController.requestAndApproveExecution (the flow proven in
// M0, vault-01 txId 9). It does NOT send anything: the signed call is written to runtime/outbox/ and the
// broadcaster (a separate process holding only BROADCASTER_PRIVATE_KEY) checks and submits it.

import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Address, type Hex, type PublicClient } from 'viem';
import { GUARD_CONTROLLER_FUNCTION_SELECTORS, GUARD_CONTROLLER_OPERATION_TYPES } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import type { Abi } from 'viem';
import { EXACT_INPUT_SINGLE_SELECTOR, buildMetaTxCall } from '../../scripts/lib/vault.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const SWAP_RECORD_GAS = 500_000n; // signed record gasLimit used for the M0 swap (txId 9, COMPLETED)

export async function signSwapRequest(client: PublicClient, vault: Address, router: Address, agentKey: Hex, executionParams: Hex): Promise<Hex> {
  return buildMetaTxCall(client, vault, {
    signerKey: agentKey,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION,
    target: router,
    recordGasLimit: SWAP_RECORD_GAS,
    executionSelector: EXACT_INPUT_SINGLE_SELECTOR,
    executionParams,
    abi: guardControllerAbi,
    functionName: 'requestAndApproveExecution',
  });
}

// ----------------------------------------------------------------------------- outbox (agent -> broadcaster)

export interface Proposal {
  id: string;
  createdAt: number; // unix seconds; the signed meta-tx deadline is createdAt + ~3600
  vault: Address;
  router: Address;
  agent: Address;
  amountIn: string;
  amountOutMinimum: string;
  quoteOut: string;
  slippageBps: string;
  source: 'llm' | 'manual';
  model?: string;
  reason: string;
  ensBlock: string;
  tainted: boolean; // D5: set by the ingestion layer for untrusted input; market data from chain is untainted
  taintSource?: string; // M4b: which untrusted input set the flag (e.g. market-news-feed)
  kind?: 'swap' | 'attack-transfer' | 'attack-recipient' | 'post-retire'; // attack-*/post-retire: demo harnesses only
  description?: string;
  outerData: Hex;
}

const ROOT = join(process.cwd(), 'runtime');
export const OUTBOX = join(ROOT, 'outbox');
export const DONE = join(ROOT, 'processed');

export function writeProposal(p: Proposal): string {
  mkdirSync(OUTBOX, { recursive: true });
  const file = join(OUTBOX, `${p.id}.json`);
  writeFileSync(file, JSON.stringify(p, null, 2));
  return file;
}

export function pendingProposals(): string[] {
  try {
    return readdirSync(OUTBOX)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => join(OUTBOX, f));
  } catch {
    return [];
  }
}

export function readProposal(file: string): Proposal {
  return JSON.parse(readFileSync(file, 'utf8')) as Proposal;
}

export function archiveProposal(file: string, p: Proposal, result: Record<string, unknown>): void {
  mkdirSync(DONE, { recursive: true });
  writeFileSync(join(DONE, `${p.id}.result.json`), JSON.stringify({ ...result, proposalId: p.id }, null, 2));
  renameSync(file, join(DONE, `${p.id}.json`));
}
