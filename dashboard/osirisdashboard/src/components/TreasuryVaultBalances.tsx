import { ExternalLink } from 'lucide-react';
import type { VaultAsset } from '../types';
import { formatUsd, sepoliaAddressUrl, truncateAddress } from '../utils/formatters';
import { TempleCornerFiligree } from './TempleOrnament';

interface TreasuryVaultBalancesProps {
  assets: VaultAsset[];
  totalValueUsd: number;
  lastSynced: string;
}

const ALLOCATION_BAR_COLOR: Record<VaultAsset['symbol'], string> = {
  ETH: 'bg-[#D4AF37]',
  USDC: 'bg-[#1D4ED8]',
  WETH: 'bg-[#14B8A6]',
};

export function TreasuryVaultBalances({
  assets,
  totalValueUsd,
  lastSynced,
}: TreasuryVaultBalancesProps) {
  return (
    <section aria-labelledby="treasury-balances-heading" className="space-y-3.5 font-mono">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="treasury-balances-heading"
            className="text-sm sm:text-base font-semibold tracking-wide text-[#F5EFE0]"
          >
            Treasury Vault Balances
          </h2>
          <p className="text-[11px] text-[#B4A890] mt-0.5 tabular-nums">
            Last synced {lastSynced}
          </p>
        </div>

        <div className="flex items-baseline gap-2.5">
          <span className="text-[11px] text-[#B4A890]">Total Vault Valuation</span>
          <span
            data-testid="total-treasury-usd"
            className="text-lg sm:text-xl font-semibold text-[#D4AF37] tabular-nums"
          >
            {formatUsd(totalValueUsd)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {assets.map((asset) => (
          <article
            key={asset.symbol}
            className="relative rounded-sm border border-[#D4AF37]/35 bg-[#16130F] p-4 flex flex-col justify-between gap-3"
          >
            <TempleCornerFiligree />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold tracking-wide text-[#F5EFE0]">
                  {asset.symbol}
                </h3>
                <p className="text-[11px] text-[#B4A890] mt-0.5">{asset.name}</p>
              </div>
              <span className="text-[11px] text-[#D4AF37] tabular-nums">
                {asset.allocationPct.toFixed(1)}%
              </span>
            </div>

            <div>
              <div className="text-base sm:text-lg font-semibold text-[#F5EFE0] tabular-nums">
                {asset.balance}{' '}
                <span className="text-xs font-medium text-[#B4A890]">{asset.symbol}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
                <span className="text-[#D4AF37]">{formatUsd(asset.usdValue)}</span>
                <span className="text-[#B4A890]">{formatUsd(asset.unitPriceUsd)} / unit</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#D4AF37]/15">
              <div className="h-1 w-full bg-[#0B0A08] overflow-hidden">
                <div
                  className={`h-full ${ALLOCATION_BAR_COLOR[asset.symbol]}`}
                  style={{ width: `${Math.min(100, Math.max(4, asset.allocationPct))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#B4A890]">
                {asset.tokenAddress ? (
                  <>
                    <span>{truncateAddress(asset.tokenAddress)}</span>
                    <a
                      href={sepoliaAddressUrl(asset.tokenAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#60A5FA] hover:text-[#93C5FD] underline-offset-4 hover:underline"
                    >
                      <span>Token Contract</span>
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>
                  </>
                ) : (
                  <span>Native Sepolia Gas &amp; Reserve</span>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
