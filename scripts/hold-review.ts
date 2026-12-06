// AI-generated with claude-code, review pending (M4b task 4.4/4.5: the human owner reviews a held swap; D17-A, D21-A).
//
// A tainted or over-cap proposal is filed by the broadcaster as a PENDING vault request (executeWithTimeLock). Only
// the OWNER can decide it:
//   list                      (default, no keys)  every pending request with its decoded swap
//   --cancel  <txId>          OWNER signs SIGN_META_CANCEL,  BROADCASTER submits cancelTimeLockExecutionWithMetaTx
//   --approve <txId>          OWNER signs SIGN_META_APPROVE, BROADCASTER submits approveTimeLockExecutionWithMetaTx
//                             (meta approve does not wait for the 24 h timelock, EngineBlox.sol:557; the guard still
//                             checks target + function and the swap runs from the vault)
// Decisions are DRY-RUN by default: the call is simulated and must end CANCELLED / COMPLETED. `--send` submits.
// The AGENT can never do any of this: it holds no approve/cancel permission (read-vault.ts checks it).
// Keys: list = none (check env, role-gated views read with the BROADCASTER address); decide = owner env.
// Usage:
//   npx tsx scripts/hold-review.ts [--broadcaster 0x...]
//   npx tsx scripts/hold-review.ts --cancel 12 [--send]
//   npx tsx scripts/hold-review.ts --approve 12 [--send]

import { createWalletClient, decodeFunctionData, formatUnits, getAddress, http, parseAbi, type Abi, type Address, type Hex, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { txStatusName } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import { loadEnv } from '../agent/src/env.js';
import {
  EXACT_INPUT_SINGLE_SELECTOR,
  USDC,
  basicAccountAbi,
  buildExistingMetaTxCall,
  erc20Abi,
  errorName,
  fail,
  innerStatuses,
  broadcasterKeyFor,
  readKey,
  rpcUrl,
  sepoliaClient,
  txEvents,
  walletAddress,
  withRetry,
} from './lib/vault.js';
import { resolveGuard } from '../agent/src/ens.js';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const routerAbi = parseAbi([
  'struct P { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
  'function exactInputSingle(P params) payable returns (uint256)',
]);

interface TxRecord {
  txId: bigint;
  releaseTime: bigint;
  status: number;
  params: { requester: Address; target: Address; value: bigint; gasLimit: bigint; operationType: Hex; executionSelector: Hex; executionParams: Hex };
}

function describe(r: TxRecord): string {
  const p = r.params;
  let what = `${p.executionSelector} on ${p.target}`;
  if (p.executionSelector.toLowerCase() === EXACT_INPUT_SINGLE_SELECTOR.toLowerCase()) {
    try {
      const { args } = decodeFunctionData({ abi: routerAbi, data: `${EXACT_INPUT_SINGLE_SELECTOR}${p.executionParams.slice(2)}` as Hex });
      const s = args[0];
      what = `exactInputSingle ${formatUnits(s.amountIn, 18)} WETH -> USDC (min ${formatUnits(s.amountOutMinimum, 6)}), fee ${s.fee}, recipient ${s.recipient}`;
    } catch {
      what = 'exactInputSingle (undecodable params)';
    }
  }
  return what;
}

async function readHold(c: PublicClient, vault: Address, reader: Address, txId: bigint): Promise<TxRecord> {
  return (await withRetry(() => c.readContract({ address: vault, abi: basicAccountAbi, functionName: 'getTransaction', args: [txId], account: reader }))) as unknown as TxRecord;
}

async function list(c: PublicClient, vault: Address, reader: Address): Promise<void> {
  const pending = (await withRetry(() => c.readContract({ address: vault, abi: basicAccountAbi, functionName: 'getPendingTransactions', account: reader }))) as bigint[];
  const now = (await c.getBlock()).timestamp;
  console.log(`vault      ${vault}`);
  console.log(`pending    ${pending.length === 0 ? 'none' : pending.join(', ')}`);
  for (const id of pending) {
    const r = await readHold(c, vault, reader, id);
    const wait = r.releaseTime > now ? `${r.releaseTime - now}s left on the timelock` : 'timelock passed';
    console.log(`\n  txId ${id}  ${txStatusName(Number(r.status))}  requester ${r.params.requester}`);
    console.log(`    ${describe(r)}`);
    console.log(`    release ${new Date(Number(r.releaseTime) * 1000).toISOString()} (${wait})`);
    console.log(`    decide  npx tsx scripts/hold-review.ts --cancel ${id}   |   --approve ${id}   (dry-run; add --send)`);
  }
}

async function decide(c: PublicClient, vault: Address, decision: 'approve' | 'cancel', txId: bigint, send: boolean): Promise<void> {
  const ownerKey = readKey('OWNER') ?? fail('OWNER_PRIVATE_KEY required (the owner decides)');
  const bk = (await broadcasterKeyFor(c, vault)) ?? fail('no BROADCASTER key in .env is a broadcaster of this vault');
  const bKey = bk.key;
  const owner = getAddress(privateKeyToAccount(ownerKey).address);
  const broadcaster = bk.address;
  const vOwner = getAddress((await c.readContract({ address: vault, abi: basicAccountAbi, functionName: 'owner' })) as Address);
  if (vOwner !== owner) fail(`vault owner is ${vOwner}, not the OWNER key`);

  const r = await readHold(c, vault, broadcaster, txId);
  if (txStatusName(Number(r.status)) !== 'PENDING') fail(`txId ${txId} is ${txStatusName(Number(r.status))}, not PENDING`);
  console.log(`hold       txId ${txId}: ${describe(r)}`);
  console.log(`decision   OWNER ${decision.toUpperCase()} ${send ? '(SEND)' : '(dry-run)'}`);

  const data = await buildExistingMetaTxCall(c, vault, { signerKey: ownerKey, txId, decision, abi: guardControllerAbi });
  let gas = decision === 'approve' ? 3_000_000n : 1_000_000n;
  try {
    const est = (await c.estimateGas({ account: broadcaster, to: vault, data })) * 2n;
    if (est > gas) gas = est;
  } catch (e) {
    fail(`simulation reverts ${errorName(e)}; nothing sent`);
  }
  const statuses = await innerStatuses(c, broadcaster, vault, data, gas);
  const want = decision === 'approve' ? 'COMPLETED' : 'CANCELLED';
  console.log(`inner sim  gas ${gas}: [${statuses.join(' -> ')}]`);
  if (statuses[statuses.length - 1] !== want) fail(`simulation would end ${statuses[statuses.length - 1] ?? 'NONE'}, expected ${want}; nothing sent`);
  if (!send) return void console.log(`\nDry-run PASS. To apply: npx tsx scripts/hold-review.ts --${decision} ${txId} --send`);

  const usdcBefore = (await c.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [vault] })) as bigint;
  const wallet = createWalletClient({ account: privateKeyToAccount(bKey), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: vault, data, gas });
  const receipt = await c.waitForTransactionReceipt({ hash });
  const final = txEvents(receipt.logs).filter((e) => e.txId === txId).map((e) => e.status);
  const usdcAfter = (await c.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [vault] })) as bigint;
  console.log(`tx         ${hash}`);
  console.log(`link       https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`receipt    ${receipt.status}, gasUsed ${receipt.gasUsed}; txId ${txId} [${final.join(' -> ')}]`);
  if (decision === 'approve') console.log(`vault      USDC ${formatUnits(usdcBefore, 6)} -> ${formatUnits(usdcAfter, 6)}`);
  if (receipt.status !== 'success' || final[final.length - 1] !== want) process.exitCode = 1;
}

async function main(): Promise<void> {
  const ci = process.argv.indexOf('--cancel');
  const ai = process.argv.indexOf('--approve');
  const deciding = ci >= 0 || ai >= 0;
  loadEnv(deciding ? 'owner' : 'check');
  const c = await sepoliaClient();
  const ens = await resolveGuard(c);
  const vault = ens.vault ?? fail(`${ens.name} does not resolve to a vault`);

  if (!deciding) {
    const bi = Math.max(process.argv.indexOf('--broadcaster'), process.argv.indexOf('--reader'));
    const reader = bi >= 0 ? getAddress(process.argv[bi + 1] ?? '') : (walletAddress('BROADCASTER') ?? fail('set BROADCASTER_ADDRESS or pass --broadcaster 0x... (address only)'));
    return list(c, vault, reader);
  }
  const raw = process.argv[(ci >= 0 ? ci : ai) + 1] ?? '';
  if (!/^\d+$/.test(raw)) fail('txId must be an integer');
  await decide(c, vault, ci >= 0 ? 'cancel' : 'approve', BigInt(raw), process.argv.includes('--send'));
}

main().catch((e: unknown) => fail((e as Error).message));
