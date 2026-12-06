import { AlertOctagon, AlertTriangle, ExternalLink, ShieldAlert } from 'lucide-react';
import type { IncidentSeverity, ScarabIncident } from '../types';
import { sepoliaAddressUrl, sepoliaTxUrl, truncateAddress } from '../utils/formatters';

interface ScarabIncidentReportsProps {
  incidents: ScarabIncident[];
}

function SeverityTag({ severity }: { severity: IncidentSeverity }) {
  if (severity === 'CRITICAL') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-red-500/60 bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-red-300 whitespace-nowrap shrink-0">
        <AlertOctagon className="h-3 w-3" aria-hidden="true" />
        <span>CRITICAL</span>
      </span>
    );
  }
  if (severity === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 whitespace-nowrap shrink-0">
        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
        <span>HIGH</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#E8C864] whitespace-nowrap shrink-0">
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      <span>MEDIUM</span>
    </span>
  );
}

const CARD_BORDER_BY_SEVERITY: Record<IncidentSeverity, string> = {
  CRITICAL: 'border-red-500/40',
  HIGH: 'border-amber-500/35',
  MEDIUM: 'border-[#D4AF37]/35',
};

export function ScarabIncidentReports({ incidents }: ScarabIncidentReportsProps) {
  return (
    <section aria-labelledby="scarab-incidents-heading" className="space-y-3.5 font-mono">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2
          id="scarab-incidents-heading"
          className="text-sm sm:text-base font-semibold tracking-wide text-[#F5EFE0]"
        >
          Forensic Incident Reports
        </h2>

        <span className="text-[11px] text-[#D4AF37] tabular-nums">
          {incidents.length} intercepted {incidents.length === 1 ? 'proposal' : 'proposals'}
        </span>
      </div>

      {incidents.length === 0 ? (
        <div className="rounded-sm border border-[#D4AF37]/25 bg-[#16130F] p-5 text-xs text-[#B4A890]">
          No anomalous proposals have been intercepted for this guard.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {incidents.map((incident) => (
            <article
              key={incident.id}
              className={`rounded-sm border ${CARD_BORDER_BY_SEVERITY[incident.severity]} bg-[#16130F] p-4 sm:p-5 space-y-3`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-[#F5EFE0]">
                    {incident.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#B4A890]">
                    <span className="tabular-nums">{incident.timestamp}</span>
                    <span aria-hidden="true" className="text-[#D4AF37]/40">·</span>
                    <span>
                      Rule Triggered:{' '}
                      <strong className="font-medium text-[#F5EFE0]">
                        {incident.violatedRule}
                      </strong>
                    </span>
                  </div>
                </div>

                <SeverityTag severity={incident.severity} />
              </div>

              <div className="bg-[#0B0A08]/65 px-3 py-2 text-[11px]">
                <span className="text-[#B4A890]">Intercepted Proposal: </span>
                <span className="text-[#F5EFE0]">{incident.proposedAction}</span>
              </div>

              <p className="text-xs text-[#DED5C3] leading-relaxed">
                {incident.forensicSummary}
              </p>

              {incident.incidentHash ? (
                <div className="text-[10px] text-[#B4A890] break-all">
                  <span>incident_hash (keccak256 of the report, written to the retired vault's ENS record): </span>
                  <span className="text-[#D4AF37]">{incident.incidentHash}</span>
                </div>
              ) : null}

              <div className="pt-2.5 border-t border-[#D4AF37]/15 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-[11px]">
                <div className="flex flex-wrap items-center gap-2 text-[#B4A890]">
                  <span>Proposing Agent:</span>
                  <a
                    href={sepoliaAddressUrl(incident.agentAddress)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#F5EFE0] hover:text-[#D4AF37] underline-offset-4 hover:underline"
                  >
                    {truncateAddress(incident.agentAddress, 8, 6)}
                  </a>
                </div>

                {incident.blockedTxHash ? (
                  <a
                    href={sepoliaTxUrl(incident.blockedTxHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#60A5FA] hover:text-[#93C5FD] underline-offset-4 hover:underline"
                  >
                    <span>Blocked Tx: {truncateAddress(incident.blockedTxHash, 10, 6)}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-[#786E5C]">Blocked off-chain (never sent)</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
