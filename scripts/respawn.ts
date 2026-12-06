// AI-generated with claude-code, review pending (M6 task 6.1: respawn vault-02, CLAUDE.md §2.7b).
//
// RUN BY THE OWNER ONLY. Mints vault-02 through the same official BasicFactory path as vault-01
// (`getOfficialBasicMint`, `basicFactorySendGasLimit`; the factory requires the OWNER wallet to send the mint):
//   owner = OWNER (same human key), broadcaster = BROADCASTER_2 (fresh), recovery = OWNER, timelock = vault-01's.
// Deterministic mint (CREATE2, index = first free slot, salt 0), so vault-02's address is known BEFORE the mint and
// the whole respawn can be simulated first. The Uniswap allowlist and roles are then applied by
//   npx tsx scripts/setup-vault.ts --vault <vault-02> --keyset 2 [--send]
// (same config code as vault-01, incl. D3-A approve, D21-A swap actions and hold grants; AGENT_2 gets SIGN only).
// No ENS writes here: the owner creates vault-02.<name> and repoints guard.<name> in the ENS app (task 6.3).
//
// Default DRY-RUN (no key needed to simulate; the OWNER key is only used to derive the sender address):
//   simulates mint + vault-02 guard batch + role batch in one block, then reads vault-02 back.
// `--send`: sends the mint from the OWNER wallet (about 77M gas on Sepolia; the script prints the worst-case cost).
// Usage: npx tsx scripts/respawn.ts [--index N] [--send]
//        npx tsx scripts/respawn.ts --plan-only --owner 0x.. --broadcaster2 0x.. --agent2 0x.. [--broadcaster1 0x..]  (no keys)

import { createWalletClient, encodeFunctionData, formatEther, getAddress, http, zeroHash, type Abi, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  GuardConfigActionType,
  RoleConfigActionType,
  TxAction,
  basicFactorySendGasLimit,
  createBitmapFromActions,
  encodeAddFunctionToRole,
  encodeAddTargetToWhitelist,
  encodeAddWallet,
  encodeCreateRole,
  encodeRegisterFunction,
  getOfficialBasicMint,
  resolveOfficialNetwork,
} from '@bloxchain/sdk';
import official from '@bloxchain/contracts/official-deployed-addresses.json' with { type: 'json' };
import factoryAbiJson from '@bloxchain/contracts/abi/BasicFactory.abi.json' with { type: 'json' };
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };
import { loadEnv } from '../agent/src/env.js';
import {
  AGENT_ROLE,
  APPROVE_SELECTOR,
  APPROVE_SIG,
  BROADCASTER_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  EXACT_INPUT_SINGLE_SIG,
  OWNER_ROLE,
  REQUEST_AND_APPROVE_SELECTOR,
  SWAP_ACTIONS,
  SWAP_GRANTS,
  SWAP_ROUTER02,
  VAULT_01,
  WETH,
  basicAccountAbi,
  errorName,
  fail,
  readKey,
  rpcUrl,
  sepoliaClient,
  walletAddress,
  withRetry,
  type Grant,
} from './lib/vault.js';

const factoryAbi = factoryAbiJson as unknown as Abi;
const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const runtimeRbacAbi = runtimeRbacAbiJson as unknown as Abi;
const SIGN = TxAction.SIGN_META_REQUEST_AND_APPROVE;
const EXEC = TxAction.EXECUTE_META_REQUEST_AND_APPROVE;

async function main(): Promise<void> {
  // --plan-only: no keys at all; public addresses from the command line (--owner --broadcaster2 --agent2).
  const planOnly = process.argv.includes('--plan-only');
  const argAddr = (n: string) => {
    const i = process.argv.indexOf(n);
    return i >= 0 ? getAddress(process.argv[i + 1] ?? '') : undefined;
  };
  loadEnv(planOnly ? 'check' : 'owner');
  const send = !planOnly && process.argv.includes('--send');
  const ownerKey = planOnly ? undefined : (readKey('OWNER') ?? fail('OWNER_PRIVATE_KEY required (the owner mints; the factory requires sender = owner)'));
  const owner = ownerKey ? getAddress(privateKeyToAccount(ownerKey).address) : (argAddr('--owner') ?? fail('--owner 0x... required with --plan-only'));
  const broadcaster2 = (planOnly ? argAddr('--broadcaster2') : walletAddress('BROADCASTER', 2)) ?? fail('BROADCASTER_2 not set: run npx tsx scripts/new-keys.ts first');
  const agent2 = (planOnly ? argAddr('--agent2') : walletAddress('AGENT', 2)) ?? fail('AGENT_2_ADDRESS not set: run npx tsx scripts/new-keys.ts first');
  const broadcaster1 = planOnly ? argAddr('--broadcaster1') : walletAddress('BROADCASTER', 1);
  if (new Set([owner, broadcaster2, agent2]).size !== 3) fail('OWNER, BROADCASTER_2 and AGENT_2 must be three different wallets');
  if (broadcaster2 === broadcaster1) fail('BROADCASTER_2 must be a fresh key (it equals vault-01 BROADCASTER)');

  const c = await sepoliaClient();
  const network = resolveOfficialNetwork(official as never, 11155111);
  const { factory, implementation } = getOfficialBasicMint(network);
  const gasLimit = basicFactorySendGasLimit(network);
  const read = <T>(address: Address, abi: Abi, functionName: string, args: readonly unknown[] = [], account?: Address) =>
    withRetry(() => c.readContract({ address, abi, functionName, args, account }) as Promise<T>);

  // Same path as vault-01: same factory, same pinned implementation, vault-01 is one of its clones.
  const pinned = getAddress(await read<Address>(factory, factoryAbi, 'implementation'));
  if (pinned !== getAddress(implementation)) fail(`factory implementation ${pinned} != official ${implementation}`);
  const v1IsClone = await read<boolean>(factory, factoryAbi, 'isClone', [VAULT_01]);
  const timelock = await read<bigint>(VAULT_01, basicAccountAbi, 'getTimeLockPeriodSec');
  const v1Agents = await read<Address[]>(VAULT_01, basicAccountAbi, 'getAuthorizedWallets', [AGENT_ROLE], owner).catch(() => [] as Address[]);
  if (v1Agents.map((a) => getAddress(a)).includes(agent2)) fail('AGENT_2 is a vault-01 agent wallet; it must be fresh');

  // First free deterministic slot (or --index).
  const ii = process.argv.indexOf('--index');
  let index = ii >= 0 ? BigInt(process.argv[ii + 1] ?? '0') : 0n;
  let vault2: Address;
  for (;;) {
    vault2 = getAddress(await read<Address>(factory, factoryAbi, 'predictClone', [owner, owner, index, zeroHash]));
    const code = await c.getCode({ address: vault2 });
    if (!code || code === '0x') break;
    if (ii >= 0) fail(`index ${index} is already minted at ${vault2}`);
    index++;
  }

  console.log(`respawn ${send ? '(SEND)' : '(dry-run)'}`);
  console.log(`factory     ${factory} (official BasicFactory; implementation ${pinned}; vault-01 isClone ${v1IsClone})`);
  console.log(`vault-02    ${vault2}  (deterministic: owner ${owner}, index ${index}, salt 0)`);
  console.log(`roles       owner OWNER ${owner}; broadcaster BROADCASTER_2 ${broadcaster2}; recovery OWNER; timelock ${timelock}s`);
  console.log(`agent       AGENT_2 ${agent2} (added by setup-vault --keyset 2; SIGN only)`);
  if (!v1IsClone) fail('vault-01 is not a clone of this factory: not the same path; stopping');

  const mintData = encodeFunctionData({ abi: factoryAbi, functionName: 'cloneBloxDeterministic', args: [owner, broadcaster2, owner, timelock, index, zeroHash] });

  // ---- simulation: mint, then vault-02's setup batches replayed from vault-02's own address, then read-back.
  const guard = [
    { actionType: GuardConfigActionType.REGISTER_FUNCTION, data: encodeRegisterFunction(c, vault2, EXACT_INPUT_SINGLE_SIG, 'EXACT_INPUT_SINGLE', SWAP_ACTIONS as never) },
    { actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: encodeAddTargetToWhitelist(c, vault2, EXACT_INPUT_SINGLE_SELECTOR, SWAP_ROUTER02) },
    { actionType: GuardConfigActionType.REGISTER_FUNCTION, data: encodeRegisterFunction(c, vault2, APPROVE_SIG, 'ERC20_APPROVE', [SIGN, EXEC] as never) },
    { actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: encodeAddTargetToWhitelist(c, vault2, APPROVE_SELECTOR, WETH) },
  ];
  const grants: Grant[] = [
    ...SWAP_GRANTS,
    { label: 'AGENT requestAndApproveExecution SIGN', role: AGENT_ROLE, selector: REQUEST_AND_APPROVE_SELECTOR, actions: [SIGN] },
    { label: 'OWNER approve SIGN', role: OWNER_ROLE, selector: APPROVE_SELECTOR, actions: [SIGN] },
    { label: 'BROADCASTER approve EXECUTE', role: BROADCASTER_ROLE, selector: APPROVE_SELECTOR, actions: [EXEC] },
  ];
  const role = [
    { actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(c, vault2, 'AGENT', 3n) },
    { actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(c, vault2, AGENT_ROLE, agent2) },
    ...grants.map((g) => ({
      actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
      data: encodeAddFunctionToRole(c, vault2, g.role, { functionSelector: g.selector, grantedActionsBitmap: createBitmapFromActions(g.actions as never) }),
    })),
  ];
  const calls = [
    { account: owner, to: factory, data: mintData, gas: gasLimit },
    { account: vault2, to: vault2, data: encodeFunctionData({ abi: guardControllerAbi, functionName: 'executeGuardConfigBatch', args: [guard as never] }), gas: 8_000_000n },
    { account: vault2, to: vault2, data: encodeFunctionData({ abi: runtimeRbacAbi, functionName: 'executeRoleConfigBatch', args: [role as never] }), gas: 8_000_000n },
    { account: broadcaster2, to: vault2, data: encodeFunctionData({ abi: basicAccountAbi, functionName: 'getBroadcasters' }) },
    { account: broadcaster2, to: vault2, data: encodeFunctionData({ abi: basicAccountAbi, functionName: 'getAuthorizedWallets', args: [AGENT_ROLE] }) },
  ];
  type SimCall = { status: string; gasUsed: bigint; data: Hex; error?: unknown };
  const [block] = await c.simulateBlocks({ blocks: [{ calls: calls as never }] });
  const res = (block?.calls ?? []) as unknown as SimCall[];
  const names = ['mint (OWNER -> BasicFactory)', 'vault-02 guard batch (replay)', 'vault-02 role batch (replay)'];
  console.log('\n== simulation (nothing signed or sent) ==');
  let ok = true;
  names.forEach((n, i) => {
    const r = res[i];
    const good = r?.status === 'success';
    ok &&= good;
    console.log(`  ${n.padEnd(32)} ${good ? 'OK' : `FAILED ${errorName(r?.error)}`}  gas ${r?.gasUsed ?? '?'}`);
  });
  const okRead = (i: number) => res[i]?.status === 'success';
  if (okRead(3) && okRead(4)) {
    const { decodeFunctionResult } = await import('viem');
    const bs = (decodeFunctionResult({ abi: basicAccountAbi, functionName: 'getBroadcasters', data: res[3]!.data }) as Address[]).map((a) => getAddress(a));
    const ag = (decodeFunctionResult({ abi: basicAccountAbi, functionName: 'getAuthorizedWallets', data: res[4]!.data }) as Address[]).map((a) => getAddress(a));
    const good = bs.length === 1 && bs[0] === broadcaster2 && ag.length === 1 && ag[0] === agent2;
    ok &&= good;
    console.log(`  read-back: broadcasters [${bs.join(', ')}], AGENT wallets [${ag.join(', ')}] ${good ? 'OK' : 'WRONG'}`);
  } else {
    ok = false;
    console.log('  read-back failed');
  }
  const mintGas = res[0]?.gasUsed ?? 0n;
  const fees = await c.estimateFeesPerGas();
  const worst = gasLimit * (fees.maxFeePerGas ?? 0n);
  const bal = await c.getBalance({ address: owner });
  console.log(`\nmint gas    ~${mintGas} used; send limit ${gasLimit} (basicFactorySendGasLimit)`);
  console.log(`OWNER ETH   ${formatEther(bal)}; worst case ${formatEther(worst)} ETH at maxFee ${formatEther(fees.maxFeePerGas ?? 0n)} ETH/gas`);
  if (!ok) fail('simulation failed; nothing sent');
  if (bal < worst) console.log('WARN        OWNER balance is below the worst case; top it up before --send');

  if (!send) {
    console.log(planOnly ? '\nPLAN PASS (key-free; the OWNER dry-run uses the real AGENT_2 / BROADCASTER_2)' : '\nDRY-RUN PASS. To mint vault-02, the OWNER runs: npx tsx scripts/respawn.ts --send');
    return;
  }
  if (bal < worst) fail('OWNER cannot cover the worst-case mint cost');
  if (!ownerKey) fail('no OWNER key');
  const wallet = createWalletClient({ account: privateKeyToAccount(ownerKey), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: factory, data: mintData, gas: gasLimit });
  const receipt = await c.waitForTransactionReceipt({ hash });
  console.log(`tx          ${hash}`);
  console.log(`link        https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`receipt     ${receipt.status}, gasUsed ${receipt.gasUsed}`);
  if (receipt.status !== 'success') fail('mint reverted');
  const code = await c.getCode({ address: vault2 });
  const vOwner = getAddress(await read<Address>(vault2, basicAccountAbi, 'owner'));
  const vb = (await read<Address[]>(vault2, basicAccountAbi, 'getBroadcasters')).map((a) => getAddress(a));
  const isClone = await read<boolean>(factory, factoryAbi, 'isClone', [vault2]);
  console.log(`vault-02    ${vault2}  code ${code && code !== '0x' ? 'yes' : 'NO'}; owner ${vOwner === owner ? 'OWNER' : vOwner}; broadcaster ${vb.join(', ')}; isClone ${isClone}`);
  console.log(`\nnext        npx tsx scripts/setup-vault.ts --vault ${vault2} --keyset 2          (dry-run, then --send)`);
  console.log(`            npx tsx scripts/read-vault.ts --vault ${vault2} --keyset 2`);
  if (!(isClone && vOwner === owner && vb.includes(broadcaster2))) process.exitCode = 1;
}

main().catch((e: unknown) => fail((e as Error).message));
