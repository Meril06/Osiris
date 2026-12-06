// AI-generated with free-pi, review pending (M0 task 0.8: spike, one allowed + one blocked call).
//
// Default = DRY-RUN (simulate only, no send). Sending requires an explicit --send flag.
// This is the only file that can send; when run without --send it only eth_calls + estimateGas.
//
// Stages (pass as the first argument):
//   guard    owner-signed guard batch: REGISTER_FUNCTION(exactInputSingle) + ADD_TARGET_TO_WHITELIST(router)
//   role     owner-signed role batch: CREATE_ROLE(AGENT)+ADD_WALLET+ADD_FUNCTION_TO_ROLE (agent + broadcaster grants)
//   verify   read back whitelist + role permissions from the vault (view functions only)
//   allowed  agent-signed requestAndApproveExecution -> SwapRouter02.exactInputSingle (the permitted swap)
//   blocked  agent-signed requestAndApproveExecution -> non-whitelisted target (reverts on-chain, D20-A)
//
// Usage:
//   npx tsx scripts/spike.ts guard                # dry-run
//   npx tsx scripts/spike.ts guard --send         # OWNER signs, BROADCASTER submits (you run this)
//
// Secrets: keys are read from .env at runtime and used only to sign/derive addresses. Nothing is printed.

import 'dotenv/config';
import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  formatEther,
  formatGwei,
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
  type TransactionReceipt,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  ALL_ERROR_ABI,
  ENGINE_BLOX_EVENTS_ABI,
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  GUARD_CONTROLLER_OPERATION_TYPES,
  META_TX_DOMAIN,
  META_TX_TYPES,
  MetaTransactionBuilder,
  MetaTransactionSigner,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  RoleConfigActionType,
  GuardConfigActionType,
  TxAction,
  buildTypedDataMessage,
  createBitmapFromActions,
  decodeRevert,
  encodeAddFunctionToRole,
  encodeAddTargetToWhitelist,
  encodeAddWallet,
  encodeCreateRole,
  encodeRegisterFunction,
  extractRevertData,
  guardConfigBatchExecutionParams,
  resolveProtocolVersion,
  roleConfigBatchExecutionParams,
  txStatusName,
  type FunctionPermission,
  type MetaTransaction,
} from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };
import basicAccountAbiJson from '@bloxchain/contracts/abi/BasicAccount.abi.json' with { type: 'json' };

type Stage = 'guard' | 'role' | 'verify' | 'allowed' | 'blocked';

const SEPOLIA_CHAIN_ID = 11155111;
const DEFAULT_VAULT = getAddress('0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C');
const SWAP_ROUTER02 = getAddress('0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E');
const WETH = getAddress('0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14');
const USDC = getAddress('0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238');
const FEE_TIER = 3000;
const SWAP_AMOUNT_IN = 100_000_000_000_000n; // 0.0001 WETH (cheapest viable swap)
const EXACT_INPUT_SINGLE_SIG = 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))';
const EXACT_INPUT_SINGLE_SELECTOR = toFunctionSelector(EXACT_INPUT_SINGLE_SIG); // 0x04e45aaf

const AGENT_ROLE = keccak256(stringToHex('AGENT'));
// NOTE: do NOT use the SDK's ROLES.* constants — they are double-encoded (bytes66) by the SDK
// keccak helper. Compute the role hash directly from the name (EngineBlox: keccak256(bytes(name))).
const BROADCASTER_ROLE = keccak256(stringToHex('BROADCASTER_ROLE'));
const GAS_CONFIG = 10_000_000n; // config batches (unused gas refunded)
// Role batch: 10M leaves the inner executeRoleConfigBatch out of gas (inner FAILED, empty result, receipt
// still "success"; vault-01 txIds 3 and 4). eth_simulateV1 of the same signed tx: 10M -> FAILED,
// 15M -> COMPLETED with gasUsed 9,708,765. See evidence/LOG.md (0.8 diagnosis).
const GAS_ROLE = 15_000_000n;
const BLOCKED_GAS = 1_000_000n; // manual gas for the deliberately-failing send

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const runtimeRbacAbi = runtimeRbacAbiJson as unknown as Abi;
const basicAccountAbi = basicAccountAbiJson as unknown as Abi;
const routerAbi = parseAbi([
  'struct ExactInputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
  'function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)',
]);
const erc20Abi = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
]);

// ----------------------------------------------------------------------------- helpers

function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function readKey(prefix: string): `0x${string}` | undefined {
  const raw = process.env[`${prefix}_PRIVATE_KEY`]?.trim();
  if (!raw) return undefined;
  const key = raw.startsWith('0x') ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) fail(`${prefix}_PRIVATE_KEY is not a 32-byte hex key`);
  return key as `0x${string}`;
}

function readAddr(prefix: string): Address | undefined {
  const raw = process.env[`${prefix}_ADDRESS`]?.trim();
  if (!raw) return undefined;
  if (!isAddress(raw)) fail(`${prefix}_ADDRESS is not a valid address`);
  return getAddress(raw);
}

function hasBit(bitmap: number, action: number): boolean {
  return (bitmap & (1 << action)) !== 0;
}

function decodeErrorName(error: unknown): string {
  const data = extractRevertData(error, {
    ignoreSelectors: [
      GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
      RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
      GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    ],
  });
  if (!data || data === '0x') return 'empty';
  const decoded = decodeRevert(data, ALL_ERROR_ABI);
  return decoded?.errorName ?? `undecoded(${data.slice(0, 10)})`;
}

interface Ctx {
  client: PublicClient;
  vault: Address;
  chainId: bigint;
  protocolVersion: string;
  deadline: bigint;
  owner: Address;
  ownerKey: `0x${string}`;
  agent: Address;
  agentKey: `0x${string}`;
  broadcaster: Address;
  broadcasterKey: `0x${string}` | undefined;
  send: boolean;
}

// Build + locally sign a meta-transaction, then encode the outer handler call.
async function buildMetaTxCall(
  ctx: Ctx,
  args: {
    signerKey: `0x${string}`;
    signerAddr: Address;
    handlerSelector: Hex;
    operationType: Hex;
    target: Address;
    value: bigint;
    recordGasLimit: bigint;
    executionSelector: Hex;
    executionParams: Hex;
    abi: Abi;
    functionName: string;
  },
): Promise<Hex> {
  const txParams = MetaTransactionBuilder.createTxParams(
    args.signerAddr,
    args.target,
    args.value,
    args.recordGasLimit,
    args.operationType,
    args.executionSelector,
    args.executionParams,
  );
  const metaTxParams = MetaTransactionBuilder.createMetaTxParams(
    ctx.vault,
    args.handlerSelector,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
    ctx.deadline,
    0n,
    args.signerAddr,
    ctx.chainId,
  );
  const signer = new MetaTransactionSigner(ctx.client, undefined, ctx.vault, sepolia, ctx.protocolVersion);
  const unsigned = await signer.createUnsignedMetaTransactionForNew(txParams, metaTxParams);

  const account = privateKeyToAccount(args.signerKey);
  const typedData = {
    domain: { ...META_TX_DOMAIN, version: ctx.protocolVersion, chainId: Number(ctx.chainId), verifyingContract: ctx.vault },
    primaryType: 'MetaTransaction',
    types: META_TX_TYPES,
    message: buildTypedDataMessage(unsigned),
  };
  const signature = await account.signTypedData(typedData as never);
  const signed: MetaTransaction = { ...unsigned, signature };

  return encodeFunctionData({ abi: args.abi, functionName: args.functionName, args: [signed as unknown as never] });
}

function exactInputSingleParams(recipient: Address): string {
  // Encoded args only (the guard prepends the executionSelector itself). See EngineBlox.buildCallData.
  const full = encodeFunctionData({
    abi: routerAbi,
    functionName: 'exactInputSingle',
    args: [
      {
        tokenIn: WETH,
        tokenOut: USDC,
        fee: FEE_TIER,
        recipient,
        amountIn: SWAP_AMOUNT_IN,
        amountOutMinimum: 0n,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
  return `0x${full.slice(10)}`;
}

// ----------------------------------------------------------------------------- builders

async function buildGuard(ctx: Ctx): Promise<Hex> {
  const def = ctx.vault; // encoders are pure; type requires an address
  const registerData = encodeRegisterFunction(ctx.client, def, EXACT_INPUT_SINGLE_SIG, 'EXACT_INPUT_SINGLE', [
    TxAction.EXECUTE_TIME_DELAY_REQUEST,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
    TxAction.EXECUTE_META_REQUEST_AND_APPROVE,
  ]);
  const whitelistData = encodeAddTargetToWhitelist(ctx.client, def, EXACT_INPUT_SINGLE_SELECTOR, SWAP_ROUTER02);
  const params = guardConfigBatchExecutionParams(ctx.client, def, [
    { actionType: GuardConfigActionType.REGISTER_FUNCTION, data: registerData },
    { actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: whitelistData },
  ]);
  return buildMetaTxCall(ctx, {
    signerKey: ctx.ownerKey,
    signerAddr: ctx.owner,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_CONFIG_BATCH,
    target: ctx.vault,
    value: 0n,
    recordGasLimit: 8_000_000n,
    executionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: params,
    abi: guardControllerAbi,
    functionName: 'guardConfigBatchRequestAndApprove',
  });
}

async function buildRole(ctx: Ctx, agentRoleExists: boolean): Promise<Hex> {
  const def = ctx.vault;
  const signBitmap = createBitmapFromActions([TxAction.SIGN_META_REQUEST_AND_APPROVE]);
  const execBitmap = createBitmapFromActions([TxAction.EXECUTE_META_REQUEST_AND_APPROVE]);
  const actions = [] as { actionType: RoleConfigActionType; data: Hex }[];
  if (!agentRoleExists) {
    actions.push({ actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(ctx.client, def, 'AGENT', 3n) });
  }
  actions.push(
    { actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(ctx.client, def, AGENT_ROLE, ctx.agent) },
    {
      actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
      data: encodeAddFunctionToRole(ctx.client, def, AGENT_ROLE, {
        functionSelector: EXACT_INPUT_SINGLE_SELECTOR,
        grantedActionsBitmap: signBitmap,
      }),
    },
    {
      actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
      data: encodeAddFunctionToRole(ctx.client, def, AGENT_ROLE, {
        functionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex,
        grantedActionsBitmap: signBitmap,
      }),
    },
    {
      actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
      data: encodeAddFunctionToRole(ctx.client, def, BROADCASTER_ROLE, {
        functionSelector: EXACT_INPUT_SINGLE_SELECTOR,
        grantedActionsBitmap: execBitmap,
      }),
    },
  );
  const params = roleConfigBatchExecutionParams(ctx.client, def, actions);
  return buildMetaTxCall(ctx, {
    signerKey: ctx.ownerKey,
    signerAddr: ctx.owner,
    handlerSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
    operationType: RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH,
    target: ctx.vault,
    value: 0n,
    recordGasLimit: 8_000_000n,
    executionSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: params,
    abi: runtimeRbacAbi,
    functionName: 'roleConfigBatchRequestAndApprove',
  });
}

async function buildExecution(ctx: Ctx, target: Address): Promise<Hex> {
  return buildMetaTxCall(ctx, {
    signerKey: ctx.agentKey,
    signerAddr: ctx.agent,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION,
    target,
    value: 0n,
    recordGasLimit: 500_000n,
    executionSelector: EXACT_INPUT_SINGLE_SELECTOR,
    executionParams: exactInputSingleParams(ctx.vault) as Hex,
    abi: guardControllerAbi,
    functionName: 'requestAndApproveExecution',
  });
}

// ----------------------------------------------------------------------------- send / simulate

async function preflightBalances(ctx: Ctx, sendGas: bigint): Promise<void> {
  const [broadcasterBal, ownerBal, gasPrice] = await Promise.all([
    ctx.client.getBalance({ address: ctx.broadcaster }),
    ctx.client.getBalance({ address: ctx.owner }),
    ctx.client.getGasPrice(),
  ]);
  const worst = sendGas * gasPrice;
  console.log(`BROADCASTER balance ${formatEther(broadcasterBal)} ETH`);
  console.log(`OWNER       balance ${formatEther(ownerBal)} ETH`);
  console.log(`gasPrice    ${formatGwei(gasPrice)} gwei`);
  console.log(`worst case  ${sendGas} gas = ${formatEther(worst)} ETH`);
  if (broadcasterBal < worst) fail(`broadcaster cannot cover ${sendGas} gas at the current price`);
}

// A mined tx is not a successful one: an inner failure (e.g. out of gas inside the guarded call) does not
// revert the outer tx, and eth_call/estimateGas only see the outer call. eth_simulateV1 returns logs, so
// the inner TxStatus can be checked at the exact gas limit that will be sent.
async function innerStatuses(ctx: Ctx, data: Hex, gas: bigint): Promise<string[]> {
  const [block] = await ctx.client.simulateBlocks({
    blocks: [{ calls: [{ account: ctx.broadcaster, to: ctx.vault, data, gas }] }],
  });
  const call = block?.calls[0];
  if (!call || call.status !== 'success') return ['OUTER_REVERT'];
  const events = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: call.logs ?? [], strict: false }) as unknown as Array<{
    eventName: string;
    args: Record<string, unknown>;
  }>;
  return events.filter((e) => e.eventName === 'TransactionEvent').map((e) => txStatusName(Number(e.args.status)));
}

function printReceipt(hash: Hex, receipt: TransactionReceipt): void {
  console.log(`tx          ${hash}`);
  console.log(`link        https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`status      ${receipt.status}`);
  console.log(`gasUsed     ${receipt.gasUsed}`);
  if (receipt.status === 'success') {
    try {
      const events = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: receipt.logs });
      for (const e of events as Array<{ eventName: string; args: Record<string, unknown> }>) {
        if (e.eventName === 'TransactionEvent') {
          const status = Number(e.args.status);
          console.log(`TransactionEvent txId=${e.args.txId} status=${txStatusName(status)}`);
        }
      }
    } catch {
      /* no decodable events */
    }
  }
}

async function runStage(ctx: Ctx, stage: Stage, data: Hex, gas: bigint): Promise<void> {
  if (stage === 'blocked') {
    // Deliberately failing send: NO pre-simulation, manual gas, so the revert lands on-chain.
    if (!ctx.send) {
      try {
        await ctx.client.call({ account: ctx.broadcaster, to: ctx.vault, data, gas });
        console.log('dry-run     OK (unexpected: guard did NOT block)');
      } catch (e) {
        console.log(`dry-run     ${decodeErrorName(e)}`);
      }
      return;
    }
    if (!ctx.broadcasterKey) fail('BROADCASTER_PRIVATE_KEY required to send');
    const wallet = createWalletClient({ account: privateKeyToAccount(ctx.broadcasterKey), chain: sepolia, transport: http(rpcUrlOf(ctx)) });
    const hash = await wallet.sendTransaction({ to: ctx.vault, data, gas });
    const receipt = await ctx.client.waitForTransactionReceipt({ hash });
    printReceipt(hash, receipt);
    if (receipt.status === 'reverted') {
      try {
        await ctx.client.call({ account: ctx.broadcaster, to: ctx.vault, data, blockNumber: receipt.blockNumber - 1n });
      } catch (e) {
        console.log(`revert      ${decodeErrorName(e)}`);
      }
    }
    return;
  }

  // Fresh pre-send simulation (guard, role, allowed).
  try {
    await ctx.client.call({ account: ctx.broadcaster, to: ctx.vault, data, gas });
  } catch (e) {
    if (ctx.send) fail(`pre-send simulation failed: ${decodeErrorName(e)}`);
    console.log(`simulate    ${decodeErrorName(e)}`);
    return;
  }
  let est: bigint;
  try {
    est = await ctx.client.estimateGas({ account: ctx.broadcaster, to: ctx.vault, data });
  } catch (e) {
    console.log(`estimateGas ${decodeErrorName(e)}`);
    if (ctx.send) fail('estimateGas failed');
    return;
  }
  console.log(`simulate    OK (outer call only)`);
  console.log(`estimateGas ${est} (outer only; can be below what the inner call needs)`);
  const sendGas = stage === 'allowed' ? est * 2n : gas;
  const statuses = await innerStatuses(ctx, data, sendGas);
  const inner = statuses[statuses.length - 1] ?? 'NONE';
  console.log(`inner sim   gas ${sendGas}: [${statuses.join(' -> ')}]`);
  if (inner !== 'COMPLETED') {
    if (ctx.send) fail(`inner execution would end ${inner} at gas ${sendGas}; not sending`);
    console.log(`WARNING     inner execution would end ${inner} at gas ${sendGas}`);
    return;
  }
  if (!ctx.send) return;

  await preflightBalances(ctx, sendGas);
  if (!ctx.broadcasterKey) fail('BROADCASTER_PRIVATE_KEY required to send');
  const wallet = createWalletClient({ account: privateKeyToAccount(ctx.broadcasterKey), chain: sepolia, transport: http(rpcUrlOf(ctx)) });
  const hash = await wallet.sendTransaction({ to: ctx.vault, data, gas: sendGas });
  const receipt = await ctx.client.waitForTransactionReceipt({ hash });
  printReceipt(hash, receipt);
}

// Keep the rpc url out of Ctx (never print it); resolve it lazily for the wallet client.
let _rpcUrl: string | undefined;
function rpcUrlOf(_ctx: Ctx): string {
  if (_rpcUrl) return _rpcUrl;
  const url = process.env.SEPOLIA_RPC_URL ?? process.env.RPC_URL;
  if (!url) fail('SEPOLIA_RPC_URL (or RPC_URL) is not set in .env');
  _rpcUrl = url;
  return url;
}

// ----------------------------------------------------------------------------- verify

async function runVerify(ctx: Ctx): Promise<void> {
  const read = <T>(functionName: string, args: readonly unknown[]) =>
    ctx.client.readContract({
      address: ctx.vault,
      abi: basicAccountAbi,
      functionName,
      args,
      account: ctx.broadcaster, // role-gated views: read as a role holder
    }) as Promise<T>;

  // Whitelist: exactInputSingle -> SwapRouter02
  try {
    const targets = await read<Address[]>('getFunctionWhitelistTargets', [EXACT_INPUT_SINGLE_SELECTOR]);
    const present = targets.map((t) => getAddress(t)).includes(SWAP_ROUTER02);
    console.log(`whitelist   exactInputSingle SwapRouter02 ${present ? 'PRESENT' : 'ABSENT'} (${targets.length} target(s))`);
  } catch (e) {
    console.log(`whitelist   exactInputSingle ${decodeErrorName(e)}`);
  }

  // Schema registered?
  try {
    const schema = await read<{ functionSelector: Hex; supportedActionsBitmap: number }>('getFunctionSchema', [
      EXACT_INPUT_SINGLE_SELECTOR,
    ]);
    console.log(`schema      exactInputSingle REGISTERED bitmap=${schema.supportedActionsBitmap}`);
  } catch (e) {
    console.log(`schema      exactInputSingle ${decodeErrorName(e)}`);
  }

  // Agent role: wallet + permissions
  try {
    const wallets = await read<Address[]>('getAuthorizedWallets', [AGENT_ROLE]);
    const has = wallets.map((w) => getAddress(w)).includes(ctx.agent);
    console.log(`agent role  wallet ${has ? 'PRESENT' : 'ABSENT'} (${wallets.length} wallet(s))`);
  } catch (e) {
    console.log(`agent role  wallet ${decodeErrorName(e)}`);
  }

  const checkPerm = async (label: string, roleHash: Hex, selector: Hex, action: number) => {
    try {
      const perms = await read<FunctionPermission[]>('getActiveRolePermissions', [roleHash]);
      const row = perms.find((p) => p.functionSelector.toLowerCase() === selector.toLowerCase());
      const granted = row ? hasBit(Number(row.grantedActionsBitmap), action) : false;
      console.log(`perm        ${label} ${granted ? 'PRESENT' : 'ABSENT'}`);
    } catch (e) {
      console.log(`perm        ${label} ${decodeErrorName(e)}`);
    }
  };
  await checkPerm('AGENT exactInputSingle SIGN', AGENT_ROLE, EXACT_INPUT_SINGLE_SELECTOR, TxAction.SIGN_META_REQUEST_AND_APPROVE);
  await checkPerm(
    'AGENT requestAndApprove SIGN',
    AGENT_ROLE,
    GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
  );
  await checkPerm(
    'BROADCASTER exactInputSingle EXECUTE',
    BROADCASTER_ROLE,
    EXACT_INPUT_SINGLE_SELECTOR,
    TxAction.EXECUTE_META_REQUEST_AND_APPROVE,
  );
}

// ----------------------------------------------------------------------------- main

async function agentRoleExists(client: PublicClient, vault: Address, as: Address): Promise<boolean> {
  try {
    await client.readContract({
      address: vault,
      abi: basicAccountAbi,
      functionName: 'getRole',
      args: [AGENT_ROLE],
      account: as,
    });
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const stageArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const stages: Stage[] = ['guard', 'role', 'verify', 'allowed', 'blocked'];
  if (!stageArg || !stages.includes(stageArg as Stage)) fail(`usage: npx tsx scripts/spike.ts <${stages.join('|')}> [--send]`);
  const stage = stageArg as Stage;
  const send = process.argv.includes('--send');

  const vaultArgIdx = process.argv.indexOf('--vault');
  const vaultRaw = vaultArgIdx >= 0 ? process.argv[vaultArgIdx + 1] : DEFAULT_VAULT;
  if (!vaultRaw || !isAddress(vaultRaw)) fail('invalid vault address');
  const vault = getAddress(vaultRaw);

  const url = process.env.SEPOLIA_RPC_URL ?? process.env.RPC_URL;
  if (!url) fail('SEPOLIA_RPC_URL (or RPC_URL) is not set in .env');
  const client = createPublicClient({ chain: sepolia, transport: http(url) });
  const chainId = BigInt(await client.getChainId());
  if (Number(chainId) !== SEPOLIA_CHAIN_ID) fail(`RPC chain id is ${chainId}, expected ${SEPOLIA_CHAIN_ID}`);
  const code = await client.getCode({ address: vault });
  if (!code || code === '0x') fail(`no contract code at ${vault}`);

  const ownerKey = readKey('OWNER');
  if (!ownerKey) fail('OWNER_PRIVATE_KEY required (signs config batches)');
  const agentKey = readKey('AGENT');
  if (!agentKey) fail('AGENT_PRIVATE_KEY required (signs action meta-txs)');
  const owner = getAddress(privateKeyToAccount(ownerKey).address);
  const agent = getAddress(privateKeyToAccount(agentKey).address);
  const broadcasterKey = readKey('BROADCASTER');
  const broadcaster = readAddr('BROADCASTER') ?? (broadcasterKey ? getAddress(privateKeyToAccount(broadcasterKey).address) : undefined);
  if (!broadcaster) fail('BROADCASTER_ADDRESS or BROADCASTER_PRIVATE_KEY required (submitter)');

  const ctx: Ctx = {
    client,
    vault,
    chainId,
    protocolVersion: await resolveProtocolVersion(client, vault),
    deadline: (await client.getBlock()).timestamp + 3600n,
    owner,
    ownerKey,
    agent,
    agentKey,
    broadcaster,
    broadcasterKey,
    send,
  };

  console.log(`stage       ${stage}${send ? ' (SEND)' : ' (dry-run)'}`);
  console.log(`VAULT       ${vault}`);
  console.log(`OWNER       ${owner}`);
  console.log(`BROADCASTER ${broadcaster}`);
  console.log(`AGENT       ${agent}`);

  switch (stage) {
    case 'guard':
      await runStage(ctx, 'guard', await buildGuard(ctx), GAS_CONFIG);
      break;
    case 'role':
      await runStage(ctx, 'role', await buildRole(ctx, await agentRoleExists(client, vault, broadcaster)), GAS_ROLE);
      break;
    case 'verify':
      await runVerify(ctx);
      break;
    case 'allowed': {
      const used = await client.readContract({ address: WETH, abi: erc20Abi, functionName: 'balanceOf', args: [vault] });
      const allowance = await client.readContract({
        address: WETH,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [vault, SWAP_ROUTER02],
      });
      console.log(`vault WETH  ${used} (need >= ${SWAP_AMOUNT_IN})`);
      console.log(`allowance   ${allowance} (need >= ${SWAP_AMOUNT_IN})`);
      await runStage(ctx, 'allowed', await buildExecution(ctx, SWAP_ROUTER02), GAS_CONFIG);
      break;
    }
    case 'blocked':
      // Same exactInputSingle call, but to a target that is NOT whitelisted (USDC).
      await runStage(ctx, 'blocked', await buildExecution(ctx, USDC), BLOCKED_GAS);
      break;
    default:
      fail('unreachable');
  }
}

main().catch((e: unknown) => fail((e as Error).message));
