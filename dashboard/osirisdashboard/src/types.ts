export type GuardStatus = 'ACTIVE' | 'PAUSED' | 'ALERT';

export type ExecutionStatus =
  | 'EXECUTED'
  | 'BLOCKED BY GUARD'
  | 'HELD FOR REVIEW'
  | 'CANCELLED BY OWNER'
  | 'REJECTED BY BROADCASTER'
  | 'FAILED';

export type IncidentSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export interface VaultAsset {
  symbol: 'ETH' | 'USDC' | 'WETH';
  name: string;
  balance: string;
  unitPriceUsd: number;
  usdValue: number;
  allocationPct: number;
  tokenAddress?: string;
}

export interface GuardrailPolicy {
  id: string;
  label: string;
  value: string;
  detail: string;
  address?: string;
  enforced: boolean;
  utilization?: {
    usedLabel: string;
    capLabel: string;
    percent: number;
  };
}

export interface ChronicleExecution {
  id: string;
  timestamp: string;
  action: string;
  routeSummary: string;
  amountLabel: string;
  status: ExecutionStatus;
  txHash: string;
  blockNumber: number;
}

export interface ScarabIncident {
  id: string;
  title: string;
  severity: IncidentSeverity;
  timestamp: string;
  violatedRule: string;
  proposedAction: string;
  forensicSummary: string;
  blockedTxHash: string;
  agentAddress: string;
  incidentHash?: string;
}

export interface DashboardData {
  guardEns: string;
  activeVaultEns: string;
  activeVaultAddress: string;
  guardControllerAddress: string;
  networkName: string;
  chainId: number;
  status: GuardStatus;
  statusReason: string;
  lastSynced: string;
  totalValueUsd: number;
  assets: VaultAsset[];
  policies: GuardrailPolicy[];
  executions: ChronicleExecution[];
  incidents: ScarabIncident[];
}
