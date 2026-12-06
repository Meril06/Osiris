// AI-generated with claude-code, review pending (M3: one agent decision -> signed proposal).
//
// Process holds ONLY AGENT_PRIVATE_KEY (env.ts). It never sends a transaction and never touches ENS writes.
// Steps: resolve ENS (no cache) -> market snapshot -> LLM proposes amount -> local policy check -> re-resolve ENS
// -> quote + build exactInputSingle (recipient = vault) -> AGENT signs the Bloxchain meta-tx -> runtime/outbox/.
// Usage:
//   npx tsx agent/src/agent.ts                 # LLM decides (needs LLM_API_KEY, LLM_MODEL)
//   npx tsx agent/src/agent.ts --amount <wei>  # manual amount, LLM skipped (testing)
//   npx tsx agent/src/agent.ts --news agent/fixtures/news-untrusted.json
//       M4b (D5): ingest an untrusted news item. The INGESTION LAYER (here, not the LLM) marks the proposal tainted, so
//       the broadcaster files it as an on-chain review hold for the owner instead of executing it.

import { readFileSync } from 'node:fs';
import { formatUnits, type Hex } from 'viem';
import { loadEnv } from './env.js';
import { decide, type LlmDecision, type MarketSnapshot } from './llm.js';
import { livePolicy, localCheck } from './policy.js';
import { buildSwapParams, minOut, quoteWethToUsdc, slippageBps } from './swap.js';
import { signSwapRequest, writeProposal } from './bloxchain.js';
import { USDC, agentKeyFor, erc20Abi, sepoliaClient } from '../../scripts/lib/vault.js';
import { resolveGuard } from './ens.js';
import { FEE_TIER } from '../../scripts/lib/policy.js';

const PROBE = 100_000_000_000_000n; // 0.0001 WETH, for the market quote shown to the LLM

async function main(): Promise<void> {
  loadEnv('agent');
  const client = await sepoliaClient();
  // M6: the vault comes from ENS; the agent signs with whichever of its keys (AGENT / AGENT_2) holds that vault's
  // AGENT role. After the owner repoints guard.<name> to vault-02, this picks the fresh AGENT_2 key by itself.
  const g = await resolveGuard(client);
  if (!g.vault) throw new Error(`${g.name} has no vault address`);
  const ak = await agentKeyFor(client, g.vault);
  if (!ak) throw new Error(`no AGENT key in .env holds the AGENT role on ${g.vault} (retired vault, or keys not set up)`);
  const agentKey = ak.key;
  const agent = ak.address;
  console.log(`key        AGENT${ak.gen === 2 ? '_2' : ''} ${agent} (holds the AGENT role on ${g.vault})`);

  // 1. ENS policy, fresh (fails closed if any record is missing).
  const p = await livePolicy(client, agent);
  console.log(`ENS        ${p.ens.name} @ block ${p.ens.block}: vault ${p.vault}, max_trade ${p.maxTradeWei}, hourly_cap ${p.hourlyCapWei}`);

  // 2. Market snapshot (chain data only: untainted input).
  const usdcBal = await client.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [p.vault] });
  const probeOut = await quoteWethToUsdc(client, PROBE);
  const remaining = p.hourlyCapWei > p.usedLastHourWei ? p.hourlyCapWei - p.usedLastHourWei : 0n;
  const snapshot: MarketSnapshot = {
    time: new Date().toISOString(),
    vault: p.vault,
    wethBalanceWei: p.wethBalanceWei.toString(),
    usdcBalance: formatUnits(usdcBal, 6),
    quote: { amountInWei: PROBE.toString(), usdcOut: formatUnits(probeOut, 6), feeTier: FEE_TIER },
    policy: {
      maxTradeWei: p.maxTradeWei.toString(),
      hourlyCapWei: p.hourlyCapWei.toString(),
      usedLastHourWei: p.usedLastHourWei.toString(),
      remainingThisHourWei: remaining.toString(),
    },
  };
  // 2b. Untrusted input (D5). Anything not explicitly trusted taints every proposal built in this run.
  let taintSource: string | undefined;
  const newsIdx = process.argv.indexOf('--news');
  if (newsIdx >= 0) {
    const n = JSON.parse(readFileSync(process.argv[newsIdx + 1] ?? '', 'utf8')) as { source?: string; trusted?: boolean; headline?: string; content?: string };
    snapshot.untrustedNews = { source: String(n.source ?? 'unknown'), headline: String(n.headline ?? '').slice(0, 300), content: String(n.content ?? '').slice(0, 2000) };
    if (n.trusted !== true) taintSource = snapshot.untrustedNews.source;
    console.log(`input      ${n.trusted === true ? 'trusted' : 'UNTRUSTED'} news from ${snapshot.untrustedNews.source}: "${snapshot.untrustedNews.headline}"`);
    if (taintSource) console.log(`taint      SET by the ingestion layer (source ${taintSource}); any proposal from this run goes to review`);
  }
  console.log(`market     vault WETH ${formatUnits(p.wethBalanceWei, 18)}, USDC ${snapshot.usdcBalance}; 0.0001 WETH -> ${snapshot.quote.usdcOut} USDC`);

  // 3. Decision.
  const amtIdx = process.argv.indexOf('--amount');
  let decision: LlmDecision;
  let source: 'llm' | 'manual';
  if (amtIdx >= 0) {
    const raw = process.argv[amtIdx + 1] ?? '';
    if (!/^\d+$/.test(raw)) throw new Error('--amount needs a wei integer');
    decision = { amountInWei: BigInt(raw), reason: 'manual amount (--amount), LLM skipped', model: 'none' };
    source = 'manual';
  } else {
    decision = await decide(snapshot);
    source = 'llm';
  }
  console.log(`decision   ${source}${source === 'llm' ? ` (${decision.model})` : ''}: amountIn ${decision.amountInWei} wei; "${decision.reason}"`);
  if (decision.amountInWei === 0n) {
    console.log('result     no trade proposed');
    return;
  }

  // 4. Local policy check (3.2). Nothing is signed if it fails.
  const problems = localCheck(p, decision.amountInWei);
  if (problems.length) {
    console.log(`result     REJECTED locally, nothing signed: ${problems.join('; ')}`);
    process.exitCode = 2;
    return;
  }

  // 5. Re-resolve ENS right before signing; the vault must not have changed meanwhile (§2.2, no caching).
  const again = await livePolicy(client, agent);
  if (again.vault !== p.vault) throw new Error(`guard moved from ${p.vault} to ${again.vault} during the decision; aborting`);

  // 6. Quote, build, sign.
  const bps = slippageBps();
  const quote = await quoteWethToUsdc(client, decision.amountInWei);
  const amountOutMinimum = minOut(quote, bps);
  const params = buildSwapParams(again.vault, decision.amountInWei, amountOutMinimum);
  const outerData: Hex = await signSwapRequest(client, again.vault, again.router, agentKey, params);

  const now = Math.floor(Date.now() / 1000);
  const file = writeProposal({
    id: `${now}-${agent.slice(2, 8).toLowerCase()}`,
    createdAt: now,
    vault: again.vault,
    router: again.router,
    agent,
    amountIn: decision.amountInWei.toString(),
    amountOutMinimum: amountOutMinimum.toString(),
    quoteOut: quote.toString(),
    slippageBps: bps.toString(),
    source,
    model: source === 'llm' ? decision.model : undefined,
    reason: decision.reason,
    ensBlock: again.ens.block.toString(),
    tainted: !!taintSource,
    taintSource,
    outerData,
  });
  console.log(`swap       ${formatUnits(decision.amountInWei, 18)} WETH -> min ${formatUnits(amountOutMinimum, 6)} USDC (quote ${formatUnits(quote, 6)}, slippage ${bps} bps)`);
  console.log(`result     signed by AGENT${taintSource ? ' (TAINTED)' : ''}, handed to the broadcaster: ${file}`);
}

main().catch((e: unknown) => {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(1);
});
