// AI-generated with claude-code, review pending (M3 task 3.4: broadcaster checks and submits agent proposals).
//
// Separate process; holds ONLY BROADCASTER_PRIVATE_KEY (env.ts). For each proposal in runtime/outbox/:
//   1. re-resolve ENS (no cache); the proposal's vault must be the vault guard.<name> points to now
//   2. the signer must be a wallet of the vault's on-chain AGENT role
//   3. D1-B/D2-B policy (scripts/lib/policy.ts) with the stricter of ENS and POLICY_* caps (mismatch is printed)
//   4. ALLOW: simulate with logs (eth_simulateV1), send only if the inner status is COMPLETED
//      REVIEW HOLD (M4b, D5 + D17-A + D21-A): a TAINTED proposal (built right after untrusted input) that would otherwise
//      be ALLOWed, or a policy HOLD (over max_trade / hourly_cap, D1-B), is NOT executed. The broadcaster files the same
//      swap with GuardController.executeWithTimeLock: the vault records it as a PENDING request (TransactionEvent,
//      D4) that only the OWNER can approve or cancel (scripts/hold-review.ts). The guard still checks target + function.
//      REJECT / GUARD_WILL_REJECT: never filed as a hold.
// Default is dry-run; `--send` submits ALLOW proposals. `--send-guard-rejects` (M4a demo, D20-A) also submits
// proposals the guard will reject, so the rejection is recorded on-chain.
// Usage: npx tsx agent/src/broadcaster.ts [--send] [--send-guard-rejects] [--latest | --latest-batch | --file <proposal.json>]

import { createWalletClient, decodeFunctionData, encodeFunctionData, formatUnits, getAddress, http, type Abi, type Address, type Hex } from 'viem';
import { GUARD_CONTROLLER_OPERATION_TYPES } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { loadEnv } from './env.js';
import { requirePolicy, resolveGuard } from './ens.js';
import { archiveProposal, pendingProposals, readProposal, type Proposal } from './bloxchain.js';
import {
  AGENT_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  SWAP_ROUTER02,
  USDC,
  WETH,
  basicAccountAbi,
  erc20Abi,
  errorName,
  innerStatuses,
  broadcasterKeyFor,
  rpcUrl,
  sepoliaClient,
  txEvents,
  withRetry,
} from '../../scripts/lib/vault.js';
import { completedSwaps, evaluateProposal, policyFromEnv, usedInWindow } from '../../scripts/lib/policy.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const MAX_AGE_S = 50 * 60; // signed meta-tx deadline is ~60 min after signing

async function handle(file: string, send: boolean, sendGuardRejects: boolean): Promise<void> {
  const prop: Proposal = readProposal(file);
  const client = await sepoliaClient();
  const result: Record<string, unknown> = { at: new Date().toISOString(), mode: send ? 'send' : 'dry-run' };
  const finish = (verdict: string, extra: Record<string, unknown> = {}) => {
    Object.assign(result, { verdict }, extra);
    console.log(`result     ${verdict}${extra.note ? `: ${extra.note}` : ''}`);
    if (send) archiveProposal(file, prop, result); // dry-run leaves the proposal in the outbox
  };

  const what = prop.description ?? `swap ${formatUnits(BigInt(prop.amountIn), 18)} WETH`;
  console.log(`proposal   ${prop.id} from ${prop.agent} (${prop.kind ?? 'swap'}, ${prop.source}${prop.model ? `, ${prop.model}` : ''}): ${what}; "${prop.reason}"`);
  const age = Math.floor(Date.now() / 1000) - prop.createdAt;
  if (age > MAX_AGE_S) return finish('EXPIRED', { note: `signed ${age}s ago; meta-tx deadline is near or past` });

  // 1. ENS, fresh.
  const ens = await resolveGuard(client);
  const ensPolicy = requirePolicy(ens);
  // M6: use the BROADCASTER key (gen 1 or 2) that is a broadcaster of the vault ENS points to now.
  const bk = await broadcasterKeyFor(client, ensPolicy.vault);
  if (!bk) return finish('REJECT', { note: `no BROADCASTER key in .env is a broadcaster of ${ensPolicy.vault}` });
  const key = bk.key;
  const broadcaster = bk.address;
  if (ensPolicy.vault !== getAddress(prop.vault)) return finish('REJECT', { note: `guard now points to ${ensPolicy.vault}, proposal is for ${prop.vault}` });

  // 2. Signer must hold the vault's AGENT role (on-chain truth; no agent key or address config needed here).
  // A deleted AGENT role (after retire, REMOVE_ROLE) may make this lookup revert: treat as "no agent wallets".
  const agents = ((await withRetry(() =>
    client.readContract({ address: ensPolicy.vault, abi: basicAccountAbi, functionName: 'getAuthorizedWallets', args: [AGENT_ROLE], account: broadcaster }),
  ).catch(() => [])) as Address[]);
  const agent = getAddress(prop.agent);
  if (!agents.map((a) => getAddress(a)).includes(agent)) {
    console.log(`verdict    REJECT: ${agent} is not in the vault's AGENT role (revoked or never granted)`);
    // M5 demo (post-retire): with --send-guard-rejects the vault itself rejects it on-chain.
    if (sendGuardRejects) return guardReject(client, key, broadcaster, ensPolicy.vault, prop, send, finish);
    return finish('REJECT', { note: `${agent} is not in the vault's AGENT role` });
  }

  // 3. Policy: stricter of ENS and the broadcaster's own POLICY_* values (D1-B).
  const local = policyFromEnv(SWAP_ROUTER02);
  if (local.maxTradeWei !== ensPolicy.maxTradeWei || local.hourlyCapWei !== ensPolicy.hourlyCapWei) {
    console.log(`WARN       ENS caps (${ensPolicy.maxTradeWei}/${ensPolicy.hourlyCapWei}) != broadcaster caps (${local.maxTradeWei}/${local.hourlyCapWei}, ${local.source}); using the stricter`);
  }
  const policy = {
    maxTradeWei: local.maxTradeWei < ensPolicy.maxTradeWei ? local.maxTradeWei : ensPolicy.maxTradeWei,
    hourlyCapWei: local.hourlyCapWei < ensPolicy.hourlyCapWei ? local.hourlyCapWei : ensPolicy.hourlyCapWei,
    allowedRouter: SWAP_ROUTER02, // what the on-chain guard allows; ENS allowed_router is compared by ens:check
    source: 'min(ENS, broadcaster)',
  };
  const now = (await client.getBlock()).timestamp;
  const used = usedInWindow(await completedSwaps(client, ensPolicy.vault, broadcaster), now);
  const ev = evaluateProposal({ outerData: prop.outerData, vault: ensPolicy.vault, agent, policy, usedLastHourWei: used });
  for (const c of ev.checks.filter((x) => !x.ok)) console.log(`failed     [${c.kind}] ${c.name}: ${c.detail}`);
  console.log(`verdict    ${ev.verdict} (hour used ${used} wei, caps ${policy.maxTradeWei}/${policy.hourlyCapWei})`);
  if (ev.verdict === 'GUARD_WILL_REJECT') return guardReject(client, key, broadcaster, ensPolicy.vault, prop, send && sendGuardRejects, finish);
  if (ev.verdict === 'HOLD' || (ev.verdict === 'ALLOW' && prop.tainted)) {
    const why = ev.verdict === 'HOLD' ? `policy hold: ${ev.checks.filter((c) => c.kind === 'hold' && !c.ok).map((c) => c.name).join(', ')}` : `input taint: proposal built right after untrusted input (${prop.taintSource ?? 'unknown source'})`;
    return fileHold(client, key, broadcaster, ensPolicy.vault, prop, why, send, finish);
  }
  if (ev.verdict !== 'ALLOW') return finish(ev.verdict, { note: 'not submitted' });

  // 4. Simulate the exact tx; send only if the inner execution completes.
  const est = await client.estimateGas({ account: broadcaster, to: ensPolicy.vault, data: prop.outerData });
  const gas = est * 2n;
  const statuses = await innerStatuses(client, broadcaster, ensPolicy.vault, prop.outerData, gas);
  console.log(`inner sim  gas ${gas}: [${statuses.join(' -> ')}]`);
  if (statuses[statuses.length - 1] !== 'COMPLETED') return finish('SIM_FAILED', { note: 'inner execution would not complete; not submitted', statuses });
  if (!send) return finish('ALLOW (dry-run)', { note: 'not sent; run with --send' });

  const usdcBefore = await client.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [ensPolicy.vault] });
  const wallet = createWalletClient({ account: privateKeyToAccount(key), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: ensPolicy.vault, data: prop.outerData, gas });
  const receipt = await client.waitForTransactionReceipt({ hash });
  const [usdcAfter, wethAfter] = await Promise.all([
    client.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [ensPolicy.vault] }),
    client.readContract({ address: WETH, abi: erc20Abi, functionName: 'balanceOf', args: [ensPolicy.vault] }),
  ]);
  console.log(`tx         ${hash}`);
  console.log(`link       https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`receipt    ${receipt.status}, gasUsed ${receipt.gasUsed}`);
  console.log(`vault      USDC ${formatUnits(usdcBefore, 6)} -> ${formatUnits(usdcAfter, 6)}; WETH now ${formatUnits(wethAfter, 18)}`);
  const ok = receipt.status === 'success' && usdcAfter > usdcBefore;
  finish(ok ? 'SENT' : 'SENT_BUT_NO_USDC', { tx: hash, receipt: receipt.status, usdcBefore: usdcBefore.toString(), usdcAfter: usdcAfter.toString() });
  if (!ok) process.exitCode = 1;
}

// M4b review hold. The agent-signed meta-tx is NOT used (it would execute at once). The broadcaster re-files the same,
// already policy-checked swap (target, function, params decoded from the proposal) with executeWithTimeLock; the vault
// stores it as PENDING with a timelock. Requester on-chain = BROADCASTER; the agent + reason stay in the result file.
const HOLD_MIN_GAS = 3_000_000n; // filing measured at ~1.99M (evidence/LOG.md, D21-A)
async function fileHold(
  client: Awaited<ReturnType<typeof sepoliaClient>>,
  key: `0x${string}`,
  broadcaster: Address,
  vault: Address,
  prop: Proposal,
  why: string,
  send: boolean,
  finish: (verdict: string, extra?: Record<string, unknown>) => void,
): Promise<void> {
  const { args } = decodeFunctionData({ abi: guardControllerAbi, data: prop.outerData });
  const rec = (args as unknown as [{ txRecord: { params: { target: Address; value: bigint; executionSelector: Hex; executionParams: Hex; gasLimit: bigint } } }])[0].txRecord.params;
  if (getAddress(rec.target) !== SWAP_ROUTER02 || rec.executionSelector.toLowerCase() !== EXACT_INPUT_SINGLE_SELECTOR.toLowerCase() || rec.value !== 0n) {
    return finish('REJECT', { note: 'hold refused: not a plain exactInputSingle on SwapRouter02' });
  }
  console.log(`hold       ${why}`);
  const data = encodeFunctionData({
    abi: guardControllerAbi,
    functionName: 'executeWithTimeLock',
    args: [SWAP_ROUTER02, 0n, EXACT_INPUT_SINGLE_SELECTOR, rec.executionParams, rec.gasLimit, GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION],
  });
  let gas = HOLD_MIN_GAS;
  try {
    const est = (await client.estimateGas({ account: broadcaster, to: vault, data })) * 3n / 2n;
    if (est > gas) gas = est;
  } catch (e) {
    return finish('HOLD_FAILED', { note: `filing would revert: ${errorName(e)}; nothing sent`, why });
  }
  const statuses = await innerStatuses(client, broadcaster, vault, data, gas);
  console.log(`hold sim   gas ${gas}: [${statuses.join(' -> ')}]`);
  if (statuses[statuses.length - 1] !== 'PENDING') return finish('HOLD_FAILED', { note: 'simulation did not create a PENDING request; nothing sent', why, statuses });
  if (!send) return finish('HOLD (dry-run)', { note: 'would be filed on-chain as a PENDING review hold; run with --send', why });

  const wallet = createWalletClient({ account: privateKeyToAccount(key), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: vault, data, gas });
  const receipt = await client.waitForTransactionReceipt({ hash });
  const ev = txEvents(receipt.logs).find((e) => e.status === 'PENDING');
  console.log(`tx         ${hash}`);
  console.log(`link       https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`receipt    ${receipt.status}, gasUsed ${receipt.gasUsed}; vault txId ${ev?.txId ?? '?'} PENDING (owner: npm run hold:list)`);
  const ok = receipt.status === 'success' && !!ev;
  finish(ok ? 'HELD_ONCHAIN' : 'HOLD_FAILED', { tx: hash, receipt: receipt.status, holdTxId: ev?.txId.toString(), why });
  if (!ok) process.exitCode = 1;
}

// D20-A (M4a demo): a proposal whose target/function is not on the allowlist. Normally it is never submitted.
// With --send-guard-rejects it is submitted with fixed gas (no pre-simulation, which would fail) so the vault's
// GuardController reverts it ON-CHAIN: the reverted tx is the on-chain record of the blocked attempt (D4).
const GUARD_REJECT_GAS = 1_000_000n;
async function guardReject(
  client: Awaited<ReturnType<typeof sepoliaClient>>,
  key: `0x${string}`,
  broadcaster: Address,
  vault: Address,
  prop: Proposal,
  submit: boolean,
  finish: (verdict: string, extra?: Record<string, unknown>) => void,
): Promise<void> {
  let simulated = 'did NOT revert';
  try {
    await client.call({ account: broadcaster, to: vault, data: prop.outerData, gas: GUARD_REJECT_GAS });
  } catch (e) {
    simulated = `reverts ${errorName(e)}`;
  }
  console.log(`guard sim  ${simulated}`);
  if (!submit) return finish('GUARD_WILL_REJECT', { note: 'not submitted (demo: --send --send-guard-rejects submits it so the guard reverts it on-chain)', simulated });
  if (!simulated.startsWith('reverts')) return finish('GUARD_WILL_REJECT', { note: 'simulation did not revert; refusing to submit', simulated });
  const wallet = createWalletClient({ account: privateKeyToAccount(key), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: vault, data: prop.outerData, gas: GUARD_REJECT_GAS });
  const receipt = await client.waitForTransactionReceipt({ hash });
  let reason = 'unknown';
  try {
    await client.call({ account: broadcaster, to: vault, data: prop.outerData, blockNumber: receipt.blockNumber - 1n });
  } catch (e) {
    reason = errorName(e);
  }
  console.log(`tx         ${hash}`);
  console.log(`link       https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`receipt    ${receipt.status}, gasUsed ${receipt.gasUsed}, revert ${reason}`);
  finish(receipt.status === 'reverted' ? 'GUARD_REJECTED_ONCHAIN' : 'UNEXPECTED_SUCCESS', { tx: hash, receipt: receipt.status, revert: reason });
  if (receipt.status !== 'reverted') process.exitCode = 1;
}

async function main(): Promise<void> {
  loadEnv('broadcaster');
  const send = process.argv.includes('--send');
  const sendGuardRejects = process.argv.includes('--send-guard-rejects');
  const fi = process.argv.indexOf('--file');
  const all = pendingProposals();
  // --latest: only the newest proposal (used by agent:once, so an older leftover proposal is never sent by accident)
  // --latest-batch: every proposal from the newest agent run (attack.ts writes two with the same createdAt), so
  // leftovers from earlier dry runs are never sent by attack:once.
  const latest = process.argv.includes('--latest');
  const batch = process.argv.includes('--latest-batch');
  const newestAt = all.length ? readProposal(all[all.length - 1]!).createdAt : 0;
  const files =
    fi >= 0 ? [process.argv[fi + 1] ?? ''] : latest ? all.slice(-1) : batch ? all.filter((f) => readProposal(f).createdAt === newestAt) : all;
  if ((latest || batch) && files[0]) {
    const age = Math.floor(Date.now() / 1000) - readProposal(files[0]).createdAt;
    if (age > 300) {
      console.log(`broadcaster: newest proposal is ${age}s old, not from this agent run; nothing to do`);
      return;
    }
  }
  if (files.length === 0) {
    console.log('broadcaster: no proposals in runtime/outbox');
    return;
  }
  for (const f of files) {
    try {
      await handle(f, send, sendGuardRejects);
    } catch (e) {
      console.error(`ERROR ${f}: ${errorName(e) !== 'empty' ? errorName(e) : (e as Error).message}`);
      process.exitCode = 1;
    }
  }
}

main();
