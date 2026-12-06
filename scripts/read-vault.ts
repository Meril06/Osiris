// First version: free-pi (M0 0.8, broadcaster check). Extended by claude-code for the M1 exit test, review pending.
//
// READ-ONLY. Public client only: no wallet client, nothing is signed or sent. Role-gated views are read
// with the BROADCASTER *address* as the eth_call sender. Keys are used only to derive an address when
// <PREFIX>_ADDRESS is not set, and are never printed.
//
// M1 exit test (docs/PLAN.md): prints owner, broadcaster, agent role and the allowlist, and checks
//   - owner = OWNER, BROADCASTER is a broadcaster, AGENT holds no owner/broadcaster/recovery role
//   - AGENT role holds the AGENT wallet only, with SIGN on exactInputSingle + requestAndApproveExecution only
//   - exactInputSingle has exactly one target: SwapRouter02
//   - no other whitelist entry except approve -> WETH (D3-A, owner-signed only)
//   - WETH allowance vault -> SwapRouter02 > 0 (1.4) and vault WETH > 0 (1.5)
// Exit code 1 if any check fails.
//
// Usage:
//   npx tsx scripts/read-vault.ts                 # vault-01
//   npx tsx scripts/read-vault.ts --vault 0x...   # any vault

import 'dotenv/config';
import { formatUnits, type Address, type Hex } from 'viem';
import { TxAction } from '@bloxchain/sdk';
import {
  AGENT_ROLE,
  APPROVE_SELECTOR,
  BROADCASTER_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  EXECUTE_WITH_TIMELOCK_SELECTOR,
  OWNER_ROLE,
  REQUEST_AND_APPROVE_SELECTOR,
  SWAP_ROUTER02,
  WETH,
  actionNames,
  fail,
  fnOf,
  hasAction,
  keysetArg,
  permBitmap,
  readSnapshot,
  roleOf,
  sepoliaClient,
  vaultArg,
  walletAddress,
} from './lib/vault.js';

const SIGN = TxAction.SIGN_META_REQUEST_AND_APPROVE;
const EXEC = TxAction.EXECUTE_META_REQUEST_AND_APPROVE;

async function main(): Promise<void> {
  const vault = vaultArg();
  const owner = walletAddress('OWNER') ?? fail('OWNER_ADDRESS (or OWNER_PRIVATE_KEY) not set');
  const gen = keysetArg(); // M6: --keyset 2 checks vault-02 against BROADCASTER_2 / AGENT_2
  const broadcaster = walletAddress('BROADCASTER', gen) ?? fail('BROADCASTER address (or key) not set for this keyset');
  const agent = walletAddress('AGENT', gen) ?? fail('AGENT address (or key) not set for this keyset');

  const client = await sepoliaClient();
  const s = await readSnapshot(client, vault, broadcaster, [agent]);
  const label = (a: Address) => (a === owner ? 'OWNER' : a === broadcaster ? 'BROADCASTER' : a === agent ? 'AGENT' : 'other');
  const roleName = (h: Hex) => s.roles.find((r) => r.hash.toLowerCase() === h.toLowerCase())?.name ?? h;
  const fnName = (sel: Hex) => {
    const f = fnOf(s, sel);
    return f ? (f.signature.split('(')[0] ?? f.signature) : sel;
  };

  console.log(`Vault       ${vault}  (Sepolia, block ${s.block})`);
  console.log(`owner       ${s.owner}  [${label(s.owner)}]`);
  for (const b of s.broadcasters) console.log(`broadcaster ${b}  [${label(b)}]`);
  console.log(`recovery    ${s.recovery}  [${label(s.recovery)}]`);
  console.log(`timelock    ${s.timeLockPeriodSec} s (${(Number(s.timeLockPeriodSec) / 86400).toFixed(2)} days)`);
  console.log(`pending     ${s.pending.length === 0 ? 'none' : s.pending.join(', ')}`);
  console.log('');

  console.log('Roles');
  for (const r of s.roles) {
    console.log(`  ${r.name}  (${r.wallets.length}/${r.maxWallets} wallets)`);
    for (const w of r.wallets) console.log(`    wallet  ${w}  [${label(w)}]`);
    for (const p of r.perms) console.log(`    perm    ${fnName(p.selector).padEnd(32)} ${actionNames(p.bitmap).join(', ')}`);
  }
  console.log('');

  const whitelisted = s.functions.filter((f) => f.targets.length > 0);
  console.log(`Allowlist  (${s.functions.length} registered functions, ${whitelisted.length} with targets)`);
  for (const f of whitelisted) console.log(`  ${f.selector} ${f.signature}\n    -> ${f.targets.join(', ')}`);
  console.log('');

  console.log('Funds');
  console.log(`  vault WETH  ${formatUnits(s.weth, 18)}`);
  console.log(`  vault USDC  ${formatUnits(s.usdc, 6)}`);
  console.log(`  allowance   ${formatUnits(s.allowance, 18)} WETH (vault -> SwapRouter02)`);
  console.log('');

  // ---- exit test ----
  const checks: Array<[string, boolean, string?]> = [];
  const check = (name: string, ok: boolean, detail?: string) => checks.push([name, ok, detail]);

  if (process.argv.includes('--retired')) {
    // M5 (D7-B): retired-vault invariants instead of the M1 config checks.
    const ar = roleOf(s, AGENT_ROLE);
    check('owner is OWNER', s.owner === owner, s.owner);
    check('AGENT role removed', !ar, ar ? `${ar.wallets.length} wallet(s), ${ar.perms.length} permission(s)` : undefined);
    check('AGENT wallet holds no role', (s.walletRoles[agent] ?? []).length === 0, (s.walletRoles[agent] ?? []).map(roleName).join(', '));
    check('allowlist is empty', whitelisted.length === 0, whitelisted.map((f) => `${f.signature} -> ${f.targets.join(',')}`).join('; '));
    check('exactInputSingle unregistered', !fnOf(s, EXACT_INPUT_SINGLE_SELECTOR));
    check('no pending requests', s.pending.length === 0, s.pending.join(', '));
    console.log('M5 retired-vault check');
    for (const [name, ok, detail] of checks) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
    const bad = checks.filter(([, ok]) => !ok).length;
    console.log(bad === 0 ? `\nRESULT: RETIRED (${checks.length} checks)` : `\nRESULT: NOT RETIRED (${bad} of ${checks.length} checks failed)`);
    console.log('Read-only: no transaction was sent.');
    if (bad) process.exit(1);
    return;
  }

  check('owner is OWNER', s.owner === owner, s.owner);
  check('BROADCASTER is a broadcaster', s.broadcasters.includes(broadcaster));
  check('AGENT is not owner / broadcaster / recovery', s.owner !== agent && !s.broadcasters.includes(agent) && s.recovery !== agent);
  const agentRoles = s.walletRoles[agent] ?? [];
  check(
    'AGENT wallet holds only the AGENT role',
    agentRoles.length === 1 && agentRoles[0]!.toLowerCase() === AGENT_ROLE.toLowerCase(),
    agentRoles.map(roleName).join(', ') || 'none',
  );
  const agentRole = roleOf(s, AGENT_ROLE);
  check('AGENT role exists', !!agentRole);
  check('AGENT role holds the AGENT wallet only', !!agentRole && agentRole.wallets.length === 1 && agentRole.wallets[0] === agent, agentRole?.wallets.join(', '));
  const expectedAgentPerms = new Map<string, number>([
    [EXACT_INPUT_SINGLE_SELECTOR.toLowerCase(), 1 << SIGN],
    [REQUEST_AND_APPROVE_SELECTOR.toLowerCase(), 1 << SIGN],
  ]);
  const agentPermsOk =
    !!agentRole &&
    agentRole.perms.length === expectedAgentPerms.size &&
    agentRole.perms.every((p) => expectedAgentPerms.get(p.selector) === p.bitmap);
  check(
    'AGENT perms = SIGN on exactInputSingle + requestAndApproveExecution only',
    agentPermsOk,
    agentRole?.perms.map((p) => `${fnName(p.selector)}:${actionNames(p.bitmap).join('|')}`).join('; '),
  );
  check('AGENT has no approve permission (D3-A)', permBitmap(agentRole, APPROVE_SELECTOR) === undefined);

  const bRole = roleOf(s, BROADCASTER_ROLE);
  check('BROADCASTER role can EXECUTE exactInputSingle', hasAction(permBitmap(bRole, EXACT_INPUT_SINGLE_SELECTOR) ?? 0, EXEC));

  // M4b D21-A: a held swap must be resolvable by the OWNER (and only the owner decides).
  const swapFn = fnOf(s, EXACT_INPUT_SINGLE_SELECTOR);
  check('exactInputSingle supports approve/cancel (D21-A)', swapFn?.supportedBitmap === 511, `bitmap ${swapFn?.supportedBitmap}`);
  const ownerSwap = permBitmap(roleOf(s, OWNER_ROLE), EXACT_INPUT_SINGLE_SELECTOR) ?? 0;
  check(
    'OWNER can approve/cancel a held swap (D21-A)',
    [TxAction.EXECUTE_TIME_DELAY_APPROVE, TxAction.EXECUTE_TIME_DELAY_CANCEL, TxAction.SIGN_META_APPROVE, TxAction.SIGN_META_CANCEL].every((a) => hasAction(ownerSwap, a)),
    actionNames(ownerSwap).join('|') || 'none',
  );
  const bSwap = permBitmap(bRole, EXACT_INPUT_SINGLE_SELECTOR) ?? 0;
  check(
    'BROADCASTER can file a hold (D17-A)',
    hasAction(bSwap, TxAction.EXECUTE_TIME_DELAY_REQUEST) && hasAction(permBitmap(bRole, EXECUTE_WITH_TIMELOCK_SELECTOR) ?? 0, TxAction.EXECUTE_TIME_DELAY_REQUEST),
  );

  const swapTargets = swapFn?.targets ?? [];
  check('exactInputSingle allowlist = [SwapRouter02] exactly', swapTargets.length === 1 && swapTargets[0] === SWAP_ROUTER02, swapTargets.join(', ') || 'none');

  const extra = whitelisted.filter((f) => {
    if (f.selector === EXACT_INPUT_SINGLE_SELECTOR.toLowerCase()) return false;
    if (f.selector === APPROVE_SELECTOR.toLowerCase()) return !(f.targets.length === 1 && f.targets[0] === WETH);
    return true;
  });
  check(
    'no other allowlist entries (approve -> WETH only, D3-A)',
    extra.length === 0,
    extra.map((f) => `${f.signature} -> ${f.targets.join(',')}`).join('; ') || undefined,
  );

  check('WETH allowance vault -> SwapRouter02 > 0 (1.4)', s.allowance > 0n);
  check('vault WETH > 0 (1.5)', s.weth > 0n);

  console.log('M1 exit test');
  for (const [name, ok, detail] of checks) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
  const failed = checks.filter(([, ok]) => !ok).length;
  console.log('');
  console.log(failed === 0 ? `RESULT: PASS (${checks.length} checks)` : `RESULT: FAIL (${failed} of ${checks.length} checks failed)`);
  console.log('Read-only: no transaction was sent.');
  if (failed) process.exit(1);
}

main().catch((e: unknown) => fail((e as Error).message));
