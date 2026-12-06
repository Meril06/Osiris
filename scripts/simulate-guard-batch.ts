// AI-generated with free-pi, review pending (M0 task 0.8, guard-batch revert diagnosis).
//
// SIMULATION ONLY. No transaction is ever sent. This script:
//   - builds a minimal guard batch (REGISTER_FUNCTION + ADD_TARGET_TO_WHITELIST)
//     and a separate role batch (CREATE_ROLE + ADD_WALLET + ADD_FUNCTION_TO_ROLE),
//   - signs each meta-transaction LOCALLY with the OWNER key (signTypedData; nothing
//     leaves the process; the key is never printed),
//   - simulates each call from the BROADCASTER address with a viem PUBLIC client at
//     gas 1.5M / 10M / 30M, plus estimateGas,
//   - decodes any revert with the SDK revert decoder and prints the error name,
//     printing "empty" when the node returned no revert data (the OOG signature).
//
// No wallet client, no signing service, no send. Read/simulate only.
//
// Usage:
//   npx tsx scripts/simulate-guard-batch.ts 0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C

import 'dotenv/config';
import {
  createPublicClient,
  encodeFunctionData,
  getAddress,
  http,
  isAddress,
  keccak256,
  toBytes,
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
  type MetaTransaction,
} from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };

const SEPOLIA_CHAIN_ID = 11155111;
// Target + selector for the only permitted swap (CLAUDE.md section 2.3 / BLOXCHAIN_NOTES A7).
// ADDRESSES.md still marks SwapRouter02 VERIFY, but the value is irrelevant to a whitelist sim.
const SWAP_ROUTER02 = getAddress('0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E');
const EXACT_INPUT_SINGLE_SIG = 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))';
const EXACT_INPUT_SINGLE_SELECTOR = toFunctionSelector(EXACT_INPUT_SINGLE_SIG); // 0x04e45aaf

// The real ABIs carry named nested tuple components; a human-readable signature does not, and
// viem cannot encode an unnamed nested tuple by object key. Use the shipped ABIs.
const guardHandlerAbi = guardControllerAbiJson as unknown as Abi;
const roleHandlerAbi = runtimeRbacAbiJson as unknown as Abi;

const GAS_LEVELS = [1_500_000n, 10_000_000n, 30_000_000n] as const;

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

/** Decode a thrown simulation error to an error name, or "empty" when there are no revert bytes. */
function decodeErrorName(error: unknown): string {
  const data = extractRevertData(error, {
    ignoreSelectors: [
      GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
      RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
    ],
  });
  if (!data || data === '0x') return 'empty';
  const decoded = decodeRevert(data, ALL_ERROR_ABI);
  return decoded?.errorName ?? `undecoded(${data.slice(0, 10)})`;
}

interface BuiltBatch {
  label: string;
  details: string;
  data: Hex;
}

/**
 * Build the meta-tx envelope, sign it locally with the OWNER account, and return
 * the encoded outer calldata (e.g. guardConfigBatchRequestAndApprove(metaTx)).
 */
async function buildSignedCall(
  args: {
    client: PublicClient;
    vault: Address;
    owner: Address;
    ownerKey: `0x${string}`;
    deadline: bigint;
    chainId: bigint;
    protocolVersion: string;
    handlerSelector: Hex;
    operationType: Hex;
    executionSelector: Hex;
    executionParams: Hex;
    abi: Abi;
    functionName: 'guardConfigBatchRequestAndApprove' | 'roleConfigBatchRequestAndApprove';
  },
): Promise<Hex> {
  const txParams = MetaTransactionBuilder.createTxParams(
    args.owner,
    args.vault,
    0n,
    8_000_000n,
    args.operationType,
    args.executionSelector,
    args.executionParams,
  );
  const metaTxParams = MetaTransactionBuilder.createMetaTxParams(
    args.vault,
    args.handlerSelector,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
    args.deadline,
    0n,
    args.owner,
    args.chainId,
  );

  const signer = new MetaTransactionSigner(args.client, undefined, args.vault, sepolia, args.protocolVersion);
  const unsigned = await signer.createUnsignedMetaTransactionForNew(txParams, metaTxParams);

  // Local EIP-712 signature with the OWNER key. Sends nothing.
  const ownerAccount = privateKeyToAccount(args.ownerKey);
  const domain = {
    ...META_TX_DOMAIN,
    version: args.protocolVersion,
    chainId: Number(args.chainId),
    verifyingContract: args.vault,
  };
  const typedData = {
    domain,
    primaryType: 'MetaTransaction',
    types: META_TX_TYPES,
    message: buildTypedDataMessage(unsigned),
  };
  const signature = await ownerAccount.signTypedData(typedData as never);
  const signed: MetaTransaction = { ...unsigned, signature };

  return encodeFunctionData({
    abi: args.abi,
    functionName: args.functionName,
    // The MetaTransaction object matches the tuple by field name; cast keeps TS quiet on the deep generic.
    args: [signed as unknown as never],
  });
}

async function simulateBatch(
  client: PublicClient,
  broadcaster: Address,
  vault: Address,
  batch: BuiltBatch,
): Promise<void> {
  // NOTE (A5): the outer call succeeding at 10M/30M means it no longer runs out of gas.
  // It does not prove the inner batch COMPLETED — an inner failure is recorded as FAILED
  // while the outer call still returns success. "OK" here = outer call did not revert.
  console.log(`BATCH ${batch.label.padEnd(5)} ${batch.details}`);
  for (const gas of GAS_LEVELS) {
    const label = gas.toLocaleString('en-US');
    try {
      await client.call({ account: broadcaster, to: vault, data: batch.data, gas });
      console.log(`  gas ${label.padStart(11)} -> OK`);
    } catch (e) {
      console.log(`  gas ${label.padStart(11)} -> ${decodeErrorName(e)}`);
    }
  }
  try {
    const est = await client.estimateGas({ account: broadcaster, to: vault, data: batch.data });
    console.log(`  estimateGas       -> ${est}`);
  } catch (e) {
    console.log(`  estimateGas       -> ${decodeErrorName(e)}`);
  }
}

async function main(): Promise<void> {
  console.log('PLAN');
  console.log('  guardConfigBatchExecutionParams + encodeRegisterFunction + encodeAddTargetToWhitelist');
  console.log('    -> REGISTER_FUNCTION(exactInputSingle 0x04e45aaf), ADD_TARGET_TO_WHITELIST(SwapRouter02)');
  console.log('  roleConfigBatchExecutionParams + encodeCreateRole + encodeAddWallet + encodeAddFunctionToRole');
  console.log('    -> CREATE_ROLE(AGENT), ADD_WALLET(AGENT), ADD_FUNCTION_TO_ROLE(AGENT, exactInputSingle)');
  console.log('  MetaTransactionBuilder.createTxParams/createMetaTxParams + createUnsignedMetaTransactionForNew');
  console.log('  buildTypedDataMessage + privateKeyToAccount().signTypedData -> local OWNER signature');
  console.log('  client.call (eth_call) at 1.5M/10M/30M + client.estimateGas; decodeRevert on failure');
  console.log('  (guard and role are separate entry points per DECISIONS A1; both are simulated below)');
  console.log('');

  const vaultArg = process.argv[2];
  if (!vaultArg) fail('usage: npx tsx scripts/simulate-guard-batch.ts <vault address>');
  if (!isAddress(vaultArg)) fail(`not a valid address: ${vaultArg}`);
  const vault = getAddress(vaultArg);

  const rpcUrl = process.env.SEPOLIA_RPC_URL ?? process.env.RPC_URL;
  if (!rpcUrl) fail('SEPOLIA_RPC_URL (or RPC_URL) is not set in .env');

  const ownerKey = readKey('OWNER');
  if (!ownerKey) fail('OWNER_PRIVATE_KEY is required to sign (locally)');
  const ownerAccount = privateKeyToAccount(ownerKey);
  const owner = getAddress(ownerAccount.address);

  const broadcaster = readAddr('BROADCASTER') ?? (readKey('BROADCASTER') ? privateKeyToAccount(readKey('BROADCASTER')!).address : undefined);
  if (!broadcaster) fail('BROADCASTER_ADDRESS or BROADCASTER_PRIVATE_KEY is required (simulation sender)');
  const broadcasterAddr = getAddress(broadcaster);

  const agent = readAddr('AGENT') ?? (readKey('AGENT') ? privateKeyToAccount(readKey('AGENT')!).address : undefined);
  if (!agent) fail('AGENT_ADDRESS or AGENT_PRIVATE_KEY is required (role batch wallet)');

  const client = createPublicClient({ chain: sepolia, transport: http(rpcUrl) });
  const chainId = BigInt(await client.getChainId());
  if (Number(chainId) !== SEPOLIA_CHAIN_ID) fail(`RPC chain id is ${chainId}, expected ${SEPOLIA_CHAIN_ID}`);

  const code = await client.getCode({ address: vault });
  if (!code || code === '0x') fail(`no contract code at ${vault}`);

  const protocolVersion = await resolveProtocolVersion(client, vault);
  const deadline = (await client.getBlock()).timestamp + 3600n;

  console.log(`VAULT       ${vault}`);
  console.log(`OWNER       ${owner}`);
  console.log(`BROADCASTER ${broadcasterAddr}`);
  console.log(`AGENT       ${getAddress(agent)}`);
  console.log('');

  // ---- Guard batch: register exactInputSingle, then whitelist the router for it ----
  const defAddr = vault; // the pure encoders ignore this address; type requires one
  const registerData = encodeRegisterFunction(client, defAddr, EXACT_INPUT_SINGLE_SIG, 'EXACT_INPUT_SINGLE', [
    TxAction.EXECUTE_TIME_DELAY_REQUEST,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
  ]);
  const whitelistData = encodeAddTargetToWhitelist(client, defAddr, EXACT_INPUT_SINGLE_SELECTOR, SWAP_ROUTER02);
  const guardExecParams = guardConfigBatchExecutionParams(client, defAddr, [
    { actionType: GuardConfigActionType.REGISTER_FUNCTION, data: registerData },
    { actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: whitelistData },
  ]);
  const guardCallData = await buildSignedCall({
    client,
    vault,
    owner,
    ownerKey,
    deadline,
    chainId,
    protocolVersion,
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
    operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_CONFIG_BATCH,
    executionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: guardExecParams,
    abi: guardHandlerAbi,
    functionName: 'guardConfigBatchRequestAndApprove',
  });

  // ---- Role batch: create AGENT role, add the agent wallet, grant exactInputSingle ----
  const agentRole = keccak256(toBytes('AGENT'));
  const permBitmap = createBitmapFromActions([TxAction.SIGN_META_REQUEST_AND_APPROVE]);
  const roleExecParams = roleConfigBatchExecutionParams(client, defAddr, [
    { actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(client, defAddr, 'AGENT', 3n) },
    { actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(client, defAddr, agentRole, getAddress(agent)) },
    {
      actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
      data: encodeAddFunctionToRole(client, defAddr, agentRole, {
        functionSelector: EXACT_INPUT_SINGLE_SELECTOR,
        grantedActionsBitmap: permBitmap,
      }),
    },
  ]);
  const roleCallData = await buildSignedCall({
    client,
    vault,
    owner,
    ownerKey,
    deadline,
    chainId,
    protocolVersion,
    handlerSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
    operationType: RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH,
    executionSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: roleExecParams,
    abi: roleHandlerAbi,
    functionName: 'roleConfigBatchRequestAndApprove',
  });

  await simulateBatch(client, broadcasterAddr, vault, {
    label: 'guard',
    details: `register=0x04e45aaf target=${SWAP_ROUTER02}`,
    data: guardCallData,
  });
  await simulateBatch(client, broadcasterAddr, vault, {
    label: 'role',
    details: 'CREATE_ROLE(AGENT)+ADD_WALLET+ADD_FUNCTION_TO_ROLE',
    data: roleCallData,
  });

  console.log('');
  console.log('No transaction was sent. Simulation only.');
}

main().catch((e: unknown) => fail((e as Error).message));
