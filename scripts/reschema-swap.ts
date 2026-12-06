// AI-generated with claude-code, review pending (M4b, D21-A approved 2026-12-06 by owner).
//
// RUN BY THE OWNER ONLY. Loads OWNER_PRIVATE_KEY (signs) and BROADCASTER_PRIVATE_KEY (submits, as D16-C); never the
// agent key. Makes a held swap resolvable: vault-01's exactInputSingle schema supports only actions 0, 3, 6, so a
// held request could never be approved or cancelled (docs/DECISIONS.md D21). There is no "update schema" action, so:
//   tx 1  role batch : REMOVE_FUNCTION_FROM_ROLE exactInputSingle from every role that holds it (all revocable)
//   tx 2  guard batch: UNREGISTER_FUNCTION(exactInputSingle, safeRemoval) + REGISTER_FUNCTION(exactInputSingle, all 9
//                      actions). The SwapRouter02 whitelist entry is kept: unregister does not clear
//                      functionTargetWhitelist (EngineBlox.sol:1323), and the script checks it afterwards.
//   tx 3  role batch : re-grant exactInputSingle
//                        AGENT        SIGN_META_REQUEST_AND_APPROVE                      (unchanged: signs swaps)
//                        BROADCASTER  EXECUTE_META_REQUEST_AND_APPROVE (unchanged) + EXECUTE_TIME_DELAY_REQUEST
//                                     (files a hold, D17-A) + EXECUTE_META_APPROVE / EXECUTE_META_CANCEL (submits the
//                                     owner's signed decision)
//                        OWNER        SIGN_META_APPROVE / SIGN_META_CANCEL (decides a hold, no timelock wait) +
//                                     EXECUTE_TIME_DELAY_APPROVE / EXECUTE_TIME_DELAY_CANCEL (direct path)
//                      and BROADCASTER EXECUTE_TIME_DELAY_REQUEST on the executeWithTimeLock handler.
//                      The AGENT gets nothing new: it can never approve or cancel.
// Trading is off between tx 1 and tx 3 (a few blocks). Refuses if anything is pending.
// Idempotent: tx 1 + 2 are skipped when the schema already supports all actions; tx 3 adds only missing grants.
//
// Default DRY-RUN: replays all three batches in one simulated block from the vault's own address (no signature
// needed, nothing sent) and reads the result back; then signs tx 1 and checks its inner status at the real gas limit.
// `--send`: sends tx 1, 2, 3 in order; each must simulate inner COMPLETED first. Then verifies the final state.
// Usage: npx tsx scripts/reschema-swap.ts [--vault 0x...] [--send]

import { createWalletClient, decodeFunctionResult, encodeFunctionData, getAddress, http, parseAbi, parseEventLogs, type Abi, type Address, type Hex, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  ENGINE_BLOX_EVENTS_ABI,
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  GUARD_CONTROLLER_OPERATION_TYPES,
  GuardConfigActionType,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  RoleConfigActionType,
  TxAction,
  createBitmapFromActions,
  encodeAddFunctionToRole,
  encodeRegisterFunction,
  encodeRemoveFunctionFromRole,
  encodeUnregisterFunction,
  guardConfigBatchExecutionParams,
  roleConfigBatchExecutionParams,
  txStatusName,
} from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };
import { loadEnv } from '../agent/src/env.js';
import {
  AGENT_ROLE,
  BROADCASTER_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  EXACT_INPUT_SINGLE_SIG,
  GAS_GUARD,
  GAS_ROLE,
  OWNER_ROLE,
  SWAP_ACTIONS,
  SWAP_GRANTS,
  SWAP_ROUTER02,
  USDC,
  WETH,
  basicAccountAbi,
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
  walletAddress,
  type VaultSnapshot,
} from './lib/vault.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const runtimeRbacAbi = runtimeRbacAbiJson as unknown as Abi;
const FULL = createBitmapFromActions(SWAP_ACTIONS as never);

type RoleAction = { actionType: RoleConfigActionType; data: Hex };
type GuardAction = { actionType: GuardConfigActionType; data: Hex };

interface Plan {
  tx1: { names: string[]; actions: RoleAction[] } | undefined;
  tx2: { names: string[]; actions: GuardAction[] } | undefined;
  tx3: { names: string[]; actions: RoleAction[] } | undefined;
}

const ROLE_LABEL: Record<string, string> = { [AGENT_ROLE]: 'AGENT', [BROADCASTER_ROLE]: 'BROADCASTER', [OWNER_ROLE]: 'OWNER' };

function plan(c: PublicClient, vault: Address, s: VaultSnapshot): Plan {
  const swap = fnOf(s, EXACT_INPUT_SINGLE_SELECTOR) ?? fail('exactInputSingle is not registered on this vault (run setup-vault.ts instead)');
  const reschema = swap.supportedBitmap !== FULL;

  let tx1: Plan['tx1'];
  let tx2: Plan['tx2'];
  if (reschema) {
    const names: string[] = [];
    const actions: RoleAction[] = [];
    for (const r of s.roles) {
      if (permBitmap(r, EXACT_INPUT_SINGLE_SELECTOR) === undefined) continue;
      actions.push({ actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(c, vault, r.hash, EXACT_INPUT_SINGLE_SELECTOR) });
      names.push(`REMOVE_FUNCTION_FROM_ROLE ${r.name} exactInputSingle`);
    }
    tx1 = actions.length ? { names, actions } : undefined;
    tx2 = {
      names: [
        'UNREGISTER_FUNCTION exactInputSingle (safeRemoval)',
        `REGISTER_FUNCTION exactInputSingle, actions = all 9 (bitmap ${FULL}, was ${swap.supportedBitmap})`,
        `(whitelist exactInputSingle -> ${swap.targets.join(', ') || 'none'} is kept by unregister; checked after)`,
      ],
      actions: [
        { actionType: GuardConfigActionType.UNREGISTER_FUNCTION, data: encodeUnregisterFunction(c, vault, EXACT_INPUT_SINGLE_SELECTOR, true) },
        { actionType: GuardConfigActionType.REGISTER_FUNCTION, data: encodeRegisterFunction(c, vault, EXACT_INPUT_SINGLE_SIG, 'EXACT_INPUT_SINGLE', SWAP_ACTIONS as never) },
      ],
    };
  }

  // tx 3: grants measured against the state *after* tx 1 (no exactInputSingle grants) when re-schemaing.
  const names: string[] = [];
  const actions: RoleAction[] = [];
  for (const g of SWAP_GRANTS) {
    const role = roleOf(s, g.role);
    if (!role) fail(`role ${ROLE_LABEL[g.role] ?? g.role} does not exist on this vault`);
    const have = reschema && g.selector === EXACT_INPUT_SINGLE_SELECTOR ? undefined : permBitmap(role, g.selector);
    const want = createBitmapFromActions(g.actions as never);
    if (have === want) continue;
    if (have !== undefined) fail(`${g.label}: existing bitmap ${have}, expected ${want}. Not changing it; report to the owner.`);
    actions.push({
      actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
      data: encodeAddFunctionToRole(c, vault, g.role, { functionSelector: g.selector, grantedActionsBitmap: want }),
    });
    names.push(`ADD_FUNCTION_TO_ROLE ${g.label}`);
  }
  return { tx1, tx2, tx3: actions.length ? { names, actions } : undefined };
}

const roleCall = (c: PublicClient, vault: Address, ownerKey: Hex, actions: RoleAction[]) =>
  buildMetaTxCall(c, vault, {
    signerKey: ownerKey,
    handlerSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
    operationType: RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH,
    target: vault,
    recordGasLimit: 8_000_000n,
    executionSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: roleConfigBatchExecutionParams(c, vault, actions),
    abi: runtimeRbacAbi,
    functionName: 'roleConfigBatchRequestAndApprove',
  });

const guardCall = (c: PublicClient, vault: Address, ownerKey: Hex, actions: GuardAction[]) =>
  buildMetaTxCall(c, vault, {
    signerKey: ownerKey,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_CONFIG_BATCH,
    target: vault,
    recordGasLimit: 8_000_000n,
    executionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: guardConfigBatchExecutionParams(c, vault, actions),
    abi: guardControllerAbi,
    functionName: 'guardConfigBatchRequestAndApprove',
  });

/** Replays the three inner batches from the vault's own address in one simulated block, then reads the result. */
async function replay(c: PublicClient, vault: Address, reader: Address, p: Plan): Promise<boolean> {
  const calls: Array<{ label: string; data: Hex; abi?: Abi; fn?: string }> = [];
  if (p.tx1) calls.push({ label: 'tx 1', data: encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [p.tx1.actions as never] }) });
  if (p.tx2) calls.push({ label: 'tx 2', data: encodeFunctionData({ abi: guardControllerAbi, functionName: 'executeGuardConfigBatch', args: [p.tx2.actions as never] }) });
  if (p.tx3) calls.push({ label: 'tx 3', data: encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [p.tx3.actions as never] }) });
  const reads: Array<{ label: string; fn: string; args: unknown[] }> = [
    { label: 'schema', fn: 'getFunctionSchema', args: [EXACT_INPUT_SINGLE_SELECTOR] },
    { label: 'targets', fn: 'getFunctionWhitelistTargets', args: [EXACT_INPUT_SINGLE_SELECTOR] },
  ];
  const all = [
    ...calls.map((x) => ({ account: vault, to: vault, data: x.data, gas: GAS_ROLE })),
    ...reads.map((r) => ({ account: reader, to: vault, data: encodeFunctionData({ abi: basicAccountAbi, functionName: r.fn, args: r.args }) })),
  ];
  type SimCall = { status: string; gasUsed: bigint; data: Hex; error?: unknown };
  const [block] = await c.simulateBlocks({ blocks: [{ calls: all as never }] });
  const res = (block?.calls ?? []) as unknown as SimCall[];
  let ok = true;
  calls.forEach((x, i) => {
    const r = res[i];
    const good = r?.status === 'success';
    ok &&= good;
    console.log(`  ${x.label}  ${good ? 'OK' : 'FAILED'}  inner gas ${r?.gasUsed ?? '?'}${good ? '' : `  ${errorName(r?.error)}`}`);
  });
  const schemaRes = res[calls.length];
  const targetRes = res[calls.length + 1];
  if (schemaRes?.status === 'success' && targetRes?.status === 'success') {
    const schema = decodeFunctionResult({ abi: basicAccountAbi, functionName: 'getFunctionSchema', data: schemaRes.data }) as { supportedActionsBitmap: number };
    const targets = decodeFunctionResult({ abi: basicAccountAbi, functionName: 'getFunctionWhitelistTargets', data: targetRes.data }) as Address[];
    const bitmapOk = Number(schema.supportedActionsBitmap) === FULL;
    const targetsOk = targets.length === 1 && getAddress(targets[0]!) === SWAP_ROUTER02;
    console.log(`  after: schema bitmap ${schema.supportedActionsBitmap} ${bitmapOk ? 'OK' : 'WRONG'}; whitelist ${targets.join(', ') || 'none'} ${targetsOk ? 'OK' : 'WRONG'}`);
    ok &&= bitmapOk && targetsOk;
  } else {
    console.log('  after: read-back failed in simulation');
    ok = false;
  }
  return ok;
}

/**
 * Proves the D21 fix end to end in simulation (no keys, nothing sent): on top of the three batches,
 *   block 1: BROADCASTER files a 0.0001 WETH swap with executeWithTimeLock -> PENDING (the review hold)
 *   case A : OWNER calls cancelTimeLockExecution(txId)                       -> CANCELLED
 *   case B : one block after the timelock, OWNER calls approveTimeLockExecution(txId) -> COMPLETED (swap runs)
 * The meta-tx approve/cancel paths need the owner's signature and are checked when hold-review.ts is built.
 */
async function holdLifecycle(c: PublicClient, vault: Address, owner: Address, broadcaster: Address, p: Plan, timelock: bigint): Promise<boolean> {
  const batches = [p.tx1 && encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [p.tx1.actions as never] }),
    p.tx2 && encodeFunctionData({ abi: guardControllerAbi, functionName: 'executeGuardConfigBatch', args: [p.tx2.actions as never] }),
    p.tx3 && encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [p.tx3.actions as never] })]
    .filter((x): x is Hex => !!x)
    .map((data) => ({ account: vault, to: vault, data, gas: 6_000_000n }));
  const swapParams = `0x${encodeFunctionData({
    abi: parseAbi(['function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) returns (uint256)']),
    functionName: 'exactInputSingle',
    args: [{ tokenIn: WETH, tokenOut: USDC, fee: 3000, recipient: vault, amountIn: 100_000_000_000_000n, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }],
  }).slice(10)}` as Hex;
  const file = {
    account: broadcaster,
    to: vault,
    gas: 5_000_000n,
    data: encodeFunctionData({
      abi: guardControllerAbi,
      functionName: 'executeWithTimeLock',
      args: [SWAP_ROUTER02, 0n, EXACT_INPUT_SINGLE_SELECTOR, swapParams, 500_000n, GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION],
    }),
  };
  type SimCall = { status: string; data: Hex; logs?: unknown[]; error?: unknown };
  const statuses = (call: SimCall | undefined) =>
    (parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: (call?.logs ?? []) as never, strict: false }) as unknown as Array<{ eventName: string; args: Record<string, unknown> }>)
      .filter((e) => e.eventName === 'TransactionEvent')
      .map((e) => txStatusName(Number(e.args.status)));

  const [b0] = await c.simulateBlocks({ blocks: [{ calls: [...batches, file] as never }] });
  const fileRes = (b0?.calls ?? [])[batches.length] as unknown as SimCall | undefined;
  if (fileRes?.status !== 'success') {
    console.log(`  file hold   FAILED ${errorName(fileRes?.error)}  (calls: ${((b0?.calls ?? []) as unknown as Array<{ status: string; gasUsed: bigint }>).map((x) => `${x.status}/${x.gasUsed}`).join(', ')})`);
    return false;
  }
  const txId = decodeFunctionResult({ abi: guardControllerAbi, functionName: 'executeWithTimeLock', data: fileRes.data }) as bigint;
  console.log(`  file hold   BROADCASTER executeWithTimeLock -> txId ${txId} [${statuses(fileRes).join(' -> ')}]`);

  const cancel = { account: owner, to: vault, gas: 2_000_000n, data: encodeFunctionData({ abi: guardControllerAbi, functionName: 'cancelTimeLockExecution', args: [txId] }) };
  const [cb] = await c.simulateBlocks({ blocks: [{ calls: [...batches, file, cancel] as never }] });
  const cRes = (cb?.calls ?? [])[batches.length + 1] as unknown as SimCall | undefined;
  const cSt = statuses(cRes);
  console.log(`  case A      OWNER cancelTimeLockExecution(${txId}) ${cRes?.status === 'success' ? '' : `REVERT ${errorName(cRes?.error)} `}[${cSt.join(' -> ')}]`);

  const now = (await c.getBlock()).timestamp;
  const approve = { account: owner, to: vault, gas: 3_000_000n, data: encodeFunctionData({ abi: guardControllerAbi, functionName: 'approveTimeLockExecution', args: [txId] }) };
  const ab = await c.simulateBlocks({
    blocks: [{ calls: [...batches, file] as never }, { blockOverrides: { time: now + timelock + 600n }, calls: [approve] as never }],
  });
  const aRes = (ab[1]?.calls ?? [])[0] as unknown as SimCall | undefined;
  const aSt = statuses(aRes);
  console.log(`  case B      OWNER approveTimeLockExecution(${txId}) after ${timelock}s ${aRes?.status === 'success' ? '' : `REVERT ${errorName(aRes?.error)} `}[${aSt.join(' -> ')}]`);

  return statuses(fileRes).at(-1) === 'PENDING' && cSt.at(-1) === 'CANCELLED' && aSt.at(-1) === 'COMPLETED';
}

async function sendOne(c: PublicClient, vault: Address, broadcaster: Address, broadcasterKey: Hex, label: string, data: Hex, gas: bigint): Promise<Hex> {
  try {
    await c.call({ account: broadcaster, to: vault, data, gas });
  } catch (e) {
    fail(`${label}: outer simulation reverts ${errorName(e)}; nothing sent`);
  }
  const st = await innerStatuses(c, broadcaster, vault, data, gas);
  console.log(`  inner sim   gas ${gas}: [${st.join(' -> ')}]`);
  if (st[st.length - 1] !== 'COMPLETED') fail(`${label}: inner execution would end ${st[st.length - 1] ?? 'NONE'}; nothing sent`);
  const wallet = createWalletClient({ account: privateKeyToAccount(broadcasterKey), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: vault, data, gas });
  const receipt = await c.waitForTransactionReceipt({ hash });
  console.log(`  tx          ${hash}`);
  console.log(`  link        https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`  receipt     ${receipt.status}, gasUsed ${receipt.gasUsed}`);
  if (receipt.status !== 'success') fail(`${label}: transaction reverted`);
  return hash;
}

function show(label: string, step: { names: string[] } | undefined): void {
  console.log(`\n== ${label} ==`);
  if (!step) return void console.log('  nothing to do');
  for (const n of step.names) console.log(`  ${n}`);
}

/** `--plan-only`: no keys at all (check role env). Prints the plan and the vault-address replay only. */
async function planOnly(): Promise<void> {
  loadEnv('check');
  const bi = Math.max(process.argv.indexOf('--broadcaster'), process.argv.indexOf('--reader'));
  const bArg = bi >= 0 ? process.argv[bi + 1] : undefined;
  const broadcaster = bArg ? getAddress(bArg) : (walletAddress('BROADCASTER') ?? fail('set BROADCASTER_ADDRESS or pass --broadcaster 0x... (address only)'));
  const vault = vaultArg();
  const c = await sepoliaClient();
  console.log(`reschema-swap (D21-A) (plan-only, no keys)  vault ${vault}`);
  const s = await readSnapshot(c, vault, broadcaster, []);
  if (s.pending.length > 0) console.log(`  WARNING: pending requests ${s.pending.join(', ')}; --send would refuse`);
  const p = plan(c, vault, s);
  show('tx 1 (role batch: drop exactInputSingle grants)', p.tx1);
  show('tx 2 (guard batch: re-register exactInputSingle)', p.tx2);
  show('tx 3 (role batch: re-grant, plus hold rights)', p.tx3);
  if (!p.tx1 && !p.tx2 && !p.tx3) return void console.log('\nNothing to do: schema and grants already match D21-A.');
  console.log('\n== simulation: all three batches replayed from the vault in one block (nothing signed or sent) ==');
  const replayOk = await replay(c, vault, broadcaster, p);
  console.log('\n== simulation: hold lifecycle on the new config (file -> cancel; file -> approve after timelock) ==');
  const ok = replayOk && (await holdLifecycle(c, vault, s.owner, broadcaster, p, s.timeLockPeriodSec));
  console.log(ok ? '\nPLAN PASS (signature path not checked: run without --plan-only as OWNER)' : '\nPLAN FAIL');
  if (!ok) process.exitCode = 1;
}

async function main(): Promise<void> {
  if (process.argv.includes('--plan-only')) return planOnly();
  loadEnv('owner');
  const send = process.argv.includes('--send');
  const ownerKey = readKey('OWNER') ?? fail('OWNER_PRIVATE_KEY required (owner signs)');
  const owner = getAddress(privateKeyToAccount(ownerKey).address);
  const vault = vaultArg();
  const c = await sepoliaClient();
  const bk = (await broadcasterKeyFor(c, vault)) ?? fail('no BROADCASTER key in .env is a broadcaster of this vault');
  const broadcasterKey = bk.key;
  const broadcaster = bk.address;

  console.log(`reschema-swap (D21-A) ${send ? '(SEND)' : '(dry-run)'}  vault ${vault}`);
  let s = await readSnapshot(c, vault, broadcaster, []);
  if (s.owner !== owner) fail(`vault owner is ${s.owner}, not the OWNER key`);
  if (!s.broadcasters.includes(broadcaster)) fail('BROADCASTER key is not a broadcaster of this vault');
  if (s.pending.length > 0) fail(`vault has pending requests ${s.pending.join(', ')}; resolve them first`);
  if (!roleOf(s, AGENT_ROLE)) fail('AGENT role missing (retired vault?); nothing to re-schema');

  const p = plan(c, vault, s);
  show('tx 1 (role batch: drop exactInputSingle grants)', p.tx1);
  show('tx 2 (guard batch: re-register exactInputSingle)', p.tx2);
  show('tx 3 (role batch: re-grant, plus hold rights)', p.tx3);
  if (!p.tx1 && !p.tx2 && !p.tx3) return void console.log('\nNothing to do: schema and grants already match D21-A.');

  if (!send) {
    console.log('\n== simulation: all three batches replayed from the vault in one block (nothing signed or sent) ==');
    let ok = await replay(c, vault, broadcaster, p);
    console.log('\n== simulation: hold lifecycle on the new config (file -> cancel; file -> approve after timelock) ==');
    ok = ok && (await holdLifecycle(c, vault, owner, broadcaster, p, s.timeLockPeriodSec));
    const first = p.tx1 ? 'tx 1' : p.tx2 ? 'tx 2' : 'tx 3';
    console.log(`\n== ${first}: signed by OWNER, submitted by BROADCASTER, simulated at the real gas limit ==`);
    const data = p.tx1 ? await roleCall(c, vault, ownerKey, p.tx1.actions) : p.tx2 ? await guardCall(c, vault, ownerKey, p.tx2.actions) : await roleCall(c, vault, ownerKey, p.tx3!.actions);
    const gas = p.tx1 || !p.tx2 ? GAS_ROLE : GAS_GUARD;
    const st = await innerStatuses(c, broadcaster, vault, data, gas);
    console.log(`  inner sim   gas ${gas}: [${st.join(' -> ')}]`);
    const firstOk = st[st.length - 1] === 'COMPLETED';
    console.log(ok && firstOk ? '\nDRY-RUN PASS. To apply, the OWNER runs: npx tsx scripts/reschema-swap.ts --send' : '\nDRY-RUN FAIL: do not send.');
    if (!(ok && firstOk)) process.exitCode = 1;
    return;
  }

  const hashes: string[] = [];
  if (p.tx1) {
    console.log('\n-- sending tx 1');
    hashes.push(await sendOne(c, vault, broadcaster, broadcasterKey, 'tx 1', await roleCall(c, vault, ownerKey, p.tx1.actions), GAS_ROLE));
  }
  if (p.tx2) {
    console.log('\n-- sending tx 2');
    hashes.push(await sendOne(c, vault, broadcaster, broadcasterKey, 'tx 2', await guardCall(c, vault, ownerKey, p.tx2.actions), GAS_GUARD));
  }
  if (p.tx3) {
    console.log('\n-- sending tx 3');
    hashes.push(await sendOne(c, vault, broadcaster, broadcasterKey, 'tx 3', await roleCall(c, vault, ownerKey, p.tx3.actions), GAS_ROLE));
  }

  s = await readSnapshot(c, vault, broadcaster, []);
  const swap = fnOf(s, EXACT_INPUT_SINGLE_SELECTOR);
  const checks: Array<[string, boolean]> = [
    ['exactInputSingle supports all 9 actions', swap?.supportedBitmap === FULL],
    ['exactInputSingle whitelist = [SwapRouter02]', swap?.targets.length === 1 && swap.targets[0] === SWAP_ROUTER02],
    ...SWAP_GRANTS.map((g) => [`grant ${g.label}`, permBitmap(roleOf(s, g.role), g.selector) === createBitmapFromActions(g.actions as never)] as [string, boolean]),
  ];
  console.log('\nD21-A check');
  for (const [n, ok] of checks) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}`);
  console.log(`\ntxs ${hashes.join(' ')}`);
  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
}

main().catch((e: unknown) => fail((e as Error).message));
