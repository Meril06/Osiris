// AI-generated with claude-code, review pending (M5 task 5.1: retire vault-01, D7-B + D16-C).
//
// RUN BY THE OWNER ONLY (CLAUDE.md §2.4, §2.7a). Loads only OWNER_PRIVATE_KEY (signs) and BROADCASTER_PRIVATE_KEY
// (submits, D16-C); never the agent key. D7-B: one script, two transactions, roles first:
//   tx 1  role batch : REVOKE_WALLET every AGENT wallet; REMOVE_FUNCTION_FROM_ROLE for the revocable AGENT
//                      permissions, the BROADCASTER exactInputSingle/approve execute permissions and the OWNER approve
//                      permission; then REMOVE_ROLE AGENT (the grant on the protected requestAndApproveExecution is not
//                      revocable, GrantNotRevocable, so the role itself is deleted). The agent is cut off from this block on.
//   tx 2  guard batch: REMOVE_TARGET_FROM_WHITELIST for every whitelisted target (allowlist cleared), then
//                      UNREGISTER_FUNCTION(exactInputSingle) and (approve) with safeRemoval = true. safeRemoval only
//                      succeeds once no role references the function, which is why tx 1 must land first.
// Refuses to run if the vault has pending requests: the OWNER cancels any review hold first (D21-A made that possible).
// D21-A: also removes the OWNER exactInputSingle grant (approve/cancel a hold) so UNREGISTER(safeRemoval) succeeds.
// Default DRY-RUN: simulates tx 1 (inner status) and previews tx 2's allowlist removal. `--send` sends tx 1, checks it,
// then builds, simulates and sends tx 2. Each send requires the simulated inner status COMPLETED.
// ENS (§2.7d: vault-01 status=RETIRED etc.) is NOT written here: the owner does that in the ENS app.
// Usage: npx tsx scripts/retire.ts [--vault 0x...] [--send]

import { createWalletClient, getAddress, http, type Address, type Hex, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  GUARD_CONTROLLER_OPERATION_TYPES,
  GuardConfigActionType,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  RoleConfigActionType,
  encodeRemoveFunctionFromRole,
  encodeRemoveRole,
  encodeRemoveTargetFromWhitelist,
  encodeRevokeWallet,
  encodeUnregisterFunction,
  guardConfigBatchExecutionParams,
  roleConfigBatchExecutionParams,
} from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };
import type { Abi } from 'viem';
import { loadEnv } from '../agent/src/env.js';
import {
  AGENT_ROLE,
  APPROVE_SELECTOR,
  BROADCASTER_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  GAS_GUARD,
  GAS_ROLE,
  OWNER_ROLE,
  buildMetaTxCall,
  errorName,
  fail,
  fnOf,
  innerStatuses,
  permBitmap,
  broadcasterKeyFor,
  readKey,
  readSnapshot,
  roleOf,
  rpcUrl,
  sepoliaClient,
  vaultArg,
  type VaultSnapshot,
} from './lib/vault.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const runtimeRbacAbi = runtimeRbacAbiJson as unknown as Abi;

interface Batch {
  label: string;
  names: string[];
  gas: bigint;
  build: () => Promise<Hex>;
}

function roleBatch(client: PublicClient, vault: Address, ownerKey: Hex, s: VaultSnapshot): Batch | undefined {
  const actions: { actionType: RoleConfigActionType; data: Hex }[] = [];
  const names: string[] = [];
  const agentRole = roleOf(s, AGENT_ROLE);
  for (const w of agentRole?.wallets ?? []) {
    actions.push({ actionType: RoleConfigActionType.REVOKE_WALLET, data: encodeRevokeWallet(client, vault, AGENT_ROLE, w) });
    names.push(`REVOKE_WALLET AGENT ${w}`);
  }
  for (const p of agentRole?.perms ?? []) {
    // Grants on protected system functions (requestAndApproveExecution) are not revocable (GrantNotRevocable);
    // REMOVE_ROLE below deletes the whole role instead, which takes those grants with it.
    if (fnOf(s, p.selector)?.isGrantRevocable === false) {
      names.push(`(skip: grant on ${p.selector} is not revocable; removed with the role)`);
      continue;
    }
    actions.push({ actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(client, vault, AGENT_ROLE, p.selector) });
    names.push(`REMOVE_FUNCTION_FROM_ROLE AGENT ${p.selector}`);
  }
  // D21-A added OWNER exactInputSingle (approve/cancel a hold); it must go too or UNREGISTER(safeRemoval) fails.
  // BROADCASTER executeWithTimeLock (D17-A) is a protected, non-revocable grant; it is harmless once exactInputSingle is gone.
  const extra: Array<[string, Hex, Hex]> = [
    ['BROADCASTER', BROADCASTER_ROLE, EXACT_INPUT_SINGLE_SELECTOR],
    ['BROADCASTER', BROADCASTER_ROLE, APPROVE_SELECTOR],
    ['OWNER', OWNER_ROLE, EXACT_INPUT_SINGLE_SELECTOR],
    ['OWNER', OWNER_ROLE, APPROVE_SELECTOR],
  ];
  for (const [label, hash, sel] of extra) {
    if (permBitmap(roleOf(s, hash), sel) === undefined) continue;
    actions.push({ actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(client, vault, hash, sel) });
    names.push(`REMOVE_FUNCTION_FROM_ROLE ${label} ${sel}`);
  }
  if (agentRole) {
    actions.push({ actionType: RoleConfigActionType.REMOVE_ROLE, data: encodeRemoveRole(client, vault, AGENT_ROLE) });
    names.push('REMOVE_ROLE AGENT (deletes the role and its remaining non-revocable grant)');
  }
  if (actions.length === 0) return undefined;
  return {
    label: 'tx 1 (role batch: revoke the agent)',
    names,
    gas: GAS_ROLE,
    build: () =>
      buildMetaTxCall(client, vault, {
        signerKey: ownerKey,
        handlerSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
        operationType: RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH,
        target: vault,
        recordGasLimit: 8_000_000n,
        executionSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
        executionParams: roleConfigBatchExecutionParams(client, vault, actions),
        abi: runtimeRbacAbi,
        functionName: 'roleConfigBatchRequestAndApprove',
      }),
  };
}

function guardBatch(client: PublicClient, vault: Address, ownerKey: Hex, s: VaultSnapshot, withUnregister: boolean): Batch | undefined {
  const actions: { actionType: GuardConfigActionType; data: Hex }[] = [];
  const names: string[] = [];
  for (const f of s.functions.filter((x) => x.targets.length > 0)) {
    for (const t of f.targets) {
      actions.push({ actionType: GuardConfigActionType.REMOVE_TARGET_FROM_WHITELIST, data: encodeRemoveTargetFromWhitelist(client, vault, f.selector, t) });
      names.push(`REMOVE_TARGET_FROM_WHITELIST ${f.signature.split('(')[0]} -> ${t}`);
    }
  }
  if (withUnregister) {
    for (const sel of [EXACT_INPUT_SINGLE_SELECTOR, APPROVE_SELECTOR]) {
      if (!fnOf(s, sel)) continue;
      actions.push({ actionType: GuardConfigActionType.UNREGISTER_FUNCTION, data: encodeUnregisterFunction(client, vault, sel, true) });
      names.push(`UNREGISTER_FUNCTION ${sel} (safeRemoval)`);
    }
  }
  if (actions.length === 0) return undefined;
  return {
    label: withUnregister ? 'tx 2 (guard batch: clear the allowlist)' : 'tx 2 preview (allowlist removal only)',
    names,
    gas: GAS_GUARD,
    build: () =>
      buildMetaTxCall(client, vault, {
        signerKey: ownerKey,
        handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
        operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_CONFIG_BATCH,
        target: vault,
        recordGasLimit: 8_000_000n,
        executionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR,
        executionParams: guardConfigBatchExecutionParams(client, vault, actions),
        abi: guardControllerAbi,
        functionName: 'guardConfigBatchRequestAndApprove',
      }),
  };
}

async function run(client: PublicClient, vault: Address, broadcaster: Address, broadcasterKey: Hex, b: Batch, send: boolean): Promise<string | undefined> {
  console.log(`\n== ${b.label} ==`);
  for (const n of b.names) console.log(`  ${n}`);
  const data = await b.build();
  try {
    await client.call({ account: broadcaster, to: vault, data, gas: b.gas });
  } catch (e) {
    fail(`outer simulation reverts ${errorName(e)}; nothing sent`);
  }
  const st = await innerStatuses(client, broadcaster, vault, data, b.gas);
  console.log(`  inner sim   gas ${b.gas}: [${st.join(' -> ')}]`);
  if (st[st.length - 1] !== 'COMPLETED') fail(`inner execution would end ${st[st.length - 1] ?? 'NONE'}; nothing sent`);
  if (!send) return undefined;
  const wallet = createWalletClient({ account: privateKeyToAccount(broadcasterKey), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: vault, data, gas: b.gas });
  const receipt = await client.waitForTransactionReceipt({ hash });
  console.log(`  tx          ${hash}`);
  console.log(`  link        https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`  receipt     ${receipt.status}, gasUsed ${receipt.gasUsed}`);
  if (receipt.status !== 'success') fail('transaction reverted');
  return hash;
}

async function main(): Promise<void> {
  loadEnv('owner');
  const send = process.argv.includes('--send');
  const ownerKey = readKey('OWNER') ?? fail('OWNER_PRIVATE_KEY required (owner signs the retire)');
  const owner = getAddress(privateKeyToAccount(ownerKey).address);
  const vault = vaultArg();
  const client = await sepoliaClient();
  const bk = (await broadcasterKeyFor(client, vault)) ?? fail('no BROADCASTER key in .env is a broadcaster of this vault');
  const broadcasterKey = bk.key;
  const broadcaster = bk.address;

  console.log(`retire ${send ? '(SEND)' : '(dry-run)'}  vault ${vault}`);
  let s = await readSnapshot(client, vault, broadcaster, []);
  if (s.owner !== owner) fail(`vault owner is ${s.owner}, not the OWNER key`);
  if (!s.broadcasters.includes(broadcaster)) fail('BROADCASTER key is not a broadcaster of this vault');
  if (s.pending.length > 0) fail(`vault has pending requests ${s.pending.join(', ')} (review holds); the OWNER cancels them first`);
  console.log(`state       AGENT wallets: ${roleOf(s, AGENT_ROLE)?.wallets.join(', ') || 'none'}; whitelisted functions: ${s.functions.filter((f) => f.targets.length).length}`);

  const tx1 = roleBatch(client, vault, ownerKey, s);
  const h1 = tx1 ? await run(client, vault, broadcaster, broadcasterKey, tx1, send) : (console.log('\ntx 1: nothing to revoke'), undefined);

  if (!send) {
    const preview = guardBatch(client, vault, ownerKey, s, false);
    if (preview) await run(client, vault, broadcaster, broadcasterKey, preview, false);
    console.log('\n  note: UNREGISTER_FUNCTION (safeRemoval) can only be simulated after tx 1 lands; --send simulates it then.');
    console.log('\nDry-run only. To retire, the OWNER runs: npx tsx scripts/retire.ts --send');
    return;
  }

  s = await readSnapshot(client, vault, broadcaster, []);
  if (roleOf(s, AGENT_ROLE)) fail('tx 1 landed but the AGENT role still exists; stopping');
  console.log('  check       AGENT role removed (agent cut off)');

  const tx2 = guardBatch(client, vault, ownerKey, s, true);
  const h2 = tx2 ? await run(client, vault, broadcaster, broadcasterKey, tx2, true) : (console.log('\ntx 2: allowlist already empty'), undefined);

  s = await readSnapshot(client, vault, broadcaster, []);
  const left = s.functions.filter((f) => f.targets.length > 0);
  console.log(`\nRETIRED     tx1 ${h1 ?? '-'}  tx2 ${h2 ?? '-'}`);
  console.log(`check       allowlist entries left: ${left.length}; AGENT wallets: ${roleOf(s, AGENT_ROLE)?.wallets.length ?? 0}`);
  console.log('next        ENS (owner, ENS app): vault-01.<name> status=RETIRED (+ flagged_recipient, incident_hash per §2.7d)');
  if (left.length > 0) process.exitCode = 1;
}

main().catch((e: unknown) => fail((e as Error).message));
