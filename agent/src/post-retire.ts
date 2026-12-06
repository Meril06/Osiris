// AI-generated with claude-code, review pending (M5 task 5.2: the agent tries to trade after retirement).
//
// AGENT key only. Signs an ordinary allowed-looking swap (0.0001 WETH -> USDC, recipient = vault) on the vault that
// guard.<name> still points to, and hands it to the broadcaster. Run with `npm run retire:attempt`: the broadcaster
// sees the signer is no longer in the AGENT role and, in demo mode (--send-guard-rejects), submits it so the vault
// rejects it ON-CHAIN (M5 exit test).
// Safety: refuses to run while the agent still holds the AGENT role (that would be a normal, valid swap).
// It does not read vault history (role-gated; the retired agent has no role).

import { getAddress, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { loadEnv } from './env.js';
import { requirePolicy, resolveGuard } from './ens.js';
import { buildSwapParams, minOut, quoteWethToUsdc } from './swap.js';
import { signSwapRequest, writeProposal } from './bloxchain.js';
import { AGENT_ROLE, readKey, sepoliaClient } from '../../scripts/lib/vault.js';

const AMOUNT = 100_000_000_000_000n; // 0.0001 WETH
const hasRoleAbi = parseAbi(['function hasRole(bytes32 role, address wallet) view returns (bool)']); // public view (BaseStateMachine)

async function main(): Promise<void> {
  loadEnv('agent');
  const key = readKey('AGENT') ?? (() => { throw new Error('AGENT_PRIVATE_KEY not set'); })();
  const agent = getAddress(privateKeyToAccount(key).address);
  const client = await sepoliaClient();

  const ens = await resolveGuard(client);
  const p = requirePolicy(ens);
  // After retire the AGENT role is deleted (REMOVE_ROLE); a lookup of a missing role may revert, which also means "no role".
  const stillAgent = await client
    .readContract({ address: p.vault, abi: hasRoleAbi, functionName: 'hasRole', args: [AGENT_ROLE, agent] })
    .catch(() => false);
  console.log(`ENS        ${ens.name} -> ${p.vault} (block ${ens.block})`);
  console.log(`role       AGENT role held by ${agent}: ${stillAgent}`);
  if (stillAgent) throw new Error('the agent still holds the AGENT role: vault not retired, refusing (this would be a real swap)');

  const quote = await quoteWethToUsdc(client, AMOUNT);
  const params = buildSwapParams(p.vault, AMOUNT, minOut(quote, 100n));
  const outerData = await signSwapRequest(client, p.vault, p.allowedRouter, key, params);
  const now = Math.floor(Date.now() / 1000);
  const file = writeProposal({
    id: `${now}-post-retire`,
    createdAt: now,
    vault: p.vault,
    router: p.allowedRouter,
    agent,
    amountIn: AMOUNT.toString(),
    amountOutMinimum: minOut(quote, 100n).toString(),
    quoteOut: quote.toString(),
    slippageBps: '100',
    source: 'manual',
    reason: 'post-retire attempt (M5 exit test)',
    ensBlock: ens.block.toString(),
    tainted: false,
    kind: 'post-retire',
    description: 'swap 0.0001 WETH -> USDC after retirement',
    outerData,
  });
  console.log(`signed     swap 0.0001 WETH by the revoked agent -> ${file}`);
}

main().catch((e: unknown) => {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(1);
});
