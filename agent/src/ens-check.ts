// AI-generated with claude-code, review pending (M2 exit test: `npm run ens:check`).
//
// READ-ONLY. Resolves guard.<name> and vault-01.<parent> live from Sepolia ENS and prints the active vault and
// policy. Then compares them with what is enforced elsewhere:
//   - the vault has contract code; the vault-01 name points to the same address while vault-01 is active
//   - allowed_router = SwapRouter02 (the only address the on-chain guard allows)
//   - max_trade / hourly_cap = the broadcaster's POLICY_* values (D1-B: owner keeps them equal; mismatch is flagged)
// Exit code 0 when the vault address and max_trade resolve (the M2 exit test); 1 otherwise.

import { formatEther } from 'viem';
import { SWAP_ROUTER02, sepoliaClient } from '../../scripts/lib/vault.js';
import { policyFromEnv } from '../../scripts/lib/policy.js';
import { guardName, resolveGuard, resolveVaultRecord } from './ens.js';
import { loadEnv } from './env.js';

const show = (v: string | null) => (v === null ? '(not set)' : v);
const eth = (v: bigint | null) => (v === null ? '' : `  (${formatEther(v)} WETH)`);

async function main(): Promise<void> {
  loadEnv('check'); // no keys
  const client = await sepoliaClient();
  const name = guardName();
  const g = await resolveGuard(client, name);

  console.log(`${g.name}  (Sepolia, block ${g.block}, read live, no cache)`);
  console.log(`  ETH address     ${show(g.vault)}`);
  console.log(`  max_trade       ${show(g.text.max_trade)}${eth(g.maxTradeWei)}`);
  console.log(`  hourly_cap      ${show(g.text.hourly_cap)}${eth(g.hourlyCapWei)}`);
  console.log(`  allowed_router  ${show(g.text.allowed_router)}`);
  console.log(`  agent-context   ${show(g.text['agent-context'])}`);
  console.log(`  agent-endpoint[web] ${show(g.text['agent-endpoint[web]'])}`);

  const parent = process.env.ENS_PARENT_NAME?.trim();
  if (parent) {
    const v = await resolveVaultRecord(client, `vault-01.${parent}`);
    console.log(`${v.name}`);
    console.log(`  ETH address     ${show(v.address)}`);
    for (const [k, val] of Object.entries(v.text)) console.log(`  ${k.padEnd(15)} ${show(val)}`);
    if (g.vault && v.address && g.vault !== v.address) console.log(`  note: guard points to ${g.vault}, not vault-01 (expected after respawn)`);
  }
  console.log('');

  const warn: string[] = [...g.problems];
  if (g.vault) {
    const code = await client.getCode({ address: g.vault });
    if (!code || code === '0x') warn.push(`guard ETH address ${g.vault} has no contract code`);
  }
  if (g.allowedRouter && g.allowedRouter !== SWAP_ROUTER02) warn.push(`allowed_router ${g.allowedRouter} is not SwapRouter02 ${SWAP_ROUTER02}`);
  const bp = policyFromEnv(SWAP_ROUTER02);
  if (g.maxTradeWei !== null && g.maxTradeWei !== bp.maxTradeWei) warn.push(`max_trade ${g.maxTradeWei} != broadcaster POLICY_MAX_TRADE_WEI ${bp.maxTradeWei} (${bp.source})`);
  if (g.hourlyCapWei !== null && g.hourlyCapWei !== bp.hourlyCapWei) warn.push(`hourly_cap ${g.hourlyCapWei} != broadcaster POLICY_HOURLY_CAP_WEI ${bp.hourlyCapWei} (${bp.source})`);

  for (const w of warn) console.log(`WARN  ${w}`);
  const pass = g.vault !== null && g.maxTradeWei !== null;
  console.log(pass ? 'RESULT: PASS (vault address and max_trade read live from ENS)' : 'RESULT: FAIL (vault address or max_trade not resolvable yet)');
  if (!pass) process.exit(1);
}

main().catch((e: unknown) => {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(1);
});
