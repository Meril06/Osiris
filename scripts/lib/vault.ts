// AI-generated with claude-code, review pending (M1: shared vault helpers for setup-vault.ts and read-vault.ts).
//
// Everything here is taken from scripts/spike.ts (M0, proven on vault-01 txIds 2, 5-9) or from the
// BasicAccount ABI in @bloxchain/contracts. No new Bloxchain functions are used.
// Secrets: keys come from .env only and are never printed.

import {
  createPublicClient,
  encodeFunctionData,
  getAddress,
  http,
  isAddress,
  keccak256,
  parseAbi,
  parseEventLogs,
  stringToHex,
  toFunctionSelector,
  type Abi,
  type Address,
  type Hex,
  type PublicClient,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  ALL_ERROR_ABI,
  ENGINE_BLOX_EVENTS_ABI,
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  META_TX_DOMAIN,
  META_TX_TYPES,
  MetaTransactionBuilder,
  MetaTransactionSigner,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  TxAction,
  buildTypedDataMessage,
  decodeRevert,
  extractRevertData,
  resolveProtocolVersion,
  txStatusName,
  type MetaTransaction,
} from '@bloxchain/sdk';
import basicAccountAbiJson from '@bloxchain/contracts/abi/BasicAccount.abi.json' with { type: 'json' };

// ----------------------------------------------------------------------------- constants

export const SEPOLIA_CHAIN_ID = 11155111;
export const VAULT_01 = getAddress('0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C');
export const SWAP_ROUTER02 = getAddress('0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E');
export const WETH = getAddress('0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14');
export const USDC = getAddress('0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238');

export const EXACT_INPUT_SINGLE_SIG = 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))';
export const EXACT_INPUT_SINGLE_SELECTOR = toFunctionSelector(EXACT_INPUT_SINGLE_SIG); // 0x04e45aaf
export const APPROVE_SIG = 'approve(address,uint256)';
export const APPROVE_SELECTOR = toFunctionSelector(APPROVE_SIG); // 0x095ea7b3
export const REQUEST_AND_APPROVE_SELECTOR = GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex;
// M4b (D17-A, D21-A): review-hold handlers, from GuardControllerDefinitions.sol (registered on vault-01, read 2026-12-06).
export const EXECUTE_WITH_TIMELOCK_SELECTOR = toFunctionSelector('executeWithTimeLock(address,uint256,bytes4,bytes,uint256,bytes32)'); // 0xe85b3c5e
export const CANCEL_TIMELOCK_SELECTOR = toFunctionSelector('cancelTimeLockExecution(uint256)'); // 0x97b292fa
export const APPROVE_TIMELOCK_SELECTOR = toFunctionSelector('approveTimeLockExecution(uint256)'); // 0x805f14ab
export const APPROVE_TIMELOCK_META_SELECTOR = '0x532abced' as Hex; // approveTimeLockExecutionWithMetaTx (read from vault-01)
export const CANCEL_TIMELOCK_META_SELECTOR = '0x4420bbdc' as Hex; // cancelTimeLockExecutionWithMetaTx (read from vault-01)

// Role hashes = keccak256(bytes(name)). The SDK's ROLES.* constants are double-encoded; do not use them.
export const AGENT_ROLE = keccak256(stringToHex('AGENT'));
export const OWNER_ROLE = keccak256(stringToHex('OWNER_ROLE'));
export const BROADCASTER_ROLE = keccak256(stringToHex('BROADCASTER_ROLE'));
export const RECOVERY_ROLE = keccak256(stringToHex('RECOVERY_ROLE'));

// Outer gas limits measured on vault-01 (evidence/LOG.md, 0.8 diagnosis). Role batches need 15M.
export const GAS_GUARD = 10_000_000n;
export const GAS_ROLE = 15_000_000n;

export const basicAccountAbi = basicAccountAbiJson as unknown as Abi;
export const erc20Abi = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);

// D21-A: exactInputSingle supports every action, so a held swap can be approved or cancelled.
export const SWAP_ACTIONS: number[] = [
  TxAction.EXECUTE_TIME_DELAY_REQUEST,
  TxAction.EXECUTE_TIME_DELAY_APPROVE,
  TxAction.EXECUTE_TIME_DELAY_CANCEL,
  TxAction.SIGN_META_REQUEST_AND_APPROVE,
  TxAction.SIGN_META_APPROVE,
  TxAction.SIGN_META_CANCEL,
  TxAction.EXECUTE_META_REQUEST_AND_APPROVE,
  TxAction.EXECUTE_META_APPROVE,
  TxAction.EXECUTE_META_CANCEL,
];

export interface Grant {
  label: string;
  role: Hex;
  selector: Hex;
  actions: number[];
}

/**
 * Swap-related grants after D21-A (setup-vault.ts for new vaults, reschema-swap.ts for vault-01).
 * Meta-sign and meta-execute bits never share one grant (EngineBlox ConflictingMetaTxPermissions).
 * The AGENT only signs swap requests; it can never file, approve or cancel a hold.
 */
export const SWAP_GRANTS: Grant[] = [
  { label: 'AGENT exactInputSingle SIGN', role: AGENT_ROLE, selector: EXACT_INPUT_SINGLE_SELECTOR, actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE] },
  {
    label: 'BROADCASTER exactInputSingle EXECUTE + hold request + execute approve/cancel',
    role: BROADCASTER_ROLE,
    selector: EXACT_INPUT_SINGLE_SELECTOR,
    actions: [TxAction.EXECUTE_TIME_DELAY_REQUEST, TxAction.EXECUTE_META_REQUEST_AND_APPROVE, TxAction.EXECUTE_META_APPROVE, TxAction.EXECUTE_META_CANCEL],
  },
  {
    label: 'OWNER exactInputSingle approve/cancel (sign + direct)',
    role: OWNER_ROLE,
    selector: EXACT_INPUT_SINGLE_SELECTOR,
    actions: [TxAction.EXECUTE_TIME_DELAY_APPROVE, TxAction.EXECUTE_TIME_DELAY_CANCEL, TxAction.SIGN_META_APPROVE, TxAction.SIGN_META_CANCEL],
  },
  { label: 'BROADCASTER executeWithTimeLock REQUEST (files holds, D17-A)', role: BROADCASTER_ROLE, selector: EXECUTE_WITH_TIMELOCK_SELECTOR, actions: [TxAction.EXECUTE_TIME_DELAY_REQUEST] },
];

const ACTION_NAMES: Record<number, string> = Object.fromEntries(Object.entries(TxAction).map(([k, v]) => [v, k]));

// ----------------------------------------------------------------------------- env / client

export function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

export function rpcUrl(): string {
  const url = process.env.SEPOLIA_RPC_URL ?? process.env.RPC_URL;
  if (!url) fail('SEPOLIA_RPC_URL (or RPC_URL) is not set in .env');
  return url;
}

// M6 (§2.7b "fresh guard keypair"): vault-02 uses a second AGENT and BROADCASTER key, AGENT_2_* / BROADCASTER_2_*.
// The OWNER key is the same human key for both vaults. Generation 1 = vault-01's keys (default).
export type Gen = 1 | 2;
const envName = (prefix: 'OWNER' | 'BROADCASTER' | 'AGENT', gen: Gen, suffix: 'PRIVATE_KEY' | 'ADDRESS') =>
  gen === 2 && prefix !== 'OWNER' ? `${prefix}_2_${suffix}` : `${prefix}_${suffix}`;

/** `--keyset 2` on the command line selects the vault-02 keys for scripts that take it (setup-vault, read-vault). */
export function keysetArg(): Gen {
  const i = process.argv.indexOf('--keyset');
  return i >= 0 && process.argv[i + 1] === '2' ? 2 : 1;
}

export function readKey(prefix: 'OWNER' | 'BROADCASTER' | 'AGENT', gen: Gen = 1): Hex | undefined {
  const name = envName(prefix, gen, 'PRIVATE_KEY');
  const raw = process.env[name]?.trim();
  if (!raw) return undefined;
  const key = raw.startsWith('0x') ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) fail(`${name} is not a 32-byte hex key`);
  return key as Hex;
}

/** <PREFIX>[_2]_ADDRESS, else derived in memory from the matching private key. Never prints the key. */
export function walletAddress(prefix: 'OWNER' | 'BROADCASTER' | 'AGENT', gen: Gen = 1): Address | undefined {
  const name = envName(prefix, gen, 'ADDRESS');
  const raw = process.env[name]?.trim();
  if (raw) {
    if (!isAddress(raw)) fail(`${name} is not a valid address`);
    return getAddress(raw);
  }
  const key = readKey(prefix, gen);
  return key ? getAddress(privateKeyToAccount(key).address) : undefined;
}

/**
 * The BROADCASTER key (generation 1 or 2) that is a broadcaster of `vault`, so one script works on vault-01 and
 * vault-02. Only keys present in this process's environment are tried; returns undefined if none matches.
 */
export async function broadcasterKeyFor(client: PublicClient, vault: Address): Promise<{ key: Hex; address: Address; gen: Gen } | undefined> {
  const list = ((await withRetry(() => client.readContract({ address: vault, abi: basicAccountAbi, functionName: 'getBroadcasters' }))) as Address[]).map((a) => getAddress(a));
  for (const gen of [1, 2] as Gen[]) {
    const key = readKey('BROADCASTER', gen);
    if (!key) continue;
    const address = getAddress(privateKeyToAccount(key).address);
    if (list.includes(address)) return { key, address, gen };
  }
  return undefined;
}

/** The AGENT key (generation 1 or 2) whose wallet holds the AGENT role on `vault` (public `hasRole`). */
export async function agentKeyFor(client: PublicClient, vault: Address): Promise<{ key: Hex; address: Address; gen: Gen } | undefined> {
  for (const gen of [2, 1] as Gen[]) {
    const key = readKey('AGENT', gen);
    if (!key) continue;
    const address = getAddress(privateKeyToAccount(key).address);
    const has = await withRetry(() => client.readContract({ address: vault, abi: basicAccountAbi, functionName: 'hasRole', args: [AGENT_ROLE, address] })).catch(() => false);
    if (has) return { key, address, gen };
  }
  return undefined;
}

export async function sepoliaClient(): Promise<PublicClient> {
  const client = createPublicClient({ chain: sepolia, transport: http(rpcUrl()) }) as PublicClient;
  const chainId = await client.getChainId();
  if (chainId !== SEPOLIA_CHAIN_ID) fail(`RPC chain id is ${chainId}, expected ${SEPOLIA_CHAIN_ID}`);
  return client;
}

/** Vault address from `--vault <addr>`, else vault-01. */
export function vaultArg(): Address {
  const i = process.argv.indexOf('--vault');
  const raw = i >= 0 ? process.argv[i + 1] : process.argv.slice(2).find((a) => isAddress(a)) ?? VAULT_01;
  if (!raw || !isAddress(raw)) fail('invalid vault address');
  return getAddress(raw);
}

export async function withRetry<T>(fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const msg = (e as Error).message ?? '';
      const transient = /429|rate|HTTP request failed|timeout|ECONNRESET/i.test(msg);
      if (!transient || i >= tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
}

export function errorName(error: unknown): string {
  const data = extractRevertData(error, {
    ignoreSelectors: [
      GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
      RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
      GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    ],
  });
  if (!data || data === '0x') return 'empty';
  return decodeRevert(data, ALL_ERROR_ABI)?.errorName ?? `undecoded(${data.slice(0, 10)})`;
}

export function actionNames(bitmap: number): string[] {
  const out: string[] = [];
  for (let b = 0; b < 16; b++) if (bitmap & (1 << b)) out.push(ACTION_NAMES[b] ?? `bit${b}`);
  return out;
}

export function hasAction(bitmap: number, action: number): boolean {
  return (bitmap & (1 << action)) !== 0;
}

// ----------------------------------------------------------------------------- meta-tx (same as spike.ts)

export interface MetaCallArgs {
  signerKey: Hex;
  handlerSelector: Hex;
  operationType: Hex;
  target: Address;
  recordGasLimit: bigint;
  executionSelector: Hex;
  executionParams: Hex;
  abi: Abi;
  functionName: string;
}

/** Build and locally sign a meta-tx, then encode the outer handler call the broadcaster submits. */
export async function buildMetaTxCall(client: PublicClient, vault: Address, a: MetaCallArgs): Promise<Hex> {
  const signerAddr = getAddress(privateKeyToAccount(a.signerKey).address);
  const chainId = BigInt(await client.getChainId());
  const protocolVersion = await resolveProtocolVersion(client, vault);
  const deadline = (await client.getBlock()).timestamp + 3600n;
  const txParams = MetaTransactionBuilder.createTxParams(
    signerAddr,
    a.target,
    0n,
    a.recordGasLimit,
    a.operationType,
    a.executionSelector,
    a.executionParams,
  );
  const metaTxParams = MetaTransactionBuilder.createMetaTxParams(
    vault,
    a.handlerSelector,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
    deadline,
    0n,
    signerAddr,
    chainId,
  );
  const signer = new MetaTransactionSigner(client, undefined, vault, sepolia, protocolVersion);
  const unsigned = await signer.createUnsignedMetaTransactionForNew(txParams, metaTxParams);
  const signature = await privateKeyToAccount(a.signerKey).signTypedData({
    domain: { ...META_TX_DOMAIN, version: protocolVersion, chainId: Number(chainId), verifyingContract: vault },
    primaryType: 'MetaTransaction',
    types: META_TX_TYPES,
    message: buildTypedDataMessage(unsigned),
  } as never);
  const signed: MetaTransaction = { ...unsigned, signature };
  return encodeFunctionData({ abi: a.abi, functionName: a.functionName, args: [signed as unknown as never] });
}

/**
 * M4b (D21-A): sign a decision on an EXISTING request (a review hold) and encode the outer call the broadcaster submits.
 * action = SIGN_META_APPROVE -> approveTimeLockExecutionWithMetaTx (no timelock wait, EngineBlox.sol:557)
 * action = SIGN_META_CANCEL  -> cancelTimeLockExecutionWithMetaTx
 * Same signing path as buildMetaTxCall; the unsigned meta-tx comes from the contract (createUnsignedMetaTransactionForExisting).
 */
export async function buildExistingMetaTxCall(
  client: PublicClient,
  vault: Address,
  a: { signerKey: Hex; txId: bigint; decision: 'approve' | 'cancel'; abi: Abi },
): Promise<Hex> {
  const signerAddr = getAddress(privateKeyToAccount(a.signerKey).address);
  const chainId = BigInt(await client.getChainId());
  const protocolVersion = await resolveProtocolVersion(client, vault);
  const deadline = (await client.getBlock()).timestamp + 3600n;
  const approve = a.decision === 'approve';
  const metaTxParams = MetaTransactionBuilder.createMetaTxParams(
    vault,
    approve ? APPROVE_TIMELOCK_META_SELECTOR : CANCEL_TIMELOCK_META_SELECTOR,
    approve ? TxAction.SIGN_META_APPROVE : TxAction.SIGN_META_CANCEL,
    deadline,
    0n,
    signerAddr,
    chainId,
  );
  const signer = new MetaTransactionSigner(client, undefined, vault, sepolia, protocolVersion);
  const unsigned = await signer.createUnsignedMetaTransactionForExisting(a.txId, metaTxParams);
  const signature = await privateKeyToAccount(a.signerKey).signTypedData({
    domain: { ...META_TX_DOMAIN, version: protocolVersion, chainId: Number(chainId), verifyingContract: vault },
    primaryType: 'MetaTransaction',
    types: META_TX_TYPES,
    message: buildTypedDataMessage(unsigned),
  } as never);
  const signed: MetaTransaction = { ...unsigned, signature };
  return encodeFunctionData({
    abi: a.abi,
    functionName: approve ? 'approveTimeLockExecutionWithMetaTx' : 'cancelTimeLockExecutionWithMetaTx',
    args: [signed as unknown as never],
  });
}

/** TransactionEvent statuses + txIds from a list of logs (receipt or simulation). */
export function txEvents(logs: readonly unknown[]): Array<{ txId: bigint; status: string }> {
  const events = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: logs as never, strict: false }) as unknown as Array<{
    eventName: string;
    args: Record<string, unknown>;
  }>;
  return events.filter((e) => e.eventName === 'TransactionEvent').map((e) => ({ txId: BigInt(e.args.txId as bigint), status: txStatusName(Number(e.args.status)) }));
}

/**
 * Inner EngineBlox statuses for a call at an exact outer gas limit (eth_simulateV1).
 * A mined tx is not a successful one: an inner out-of-gas does not revert the outer tx.
 */
export async function innerStatuses(client: PublicClient, from: Address, vault: Address, data: Hex, gas: bigint): Promise<string[]> {
  const [block] = await client.simulateBlocks({ blocks: [{ calls: [{ account: from, to: vault, data, gas }] }] });
  const call = block?.calls[0];
  if (!call || call.status !== 'success') return ['OUTER_REVERT'];
  const events = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: call.logs ?? [], strict: false }) as unknown as Array<{
    eventName: string;
    args: Record<string, unknown>;
  }>;
  return events.filter((e) => e.eventName === 'TransactionEvent').map((e) => txStatusName(Number(e.args.status)));
}

// ----------------------------------------------------------------------------- read-back

export interface RoleInfo {
  hash: Hex;
  name: string;
  maxWallets: bigint;
  wallets: Address[];
  perms: Array<{ selector: Hex; bitmap: number }>;
}

export interface FunctionInfo {
  selector: Hex;
  signature: string;
  operationName: string;
  supportedBitmap: number;
  isGrantRevocable: boolean;
  targets: Address[];
}

export interface VaultSnapshot {
  vault: Address;
  block: bigint;
  owner: Address;
  broadcasters: Address[];
  recovery: Address;
  timeLockPeriodSec: bigint;
  roles: RoleInfo[];
  functions: FunctionInfo[];
  pending: bigint[];
  walletRoles: Record<string, Hex[]>;
  weth: bigint;
  usdc: bigint;
  allowance: bigint;
}

/**
 * Full read-back of a vault. Role-gated views are read with `reader` as the eth_call sender
 * (an address only; no key, nothing is signed or sent).
 */
export async function readSnapshot(client: PublicClient, vault: Address, reader: Address, watch: Address[]): Promise<VaultSnapshot> {
  const code = await client.getCode({ address: vault });
  if (!code || code === '0x') fail(`no contract code at ${vault}`);
  const read = <T>(functionName: string, args: readonly unknown[] = []) =>
    withRetry(() => client.readContract({ address: vault, abi: basicAccountAbi, functionName, args, account: reader }) as Promise<T>);

  const block = await client.getBlockNumber();
  const owner = getAddress(await read<Address>('owner'));
  const broadcasters = (await read<Address[]>('getBroadcasters')).map((a) => getAddress(a));
  const recovery = getAddress(await read<Address>('getRecovery'));
  const timeLockPeriodSec = await read<bigint>('getTimeLockPeriodSec');

  const roles: RoleInfo[] = [];
  for (const hash of await read<Hex[]>('getSupportedRoles')) {
    const [name, , maxWallets] = await read<[string, Hex, bigint, bigint, boolean]>('getRole', [hash]);
    const wallets = (await read<Address[]>('getAuthorizedWallets', [hash])).map((a) => getAddress(a));
    const perms = (await read<Array<{ functionSelector: Hex; grantedActionsBitmap: number }>>('getActiveRolePermissions', [hash])).map((p) => ({
      selector: p.functionSelector.toLowerCase() as Hex,
      bitmap: Number(p.grantedActionsBitmap),
    }));
    roles.push({ hash, name, maxWallets, wallets, perms });
  }

  const functions: FunctionInfo[] = [];
  for (const selector of await read<Hex[]>('getSupportedFunctions')) {
    const s = await read<{ functionSignature: string; operationName: string; supportedActionsBitmap: number; isGrantRevocable: boolean }>('getFunctionSchema', [selector]);
    let targets: Address[] = [];
    try {
      targets = (await read<Address[]>('getFunctionWhitelistTargets', [selector])).map((a) => getAddress(a));
    } catch {
      targets = [];
    }
    functions.push({
      selector: selector.toLowerCase() as Hex,
      signature: s.functionSignature,
      operationName: s.operationName,
      supportedBitmap: Number(s.supportedActionsBitmap),
      isGrantRevocable: s.isGrantRevocable,
      targets,
    });
  }

  const pending = await read<bigint[]>('getPendingTransactions');
  const walletRoles: Record<string, Hex[]> = {};
  for (const w of watch) walletRoles[w] = await read<Hex[]>('getWalletRoles', [w]);

  const erc = <T>(address: Address, functionName: 'balanceOf' | 'allowance', args: readonly Address[]) =>
    withRetry(() => client.readContract({ address, abi: erc20Abi, functionName, args } as never) as Promise<T>);
  const weth = await erc<bigint>(WETH, 'balanceOf', [vault]);
  const usdc = await erc<bigint>(USDC, 'balanceOf', [vault]);
  const allowance = await erc<bigint>(WETH, 'allowance', [vault, SWAP_ROUTER02]);

  return { vault, block, owner, broadcasters, recovery, timeLockPeriodSec, roles, functions, pending, walletRoles, weth, usdc, allowance };
}

export function roleOf(s: VaultSnapshot, hash: Hex): RoleInfo | undefined {
  return s.roles.find((r) => r.hash.toLowerCase() === hash.toLowerCase());
}

export function fnOf(s: VaultSnapshot, selector: Hex): FunctionInfo | undefined {
  return s.functions.find((f) => f.selector === selector.toLowerCase());
}

export function permBitmap(role: RoleInfo | undefined, selector: Hex): number | undefined {
  return role?.perms.find((p) => p.selector === selector.toLowerCase())?.bitmap;
}
