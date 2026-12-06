// AI-generated with free-pi, review pending (M0 task 0.8, unblocks the guard-batch revert).
//
// READ-ONLY vault inspection. This script:
//   - uses a viem PUBLIC client only (createPublicClient). No wallet client, no
//     signing, no sending. It is structurally incapable of moving funds.
//   - never reads, prints or logs a private key. Each *_PRIVATE_KEY is used only
//     in-memory to derive a public address, and only when the matching
//     *_ADDRESS is not set.
//   - reads only functions that exist in @bloxchain/contracts/abi/BasicAccount.abi.json.
//
// Usage:
//   npx tsx scripts/read-vault.ts 0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C
//
// Read functions used (verified present in BasicAccount.abi.json):
//   owner()                view returns (address)     -> current owner
//   getBroadcasters()      view returns (address[])   -> broadcaster wallets
//   getRecovery()          view returns (address)     -> recovery wallet
//   getTimeLockPeriodSec() view returns (uint256)      -> timelock period, seconds
// All four are public convenience views (they call EngineBlox.getAuthorizedWallet*
// directly and are NOT role-gated), so a plain public client can read them.

import 'dotenv/config';
import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  type Abi,
  type Address,
} from 'viem';
import { privateKeyToAddress } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import basicAccountAbiJson from '@bloxchain/contracts/abi/BasicAccount.abi.json' with { type: 'json' };

const basicAccountAbi = basicAccountAbiJson as unknown as Abi;
const SEPOLIA_CHAIN_ID = 11155111;

function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

/**
 * Resolve a wallet address from <PREFIX>_ADDRESS, or derive it from
 * <PREFIX>_PRIVATE_KEY when the address is absent. The private key is used
 * in-memory only; it is never printed or logged.
 */
function resolveAddress(prefix: 'OWNER' | 'BROADCASTER' | 'AGENT'): Address | undefined {
  const addrRaw = process.env[`${prefix}_ADDRESS`]?.trim();
  if (addrRaw) {
    if (!isAddress(addrRaw)) fail(`${prefix}_ADDRESS is not a valid address`);
    return getAddress(addrRaw);
  }
  const keyRaw = process.env[`${prefix}_PRIVATE_KEY`]?.trim();
  if (keyRaw) {
    const key = keyRaw.startsWith('0x') ? keyRaw : `0x${keyRaw}`;
    if (!/^0x[0-9a-fA-F]{64}$/.test(key)) fail(`${prefix}_PRIVATE_KEY is not a 32-byte hex key`);
    try {
      return getAddress(privateKeyToAddress(key as `0x${string}`));
    } catch {
      fail(`${prefix}_PRIVATE_KEY could not be converted to an address`);
    }
  }
  return undefined;
}

function verdictFor(role: 'OWNER' | 'BROADCASTER' | 'AGENT', isOwner: boolean, isBroadcaster: boolean): string {
  // MATCH = the address actually has the on-chain role its name implies.
  switch (role) {
    case 'OWNER':
      return isOwner ? 'MATCH' : 'MISMATCH';
    case 'BROADCASTER':
      return isBroadcaster ? 'MATCH' : 'MISMATCH';
    case 'AGENT':
      // The agent must be neither owner nor broadcaster.
      return !isOwner && !isBroadcaster ? 'MATCH' : 'MISMATCH';
  }
}

async function main(): Promise<void> {
  const vaultArg = process.argv[2];
  if (!vaultArg) fail('usage: npx tsx scripts/read-vault.ts <vault address>');
  if (!isAddress(vaultArg)) fail(`not a valid address: ${vaultArg}`);
  const vault = getAddress(vaultArg);

  const rpcUrl = process.env.SEPOLIA_RPC_URL ?? process.env.RPC_URL;
  if (!rpcUrl) fail('SEPOLIA_RPC_URL (or RPC_URL) is not set in .env');

  const client = createPublicClient({ chain: sepolia, transport: http(rpcUrl) });

  const chainId = await client.getChainId();
  if (chainId !== SEPOLIA_CHAIN_ID) fail(`RPC chain id is ${chainId}, expected ${SEPOLIA_CHAIN_ID} (Sepolia)`);

  const code = await client.getCode({ address: vault });
  if (!code || code === '0x') fail(`no contract code at ${vault} on Sepolia`);

  console.log(`Vault:        ${vault}`);
  console.log(`Network:      Sepolia (${chainId}), block ${await client.getBlockNumber()}`);
  console.log('');

  // ---- Read the vault state (public client, view calls only) ----
  const [vaultOwner, broadcasters, recovery, timeLockPeriodSec] = await Promise.all([
    client.readContract({ address: vault, abi: basicAccountAbi, functionName: 'owner' }) as Promise<Address>,
    client.readContract({ address: vault, abi: basicAccountAbi, functionName: 'getBroadcasters' }) as Promise<Address[]>,
    client.readContract({ address: vault, abi: basicAccountAbi, functionName: 'getRecovery' }) as Promise<Address>,
    client.readContract({ address: vault, abi: basicAccountAbi, functionName: 'getTimeLockPeriodSec' }) as Promise<bigint>,
  ]);

  const ownerNorm = getAddress(vaultOwner);
  const recoveryNorm = getAddress(recovery);
  const broadcasterNorm = broadcasters.map((b) => getAddress(b));

  console.log('Vault state:');
  console.log(`  owner():                ${ownerNorm}`);
  console.log(`  getBroadcasters():      ${broadcasterNorm.length === 0 ? '(none)' : ''}`);
  for (const b of broadcasterNorm) console.log(`                          ${b}`);
  console.log(`  getRecovery():          ${recoveryNorm}`);
  console.log(`  getTimeLockPeriodSec(): ${timeLockPeriodSec} seconds` +
    (timeLockPeriodSec > 0n ? ` (~${(Number(timeLockPeriodSec) / 86400).toFixed(2)} days)` : ''));
  console.log('');

  // ---- Compare my wallets against the vault roles ----
  const myWallets: Array<{ role: 'OWNER' | 'BROADCASTER' | 'AGENT'; address?: Address }> = [
    { role: 'OWNER', address: resolveAddress('OWNER') },
    { role: 'BROADCASTER', address: resolveAddress('BROADCASTER') },
    { role: 'AGENT', address: resolveAddress('AGENT') },
  ];

  console.log('My wallets vs vault roles:');
  for (const { role, address } of myWallets) {
    if (!address) {
      console.log(`  ${role.padEnd(11)} (not set in .env)`);
      continue;
    }
    const isOwner = address === ownerNorm;
    const isBroadcaster = broadcasterNorm.includes(address);
    const verdict = verdictFor(role, isOwner, isBroadcaster);
    console.log(
      `  ${role.padEnd(11)} ${address}  is owner? ${isOwner ? 'yes' : 'no '}  in broadcaster list? ${isBroadcaster ? 'yes' : 'no '}  -> ${verdict}`,
    );
  }

  console.log('');
  const bCast = myWallets.find((w) => w.role === 'BROADCASTER')?.address;
  if (bCast) {
    console.log(
      bCast && broadcasterNorm.includes(bCast)
        ? 'RESULT: BROADCASTER wallet is authorized on this vault. The guard-batch revert is NOT a broadcaster mismatch.'
        : 'RESULT: BROADCASTER MISMATCH. This wallet is not a vault broadcaster, so batches from it revert at _validateBroadcaster.',
    );
  }
  console.log('No transaction was sent. Read-only.');
}

main().catch((e: unknown) => fail((e as Error).message));
