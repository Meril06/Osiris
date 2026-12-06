// AI-generated with claude-code, review pending (M6 task 6.2: human-approved migration vault-01 -> vault-02, D6-A).
//
// RUN BY THE OWNER ONLY, after retire (§2.7a) and respawn (§2.7b). Moves vault-01's WETH and USDC to vault-02
// THROUGH THE GUARD (D6-A, approved 2026-12-06):
//   tx 1  role batch : OWNER gets SIGN and BROADCASTER gets EXECUTE on `transfer(address,uint256)` (registered by
//                      default). The AGENT role no longer exists on vault-01 and gets nothing.
//   tx 2  guard batch: whitelist WETH and USDC (only tokens with a balance) under `transfer`
//   tx 3+ per token  : OWNER signs transfer(vault-02, full balance) = the human approval; BROADCASTER submits
//                      requestAndApproveExecution; the guard checks target + function
//   tx    guard batch: remove the WETH/USDC `transfer` targets again (allowlist empty)
//   tx    role batch : remove the OWNER / BROADCASTER `transfer` grants again
// The guard does not check the transfer RECIPIENT, so this script refuses any recipient other than vault-02, and
// vault-02 must be (a) a clone of the official BasicFactory, (b) owned by OWNER, (c) not vault-01. It also refuses
// if vault-01 still has the AGENT role (not retired) or any pending request (D6 trap: re-allowing `transfer` could
// make an old pending request approvable).
// Default DRY-RUN: checks, prints the plan, simulates tx 1 signed. `--plan-only`: no keys, replays the whole
// migration (and, while vault-01 is still active, the retire batches first) from vault-01's own address.
// `--send`: sends each step in order; each must simulate inner COMPLETED first.
// Usage:
//   npx tsx scripts/migrate.ts --to <vault-02> [--send]
//   npx tsx scripts/migrate.ts --to <vault-02> --plan-only --reader <owner address>

import { createWalletClient, decodeFunctionData, encodeFunctionData, formatUnits, getAddress, http, toFunctionSelector, type Abi, type Address, type Hex, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  GUARD_CONTROLLER_OPERATION_TYPES,
  GuardConfigActionType,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  RoleConfigActionType,
  TxAction,
  createBitmapFromActions,
  encodeAddFunctionToRole,
  encodeAddTargetToWhitelist,
  encodeRemoveFunctionFromRole,
  encodeRemoveRole,
  encodeRemoveTargetFromWhitelist,
  encodeRevokeWallet,
  encodeUnregisterFunction,
  getOfficialBasicMint,
  guardConfigBatchExecutionParams,
  resolveOfficialNetwork,
  roleConfigBatchExecutionParams,
} from '@bloxchain/sdk';
import official from '@bloxchain/contracts/official-deployed-addresses.json' with { type: 'json' };
import factoryAbiJson from '@bloxchain/contracts/abi/BasicFactory.abi.json' with { type: 'json' };
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };
import { loadEnv } from '../agent/src/env.js';
import {
  AGENT_ROLE,
  APPROVE_SELECTOR,
  BROADCASTER_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  GAS_GUARD,
  GAS_ROLE,
  OWNER_ROLE,
  USDC,
  VAULT_01,
  WETH,
  basicAccountAbi,
  broadcasterKeyFor,
  buildMetaTxCall,
  erc20Abi,
  errorName,
  fail,
  fnOf,
  innerStatuses,
  permBitmap,
  readKey,
  readSnapshot,
  roleOf,
  rpcUrl,
  sepoliaClient,
  type VaultSnapshot,
} from './lib/vault.js';

const factoryAbi = factoryAbiJson as unknown as Abi;
const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const runtimeRbacAbi = runtimeRbacAbiJson as unknown as Abi;
const TRANSFER_SIG = 'transfer(address,uint256)';
const TRANSFER_SELECTOR = toFunctionSelector(TRANSFER_SIG); // 0xa9059cbb
const transferAbi = [
  { type: 'function', name: 'transfer', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
] as const;
const SIGN = TxAction.SIGN_META_REQUEST_AND_APPROVE;
const EXEC = TxAction.EXECUTE_META_REQUEST_AND_APPROVE;

type RoleAction = { actionType: RoleConfigActionType; data: Hex };
type GuardAction = { actionType: GuardConfigActionType; data: Hex };
interface Token { symbol: string; address: Address; decimals: number; balance: bigint }

function arg(n: string): Address | undefined {
  const i = process.argv.indexOf(n);
  return i >= 0 ? getAddress(process.argv[i + 1] ?? '') : undefined;
}

/** vault-02 must be a fresh clone of the official factory owned by OWNER (the guard does not check recipients). */
async function checkDestination(c: PublicClient, from: Address, to: Address, owner: Address): Promise<void> {
  if (to === from) fail('destination equals the source vault');
  const network = resolveOfficialNetwork(official as never, 11155111);
  const { factory } = getOfficialBasicMint(network);
  const isClone = (await c.readContract({ address: factory, abi: factoryAbi, functionName: 'isClone', args: [to] })) as boolean;
  if (!isClone) fail(`${to} is not a vault minted by the official BasicFactory`);
  const o = getAddress((await c.readContract({ address: to, abi: basicAccountAbi, functionName: 'owner' })) as Address);
  if (o !== owner) fail(`${to} is owned by ${o}, not OWNER`);
  console.log(`destination ${to}: official BasicFactory clone, owner OWNER  OK`);
}

function plan(c: PublicClient, from: Address, to: Address, tokens: Token[]) {
  const add: RoleAction[] = [
    { actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE, data: encodeAddFunctionToRole(c, from, OWNER_ROLE, { functionSelector: TRANSFER_SELECTOR, grantedActionsBitmap: createBitmapFromActions([SIGN] as never) }) },
    { actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE, data: encodeAddFunctionToRole(c, from, BROADCASTER_ROLE, { functionSelector: TRANSFER_SELECTOR, grantedActionsBitmap: createBitmapFromActions([EXEC] as never) }) },
  ];
  const allow: GuardAction[] = tokens.map((t) => ({ actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: encodeAddTargetToWhitelist(c, from, TRANSFER_SELECTOR, t.address) }));
  const clear: GuardAction[] = tokens.map((t) => ({ actionType: GuardConfigActionType.REMOVE_TARGET_FROM_WHITELIST, data: encodeRemoveTargetFromWhitelist(c, from, TRANSFER_SELECTOR, t.address) }));
  const revoke: RoleAction[] = [
    { actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(c, from, OWNER_ROLE, TRANSFER_SELECTOR) },
    { actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(c, from, BROADCASTER_ROLE, TRANSFER_SELECTOR) },
  ];
  const transfers = tokens.map((t) => {
    const full = encodeFunctionData({ abi: transferAbi, functionName: 'transfer', args: [to, t.balance] });
    // Recipient guard (the vault's guard does not check it): decode what will be signed and compare.
    const back = decodeFunctionData({ abi: transferAbi, data: full });
    if (getAddress(back.args[0]) !== to || back.args[1] !== t.balance) fail('transfer calldata does not decode to (vault-02, balance)');
    return { token: t, params: `0x${full.slice(10)}` as Hex };
  });
  return { add, allow, clear, revoke, transfers };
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
const transferCall = (c: PublicClient, vault: Address, ownerKey: Hex, token: Address, params: Hex) =>
  buildMetaTxCall(c, vault, {
    signerKey: ownerKey,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION,
    target: token,
    recordGasLimit: 200_000n,
    executionSelector: TRANSFER_SELECTOR,
    executionParams: params,
    abi: guardControllerAbi,
    functionName: 'requestAndApproveExecution',
  });

/** Retire batches (same as scripts/retire.ts), used only by --plan-only while vault-01 is still active. */
function retireReplay(c: PublicClient, v: Address, s: VaultSnapshot): Hex[] {
  const ar = roleOf(s, AGENT_ROLE);
  if (!ar) return [];
  const r: RoleAction[] = ar.wallets.map((w) => ({ actionType: RoleConfigActionType.REVOKE_WALLET, data: encodeRevokeWallet(c, v, AGENT_ROLE, w) }));
  for (const p of ar.perms) if (fnOf(s, p.selector)?.isGrantRevocable !== false) r.push({ actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(c, v, AGENT_ROLE, p.selector) });
  for (const [h, sel] of [[BROADCASTER_ROLE, EXACT_INPUT_SINGLE_SELECTOR], [BROADCASTER_ROLE, APPROVE_SELECTOR], [OWNER_ROLE, EXACT_INPUT_SINGLE_SELECTOR], [OWNER_ROLE, APPROVE_SELECTOR]] as Array<[Hex, Hex]>) {
    if (permBitmap(roleOf(s, h), sel) !== undefined) r.push({ actionType: RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE, data: encodeRemoveFunctionFromRole(c, v, h, sel) });
  }
  r.push({ actionType: RoleConfigActionType.REMOVE_ROLE, data: encodeRemoveRole(c, v, AGENT_ROLE) });
  const g: GuardAction[] = [];
  for (const f of s.functions) for (const t of f.targets) g.push({ actionType: GuardConfigActionType.REMOVE_TARGET_FROM_WHITELIST, data: encodeRemoveTargetFromWhitelist(c, v, f.selector, t) });
  for (const sel of [EXACT_INPUT_SINGLE_SELECTOR, APPROVE_SELECTOR]) if (fnOf(s, sel)) g.push({ actionType: GuardConfigActionType.UNREGISTER_FUNCTION, data: encodeUnregisterFunction(c, v, sel, true) });
  return [
    encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [r as never] }),
    encodeFunctionData({ abi: guardControllerAbi, functionName: 'executeGuardConfigBatch', args: [g as never] }),
  ];
}

async function planOnly(c: PublicClient, from: Address, to: Address, reader: Address, s: VaultSnapshot, tokens: Token[]): Promise<void> {
  const p = plan(c, from, to, tokens);
  const self = (data: Hex) => ({ account: from, to: from, data, gas: 6_000_000n });
  const pre = retireReplay(c, from, s);
  const steps: Array<[string, object]> = [
    ...pre.map((d, i) => [`retire tx ${i + 1} (replay, vault-01 not retired yet)`, self(d)] as [string, object]),
    ['tx 1 role batch: OWNER SIGN + BROADCASTER EXECUTE on transfer', self(encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [p.add as never] }))],
    ['tx 2 guard batch: whitelist transfer -> tokens', self(encodeFunctionData({ abi: guardControllerAbi, functionName: 'executeGuardConfigBatch', args: [p.allow as never] }))],
    // The signed path (owner meta-tx -> requestAndApproveExecution) needs the owner's signature; the token-level effect
    // is replayed as the vault calling transfer itself (same calldata the owner will sign).
    ...p.transfers.map((t) => [`transfer ${t.token.symbol} -> vault-02 (token-level replay)`, { account: from, to: t.token.address, data: encodeFunctionData({ abi: transferAbi, functionName: 'transfer', args: [to, t.token.balance] }), gas: 200_000n }] as [string, object]),
    ['clear guard batch: remove transfer targets', self(encodeFunctionData({ abi: guardControllerAbi, functionName: 'executeGuardConfigBatch', args: [p.clear as never] }))],
    ['clear role batch: remove transfer grants', self(encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [p.revoke as never] }))],
  ];
  const reads = [
    ...tokens.map((t) => ({ account: reader, to: t.address, data: encodeFunctionData({ abi: erc20Abi, functionName: 'balanceOf', args: [from] }) })),
    ...tokens.map((t) => ({ account: reader, to: t.address, data: encodeFunctionData({ abi: erc20Abi, functionName: 'balanceOf', args: [to] }) })),
    { account: reader, to: from, data: encodeFunctionData({ abi: basicAccountAbi, functionName: 'getFunctionWhitelistTargets', args: [TRANSFER_SELECTOR] }) },
  ];
  type SimCall = { status: string; gasUsed: bigint; data: Hex; error?: unknown };
  const [b] = await c.simulateBlocks({ blocks: [{ calls: [...steps.map((x) => x[1]), ...reads] as never }] });
  const res = (b?.calls ?? []) as unknown as SimCall[];
  let ok = true;
  console.log('\n== simulation (no keys, nothing sent) ==');
  steps.forEach(([n], i) => {
    const good = res[i]?.status === 'success';
    ok &&= good;
    console.log(`  ${good ? 'OK    ' : 'FAILED'} ${n}  gas ${res[i]?.gasUsed ?? '?'}${good ? '' : `  ${errorName(res[i]?.error)}`}`);
  });
  const n = steps.length;
  const big = (i: number) => (res[i]?.status === 'success' ? BigInt(res[i]!.data) : -1n);
  tokens.forEach((t, i) => {
    const left = big(n + i);
    const got = big(n + tokens.length + i);
    const good = left === 0n && got >= t.balance;
    ok &&= good;
    console.log(`  after: ${t.symbol} vault-01 ${formatUnits(left, t.decimals)}, vault-02 ${formatUnits(got, t.decimals)} ${good ? 'OK' : 'WRONG'}`);
  });
  const wl = res[n + 2 * tokens.length];
  const cleared = wl?.status === 'success' && (wl.data.length <= 130 || BigInt(`0x${wl.data.slice(66, 130)}`) === 0n);
  ok &&= !!cleared;
  console.log(`  after: vault-01 transfer allowlist ${cleared ? 'empty OK' : 'NOT EMPTY'}`);
  console.log(ok ? '\nPLAN PASS' : '\nPLAN FAIL');
  if (!ok) process.exitCode = 1;
}

async function main(): Promise<void> {
  const isPlan = process.argv.includes('--plan-only');
  loadEnv(isPlan ? 'check' : 'owner');
  const send = !isPlan && process.argv.includes('--send');
  const from = arg('--from') ?? VAULT_01;
  const to = arg('--to') ?? fail('--to <vault-02 address> is required');
  const c = await sepoliaClient();

  const ownerKey = isPlan ? undefined : (readKey('OWNER') ?? fail('OWNER_PRIVATE_KEY required (the owner approves the migration)'));
  const owner = ownerKey ? getAddress(privateKeyToAccount(ownerKey).address) : getAddress((await c.readContract({ address: from, abi: basicAccountAbi, functionName: 'owner' })) as Address);
  const bk = isPlan ? undefined : ((await broadcasterKeyFor(c, from)) ?? fail('no BROADCASTER key in .env is a broadcaster of the source vault'));
  const reader = bk?.address ?? arg('--reader') ?? owner;

  console.log(`migrate ${isPlan ? '(plan-only)' : send ? '(SEND)' : '(dry-run)'}  ${from} -> ${to}`);
  const s = await readSnapshot(c, from, reader, []);
  if (s.owner !== owner) fail(`source owner is ${s.owner}, not OWNER`);
  if (s.pending.length) fail(`source has pending requests ${s.pending.join(', ')}: cancel them first (D6 trap)`);
  if (!isPlan && roleOf(s, AGENT_ROLE)) fail('source vault still has the AGENT role: run retire first (§2.7a)');
  if (fnOf(s, TRANSFER_SELECTOR as Hex) === undefined) fail('transfer(address,uint256) is not registered on the source vault');
  const destCode = await c.getCode({ address: to });
  if (isPlan && (!destCode || destCode === '0x')) console.log(`destination ${to}: not minted yet (plan-only uses the predicted address; --send requires the real vault-02)`);
  else await checkDestination(c, from, to, owner);

  const tokens: Token[] = [];
  for (const [symbol, address, decimals] of [['WETH', WETH, 18], ['USDC', USDC, 6]] as Array<[string, Address, number]>) {
    const balance = (await c.readContract({ address, abi: erc20Abi, functionName: 'balanceOf', args: [from] })) as bigint;
    console.log(`balance     ${symbol} ${formatUnits(balance, decimals)}`);
    if (balance > 0n) tokens.push({ symbol, address, decimals, balance });
  }
  if (tokens.length === 0) return void console.log('nothing to migrate');

  if (isPlan) return planOnly(c, from, to, reader, s, tokens);

  const p = plan(c, from, to, tokens);
  const steps: Array<{ label: string; gas: bigint; build: () => Promise<Hex> }> = [
    { label: 'tx 1 role batch: OWNER SIGN + BROADCASTER EXECUTE on transfer', gas: GAS_ROLE, build: () => roleCall(c, from, ownerKey!, p.add) },
    { label: `tx 2 guard batch: whitelist transfer -> ${tokens.map((t) => t.symbol).join(', ')}`, gas: GAS_GUARD, build: () => guardCall(c, from, ownerKey!, p.allow) },
    ...p.transfers.map((t) => ({
      label: `transfer ${formatUnits(t.token.balance, t.token.decimals)} ${t.token.symbol} -> ${to} (OWNER-signed)`,
      gas: 1_500_000n,
      build: () => transferCall(c, from, ownerKey!, t.token.address, t.params),
    })),
    { label: 'clear: guard batch removes the transfer targets', gas: GAS_GUARD, build: () => guardCall(c, from, ownerKey!, p.clear) },
    { label: 'clear: role batch removes the transfer grants', gas: GAS_ROLE, build: () => roleCall(c, from, ownerKey!, p.revoke) },
  ];
  console.log('\nplan');
  steps.forEach((st, i) => console.log(`  ${i + 1}. ${st.label}`));

  const wallet = createWalletClient({ account: privateKeyToAccount(bk!.key), chain: sepolia, transport: http(rpcUrl()) });
  for (const [i, st] of steps.entries()) {
    console.log(`\n== step ${i + 1}: ${st.label}`);
    const data = await st.build();
    const statuses = await innerStatuses(c, bk!.address, from, data, st.gas);
    console.log(`  inner sim   gas ${st.gas}: [${statuses.join(' -> ')}]`);
    if (statuses[statuses.length - 1] !== 'COMPLETED') fail(`step ${i + 1} would end ${statuses[statuses.length - 1] ?? 'NONE'}; stopping (earlier steps stay applied; re-run continues safely only after review)`);
    if (!send) {
      console.log('\nDry-run: step 1 simulates COMPLETED. Later steps depend on it and are simulated one by one during --send.');
      console.log(`To migrate, the OWNER runs: npx tsx scripts/migrate.ts --to ${to} --send`);
      return;
    }
    const hash = await wallet.sendTransaction({ to: from, data, gas: st.gas });
    const receipt = await c.waitForTransactionReceipt({ hash });
    console.log(`  tx          ${hash}`);
    console.log(`  link        https://sepolia.etherscan.io/tx/${hash}`);
    console.log(`  receipt     ${receipt.status}, gasUsed ${receipt.gasUsed}`);
    if (receipt.status !== 'success') fail(`step ${i + 1} reverted`);
  }

  console.log('\nresult');
  for (const t of tokens) {
    const [a, b] = await Promise.all([
      c.readContract({ address: t.address, abi: erc20Abi, functionName: 'balanceOf', args: [from] }) as Promise<bigint>,
      c.readContract({ address: t.address, abi: erc20Abi, functionName: 'balanceOf', args: [to] }) as Promise<bigint>,
    ]);
    console.log(`  ${t.symbol}  vault-01 ${formatUnits(a, t.decimals)}  vault-02 ${formatUnits(b, t.decimals)}`);
  }
  const after = await readSnapshot(c, from, bk!.address, []);
  const left = after.functions.filter((f) => f.targets.length > 0);
  console.log(`  vault-01 allowlist entries left: ${left.length}`);
  console.log(`\nnext        npx tsx scripts/setup-vault.ts --vault ${to} --keyset 2 --send   (WETH approval for the router on vault-02)`);
}

main().catch((e: unknown) => fail((e as Error).message));
