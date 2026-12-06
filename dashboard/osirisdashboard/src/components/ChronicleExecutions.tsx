import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, ExternalLink, Hourglass, Search, ShieldBan, XCircle } from 'lucide-react';
import type { ChronicleExecution, ExecutionStatus } from '../types';
import {
  filterChronicleExecutions,
  sepoliaTxUrl,
  truncateAddress,
  type ExecutionFilter,
} from '../utils/formatters';

const BADGE: Record<ExecutionStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
  EXECUTED: { cls: 'border-[#14B8A6]/45 bg-[#14B8A6]/10 text-[#2DD4BF]', Icon: CheckCircle2 },
  'BLOCKED BY GUARD': { cls: 'border-red-500/50 bg-red-500/12 text-red-300', Icon: ShieldBan },
  'REJECTED BY BROADCASTER': { cls: 'border-red-500/50 bg-red-500/12 text-red-300', Icon: Ban },
  'HELD FOR REVIEW': { cls: 'border-amber-400/55 bg-amber-400/10 text-amber-300', Icon: Hourglass },
  'CANCELLED BY OWNER': { cls: 'border-amber-400/40 bg-amber-400/5 text-amber-200', Icon: XCircle },
  FAILED: { cls: 'border-[#786E5C]/60 bg-[#786E5C]/10 text-[#B4A890]', Icon: XCircle },
};

interface ChronicleExecutionsProps {
  executions: ChronicleExecution[];
}

export function ChronicleExecutions({ executions }: ChronicleExecutionsProps) {
  const [statusFilter, setStatusFilter] = useState<ExecutionFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(
    () => filterChronicleExecutions(executions, statusFilter, searchQuery),
    [executions, statusFilter, searchQuery],
  );

  const executedCount = useMemo(
    () => executions.filter((e) => e.status === 'EXECUTED').length,
    [executions],
  );
  const blockedCount = useMemo(
    () => executions.filter((e) => e.status !== 'EXECUTED').length,
    [executions],
  );

  return (
    <section aria-labelledby="chronicle-heading" className="space-y-3.5 font-mono">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2
            id="chronicle-heading"
            className="text-sm sm:text-base font-semibold tracking-wide text-[#F5EFE0]"
          >
            Chronicle of Executions
          </h2>
          <p className="text-[11px] text-[#B4A890] mt-0.5">
            {executions.length} recorded proposals · {executedCount} executed · {blockedCount} stopped (guard, broadcaster, review hold or failed)
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div
            role="group"
            aria-label="Filter executions by status"
            className="inline-flex items-center rounded-sm border border-[#D4AF37]/30 bg-[#16130F] p-1"
          >
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-[#D4AF37] text-[#0B0A08] font-semibold'
                  : 'text-[#B4A890] hover:text-[#F5EFE0]'
              }`}
            >
              All ({executions.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('EXECUTED')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === 'EXECUTED'
                  ? 'bg-[#14B8A6] text-[#0B0A08] font-semibold'
                  : 'text-[#B4A890] hover:text-[#F5EFE0]'
              }`}
            >
              Executed ({executedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('BLOCKED')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === 'BLOCKED'
                  ? 'bg-red-500 text-white font-semibold'
                  : 'text-[#B4A890] hover:text-[#F5EFE0]'
              }`}
            >
              Stopped ({blockedCount})
            </button>
          </div>

          <div className="relative">
            <label htmlFor="chronicle-search" className="sr-only">
              Search chronicle transactions
            </label>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-[#B4A890]"
              aria-hidden="true"
            />
            <input
              id="chronicle-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter action or tx hash..."
              className="w-full sm:w-52 rounded-sm border border-[#D4AF37]/30 bg-[#16130F] pl-7 pr-3 py-1.5 text-[11px] text-[#F5EFE0] placeholder:text-[#786E5C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            />
          </div>
        </div>
      </div>

      <div className="rounded-sm border border-[#D4AF37]/30 bg-[#16130F] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6 text-center space-y-2.5">
            <p className="text-xs text-[#B4A890]">
              No execution records match the current filter criteria.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
              className="inline-flex items-center rounded-sm border border-[#D4AF37]/50 px-3 py-1 text-[11px] font-medium text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D4AF37]/25 bg-[#0B0A08]/60 text-[10px] font-medium text-[#D4AF37]">
                  <th scope="col" className="py-2.5 px-3.5 whitespace-nowrap">
                    Timestamp
                  </th>
                  <th scope="col" className="py-2.5 px-3.5">
                    Action &amp; Route
                  </th>
                  <th scope="col" className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    Amount
                  </th>
                  <th scope="col" className="py-2.5 px-3.5 whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    Sepolia Tx
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4AF37]/15 text-[11px]">
                {filtered.map((tx) => {
                  const badge = BADGE[tx.status] ?? BADGE.FAILED;
                  return (
                    <tr key={tx.id} className="hover:bg-[#1D1914] transition-colors">
                      <td className="py-3 px-3.5 text-[#B4A890] tabular-nums whitespace-nowrap align-top">
                        <div>{tx.timestamp}</div>
                        <div className="text-[10px] text-[#786E5C] mt-0.5">
                          {tx.blockNumber > 0 ? `Block #${tx.blockNumber}` : tx.txHash ? 'vault record' : 'off-chain'}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 align-top">
                        <div className="font-medium text-[#F5EFE0]">{tx.action}</div>
                        <div className="text-[10px] text-[#B4A890] mt-0.5">
                          {tx.routeSummary}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-medium text-[#F5EFE0] tabular-nums whitespace-nowrap align-top">
                        {tx.amountLabel}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap align-top">
                        <span className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                          <badge.Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{tx.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right tabular-nums whitespace-nowrap align-top">
                        {tx.txHash ? (
                          <a
                            href={sepoliaTxUrl(tx.txHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#60A5FA] hover:text-[#93C5FD] underline-offset-4 hover:underline"
                          >
                            <span>{truncateAddress(tx.txHash, 8, 6)}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-[#786E5C]">{tx.status === 'REJECTED BY BROADCASTER' ? 'never sent' : '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
