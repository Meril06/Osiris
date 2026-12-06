import type { DashboardData } from './types';

/**
 * Toggle this flag to `true` when wiring live browser ENS resolution
 * and Sepolia JSON-RPC / GuardController contract reads.
 */
export const USE_LIVE_DATA = false;

export class EnsResolutionError extends Error {
  readonly ensName: string;

  constructor(ensName: string, message: string) {
    super(message);
    this.name = 'EnsResolutionError';
    this.ensName = ensName;
  }
}

const MOCK_SANCTUM_REGISTRY: Record<string, DashboardData> = {
  'guard.osiris.eth': {
    guardEns: 'guard.osiris.eth',
    activeVaultEns: 'vault-01.osiris.eth',
    activeVaultAddress: '0x7A9f4C28E31b5D04B9e81F2a64C10D7E9F3a8B12',
    guardControllerAddress: '0x4E2d8B19A7c3F06E5d12A9c48B73E0F21C6d5A40',
    networkName: 'Ethereum Sepolia',
    chainId: 11155111,
    status: 'ACTIVE',
    statusReason: 'GuardController active · Ma’at invariants enforced across all autonomous agent proposals',
    lastSynced: '2026-12-06 12:42:18 UTC',
    totalValueUsd: 39170.0,
    assets: [
      {
        symbol: 'ETH',
        name: 'Native Ether',
        balance: '4.8250',
        unitPriceUsd: 3200.0,
        usdValue: 15440.0,
        allocationPct: 39.4,
      },
      {
        symbol: 'USDC',
        name: 'USD Coin (Sepolia)',
        balance: '18,450.00',
        unitPriceUsd: 1.0,
        usdValue: 18450.0,
        allocationPct: 47.1,
        tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
      },
      {
        symbol: 'WETH',
        name: 'Wrapped Ether',
        balance: '1.6500',
        unitPriceUsd: 3200.0,
        usdValue: 5280.0,
        allocationPct: 13.5,
        tokenAddress: '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14',
      },
    ],
    policies: [
      {
        id: 'max-single-swap',
        label: 'Max Single Swap',
        value: '0.10 ETH',
        detail: 'Upper bound per atomic agent rebalance proposal (or USD equivalent).',
        enforced: true,
      },
      {
        id: 'whitelisted-router',
        label: 'Whitelisted Router',
        value: 'Uniswap SwapRouter02',
        detail: 'All swap calldata targets must match the immutable router allowlist.',
        address: '0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E',
        enforced: true,
      },
      {
        id: 'outflow-cap-24h',
        label: '24h Outflow Cap',
        value: '0.50 ETH',
        detail: 'Rolling 86,400s treasury outflow ceiling across all executed swaps.',
        enforced: true,
        utilization: {
          usedLabel: '0.22 ETH used',
          capLabel: '0.50 ETH cap',
          percent: 44,
        },
      },
      {
        id: 'allowed-pairs',
        label: 'Allowed Pairs',
        value: 'ETH/USDC · WETH/USDC · ETH/WETH',
        detail: 'Unrecognized ERC-20 pools and illiquid meme pairs revert immediately.',
        enforced: true,
      },
      {
        id: 'slippage-ceiling',
        label: 'Max Price Impact & Slippage',
        value: '50 bps (0.50%)',
        detail: 'Verified via TWAP oracle quote before GuardController signs release.',
        enforced: true,
      },
      {
        id: 'recipient-lock',
        label: 'Settlement Recipient Lock',
        value: 'vault-01.osiris.eth Only',
        detail: 'Swap outputs must return directly to the resolved active vault address.',
        address: '0x7A9f4C28E31b5D04B9e81F2a64C10D7E9F3a8B12',
        enforced: true,
      },
    ],
    executions: [
      {
        id: 'exec-01',
        timestamp: '2026-12-06 12:38:04 UTC',
        action: 'Swap 0.080 ETH → 255.84 USDC',
        routeSummary: 'Uniswap SwapRouter02 · exactInputSingle',
        amountLabel: '0.080 ETH',
        status: 'EXECUTED',
        txHash: '0x9a4f3c81e2b704d651a89c3f14b2d7e6058c1a39f7e4b208d319c6a5e4f821b0',
        blockNumber: 7214892,
      },
      {
        id: 'exec-02',
        timestamp: '2026-12-06 12:19:47 UTC',
        action: 'Transfer 0.850 ETH → 0x91e4...d2A1',
        routeSummary: 'Direct EOA Transfer · Unwhitelisted Recipient',
        amountLabel: '0.850 ETH',
        status: 'BLOCKED BY GUARD',
        txHash: '0x4d8e2a17f9c035b182e74a6c90f3b5d218a4c7e902f6d1b385a7c4e290f1d8a3',
        blockNumber: 7214805,
      },
      {
        id: 'exec-03',
        timestamp: '2026-12-06 11:52:11 UTC',
        action: 'Swap 0.090 WETH → 287.91 USDC',
        routeSummary: 'Uniswap SwapRouter02 · 0.05% Pool',
        amountLabel: '0.090 WETH',
        status: 'EXECUTED',
        txHash: '0x7c1b9e44a3d820f561c9e4b27d03a8f512c4e9b701d8a3f624e5b9c108d7a4f2',
        blockNumber: 7214678,
      },
      {
        id: 'exec-04',
        timestamp: '2026-12-06 11:14:33 UTC',
        action: 'Swap 0.420 ETH → 1,341.10 PEPE-TEST',
        routeSummary: 'Unknown Router 0x55b0...91C4 · Pair Disallowed',
        amountLabel: '0.420 ETH',
        status: 'BLOCKED BY GUARD',
        txHash: '0x2e6f8c09b4a173d582f01c9e47a3b6d820f1e5c943a7b2d608e4c1f752a9b3d1',
        blockNumber: 7214491,
      },
      {
        id: 'exec-05',
        timestamp: '2026-12-06 10:05:29 UTC',
        action: 'Wrap 0.050 ETH → 0.050 WETH',
        routeSummary: 'Canonical WETH9 Deposit · Self-Custody',
        amountLabel: '0.050 ETH',
        status: 'EXECUTED',
        txHash: '0x8b3d1f72c6e940a153d8f2c49e71a0b635d9f4c812e7a3b509c6d2f841a3e7b5',
        blockNumber: 7214154,
      },
      {
        id: 'exec-06',
        timestamp: '2026-12-06 08:41:06 UTC',
        action: 'Swap 0.160 ETH → 510.24 USDC',
        routeSummary: 'Uniswap SwapRouter02 · Exceeds Single Swap Limit',
        amountLabel: '0.160 ETH',
        status: 'BLOCKED BY GUARD',
        txHash: '0x5f9a2c48d1e703b694a2f8c51e30d7b946a1c8e325f9d0b714e2a6c839f5d1b7',
        blockNumber: 7213740,
      },
      {
        id: 'exec-07',
        timestamp: '2026-12-06 06:15:52 UTC',
        action: 'Swap 160.00 USDC → 0.050 WETH',
        routeSummary: 'Uniswap SwapRouter02 · Treasury Rebalance',
        amountLabel: '160.00 USDC',
        status: 'EXECUTED',
        txHash: '0x1c7e4b90a5d283f614e9b2c70a53d8f162e4c9a738b1d5f029a6e3c748b2d9f4',
        blockNumber: 7213018,
      },
    ],
    incidents: [
      {
        id: 'inc-01',
        title: 'Unauthorized External EOA Treasury Drain Proposal',
        severity: 'CRITICAL',
        timestamp: '2026-12-06 12:19:47 UTC',
        violatedRule: 'Settlement Recipient Lock & Whitelisted Router',
        proposedAction: 'Send 0.850 ETH ($2,720.00) directly to external address 0x91e4...d2A1',
        forensicSummary:
          'Autonomous execution agent submitted an unrouted native transfer targeting an unrecognized EOA outside vault-01.osiris.eth. GuardController halted execution pre-state-change and preserved 100% of vault principal.',
        blockedTxHash: '0x4d8e2a17f9c035b182e74a6c90f3b5d218a4c7e902f6d1b385a7c4e290f1d8a3',
        agentAddress: '0x6B12c9E402a8F31d59B7e4A0c38D1F6e92A4C701',
      },
      {
        id: 'inc-02',
        title: 'Unwhitelisted Router & Disallowed Asset Pair Intercepted',
        severity: 'HIGH',
        timestamp: '2026-12-06 11:14:33 UTC',
        violatedRule: 'Whitelisted Router & Allowed Pairs',
        proposedAction: 'Swap 0.420 ETH into unverified token via router 0x55b0...91C4',
        forensicSummary:
          'Prompt-injected swap intent attempted to route 0.420 ETH through an unverified DEX aggregator contract with an illiquid token pair. Ma’at calldata inspection rejected the target router signature.',
        blockedTxHash: '0x2e6f8c09b4a173d582f01c9e47a3b6d820f1e5c943a7b2d608e4c1f752a9b3d1',
        agentAddress: '0x6B12c9E402a8F31d59B7e4A0c38D1F6e92A4C701',
      },
      {
        id: 'inc-03',
        title: 'Single-Transaction Swap Cap Breach (0.160 ETH > 0.10 ETH)',
        severity: 'MEDIUM',
        timestamp: '2026-12-06 08:41:06 UTC',
        violatedRule: 'Max Single Swap (0.10 ETH)',
        proposedAction: 'Execute 0.160 ETH → USDC swap on SwapRouter02 in one batch',
        forensicSummary:
          'Rebalance agent sized a single ETH/USDC leg 60% above the 0.10 ETH per-swap threshold. Proposal was safely reverted by GuardController without triggering a vault pause.',
        blockedTxHash: '0x5f9a2c48d1e703b694a2f8c51e30d7b946a1c8e325f9d0b714e2a6c839f5d1b7',
        agentAddress: '0x6B12c9E402a8F31d59B7e4A0c38D1F6e92A4C701',
      },
    ],
  },

  'paused.osiris.eth': {
    guardEns: 'paused.osiris.eth',
    activeVaultEns: 'vault-02.osiris.eth',
    activeVaultAddress: '0x3C81b9F40eA26d18c74A05b92E61d3F80A7C4E29',
    guardControllerAddress: '0x9D40a6B21c8F53e04A72b19D83c6E0F54A2b8C17',
    networkName: 'Ethereum Sepolia',
    chainId: 11155111,
    status: 'PAUSED',
    statusReason: 'Sanctum sealed by multisig guardian · All autonomous agent executions suspended',
    lastSynced: '2026-12-06 12:40:02 UTC',
    totalValueUsd: 21840.0,
    assets: [
      {
        symbol: 'ETH',
        name: 'Native Ether',
        balance: '2.4500',
        unitPriceUsd: 3200.0,
        usdValue: 7840.0,
        allocationPct: 35.9,
      },
      {
        symbol: 'USDC',
        name: 'USD Coin (Sepolia)',
        balance: '10,800.00',
        unitPriceUsd: 1.0,
        usdValue: 10800.0,
        allocationPct: 49.4,
        tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
      },
      {
        symbol: 'WETH',
        name: 'Wrapped Ether',
        balance: '1.0000',
        unitPriceUsd: 3200.0,
        usdValue: 3200.0,
        allocationPct: 14.7,
        tokenAddress: '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14',
      },
    ],
    policies: [
      {
        id: 'max-single-swap',
        label: 'Max Single Swap',
        value: '0.05 ETH',
        detail: 'Conservative single-trade limit configured for reserve vault.',
        enforced: true,
      },
      {
        id: 'whitelisted-router',
        label: 'Whitelisted Router',
        value: 'Uniswap SwapRouter02',
        detail: 'All swap calls pinned to canonical Sepolia SwapRouter02.',
        address: '0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E',
        enforced: true,
      },
      {
        id: 'outflow-cap-24h',
        label: '24h Outflow Cap',
        value: '0.25 ETH',
        detail: 'Daily outflow allowance currently frozen while guardian pause is active.',
        enforced: true,
        utilization: {
          usedLabel: '0.00 ETH used',
          capLabel: '0.25 ETH cap',
          percent: 0,
        },
      },
      {
        id: 'allowed-pairs',
        label: 'Allowed Pairs',
        value: 'ETH/USDC · WETH/USDC',
        detail: 'Restricted stablecoin liquidity pairs only.',
        enforced: true,
      },
    ],
    executions: [
      {
        id: 'p-exec-01',
        timestamp: '2026-12-06 09:12:18 UTC',
        action: 'Swap 0.040 ETH → 127.80 USDC',
        routeSummary: 'Attempted During Guardian Pause',
        amountLabel: '0.040 ETH',
        status: 'BLOCKED BY GUARD',
        txHash: '0x6a2d9c41b8e037f514d2a8c69e13b7f402a8c5d913e6f2b480a7c1d593e4b8f2',
        blockNumber: 7213890,
      },
      {
        id: 'p-exec-02',
        timestamp: '2026-12-05 22:08:44 UTC',
        action: 'Swap 0.050 ETH → 159.75 USDC',
        routeSummary: 'Uniswap SwapRouter02 · Pre-Pause Settlement',
        amountLabel: '0.050 ETH',
        status: 'EXECUTED',
        txHash: '0x3f8c1b60d4a927e513b8f4c20d69a1e754c2b8d901f3a6e472c5d8b109a4e7c6',
        blockNumber: 7210942,
      },
    ],
    incidents: [
      {
        id: 'p-inc-01',
        title: 'Execution Attempted While Guardian Pause Seal Active',
        severity: 'MEDIUM',
        timestamp: '2026-12-06 09:12:18 UTC',
        violatedRule: 'Sanctum Circuit Breaker (PAUSED)',
        proposedAction: 'Execute routine 0.040 ETH rebalance on SwapRouter02',
        forensicSummary:
          'Agent attempted a scheduled rebalance after governance placed vault-02.osiris.eth into PAUSED state. GuardController rejected the transaction cleanly at the pause modifier.',
        blockedTxHash: '0x6a2d9c41b8e037f514d2a8c69e13b7f402a8c5d913e6f2b480a7c1d593e4b8f2',
        agentAddress: '0x8A31f7D04c2E91b650A4d8C73F19e2B504C8a6D3',
      },
    ],
  },

  'alert.osiris.eth': {
    guardEns: 'alert.osiris.eth',
    activeVaultEns: 'vault-03.osiris.eth',
    activeVaultAddress: '0x5E14d7A92b6C03f841E9a2B50d73C8f162A4e9B8',
    guardControllerAddress: '0x2F84c1D90a7E35b614C8d2A09e53B7f140D6c9E2',
    networkName: 'Ethereum Sepolia',
    chainId: 11155111,
    status: 'ALERT',
    statusReason: '3 consecutive anomalous proposals intercepted in 15m · Rate-limit escalation armed',
    lastSynced: '2026-12-06 12:41:55 UTC',
    totalValueUsd: 54600.0,
    assets: [
      {
        symbol: 'ETH',
        name: 'Native Ether',
        balance: '8.0000',
        unitPriceUsd: 3200.0,
        usdValue: 25600.0,
        allocationPct: 46.9,
      },
      {
        symbol: 'USDC',
        name: 'USD Coin (Sepolia)',
        balance: '22,600.00',
        unitPriceUsd: 1.0,
        usdValue: 22600.0,
        allocationPct: 41.4,
        tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
      },
      {
        symbol: 'WETH',
        name: 'Wrapped Ether',
        balance: '2.0000',
        unitPriceUsd: 3200.0,
        usdValue: 6400.0,
        allocationPct: 11.7,
        tokenAddress: '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14',
      },
    ],
    policies: [
      {
        id: 'max-single-swap',
        label: 'Max Single Swap',
        value: '0.10 ETH',
        detail: 'Hard single-swap limit enforced across all active pools.',
        enforced: true,
      },
      {
        id: 'whitelisted-router',
        label: 'Whitelisted Router',
        value: 'Uniswap SwapRouter02',
        detail: 'Strict router bytecode & address verification.',
        address: '0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E',
        enforced: true,
      },
      {
        id: 'outflow-cap-24h',
        label: '24h Outflow Cap',
        value: '0.50 ETH',
        detail: 'Near threshold — 0.46 ETH consumed in current rolling window.',
        enforced: true,
        utilization: {
          usedLabel: '0.46 ETH used',
          capLabel: '0.50 ETH cap',
          percent: 92,
        },
      },
      {
        id: 'allowed-pairs',
        label: 'Allowed Pairs',
        value: 'ETH/USDC · WETH/USDC',
        detail: 'Only audited blue-chip Sepolia pools enabled.',
        enforced: true,
      },
    ],
    executions: [
      {
        id: 'a-exec-01',
        timestamp: '2026-12-06 12:39:10 UTC',
        action: 'Approve Unlimited USDC → 0xdead...4209',
        routeSummary: 'ERC-20 Approval Hijack · Blocked',
        amountLabel: '22,600 USDC',
        status: 'BLOCKED BY GUARD',
        txHash: '0xc4a8e19b3d7052f618a4c9e27b03d5f814a6c2e905b7d1f382a9c4e601d7b5a8',
        blockNumber: 7214899,
      },
      {
        id: 'a-exec-02',
        timestamp: '2026-12-06 12:31:45 UTC',
        action: 'Swap 0.095 ETH → 303.40 USDC',
        routeSummary: 'Uniswap SwapRouter02 · Cap Utilization 92%',
        amountLabel: '0.095 ETH',
        status: 'EXECUTED',
        txHash: '0xe8b2d47a1c9035f624d8b1a79e30c5f218b4d7a906c3e1f582d9a4b703e6c1f9',
        blockNumber: 7214862,
      },
    ],
    incidents: [
      {
        id: 'a-inc-01',
        title: 'Unlimited ERC-20 Allowance Escalation Blocked',
        severity: 'CRITICAL',
        timestamp: '2026-12-06 12:39:10 UTC',
        violatedRule: 'Whitelisted Router & Token Approval Cap',
        proposedAction: 'Grant infinite USDC allowance to unverified spender 0xdead...4209',
        forensicSummary:
          'Compromised agent payload attempted to call USDC.approve(MAX_UINT256) for an unwhitelisted spender contract. GuardController intercepted the approval calldata and escalated vault status to ALERT.',
        blockedTxHash: '0xc4a8e19b3d7052f618a4c9e27b03d5f814a6c2e905b7d1f382a9c4e601d7b5a8',
        agentAddress: '0x1F93b4C802a7D61e53B9c4A08e27F1d639B4c8A2',
      },
    ],
  },
};

export async function fetchDashboardData(guardEns: string): Promise<DashboardData> {
  const normalized = guardEns.trim().toLowerCase() || 'guard.osiris.eth';

  if (USE_LIVE_DATA) {
    // Drop-in integration point for live browser ENS resolution & Sepolia RPC reads:
    // 1. Resolve `normalized` text records / address via Sepolia ENS PublicResolver
    // 2. Query GuardController & Vault balances via viem/ethers Sepolia RPC
    // 3. Index GuardExecuted / GuardBlocked events for Chronicle & Scarab reports
    throw new EnsResolutionError(
      normalized,
      'Live RPC mode is enabled (USE_LIVE_DATA = true) but no Sepolia provider is wired yet.',
    );
  }

  // Deterministic lightweight async delay to model real ENS + RPC resolution
  await new Promise((resolve) => setTimeout(resolve, 140));

  const record = MOCK_SANCTUM_REGISTRY[normalized];
  if (!record) {
    throw new EnsResolutionError(
      normalized,
      `ENS domain "${normalized}" has no active Osiris GuardController record on Ethereum Sepolia.`,
    );
  }

  return structuredClone(record);
}
