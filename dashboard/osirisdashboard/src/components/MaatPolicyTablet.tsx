import { CheckCircle2, ExternalLink } from 'lucide-react';
import type { GuardrailPolicy } from '../types';
import { sepoliaAddressUrl, truncateAddress } from '../utils/formatters';
import { TempleCornerFiligree } from './TempleOrnament';

interface MaatPolicyTabletProps {
  policies: GuardrailPolicy[];
  guardControllerAddress: string;
}

export function MaatPolicyTablet({
  policies,
  guardControllerAddress,
}: MaatPolicyTabletProps) {
  return (
    <section
      aria-labelledby="maat-policy-heading"
      className="relative rounded-sm border border-[#D4AF37]/35 bg-[#16130F] p-5 font-mono"
    >
      <TempleCornerFiligree />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3.5 border-b border-[#D4AF37]/20">
        <h2
          id="maat-policy-heading"
          className="text-sm sm:text-base font-semibold tracking-wide text-[#F5EFE0]"
        >
          Ma’at Guardrail Policy Tablet
        </h2>

        <div className="flex items-center gap-2 text-[11px] text-[#B4A890]">
          <span>GuardController:</span>
          <a
            href={sepoliaAddressUrl(guardControllerAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#60A5FA] hover:text-[#93C5FD] underline-offset-4 hover:underline"
          >
            <span>{truncateAddress(guardControllerAddress, 6, 4)}</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[#D4AF37]/20 border border-[#D4AF37]/20">
        {policies.map((policy) => (
          <div
            key={policy.id}
            className="bg-[#110F0B] p-4 flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[11px] font-medium text-[#B4A890]">{policy.label}</h3>
              {policy.enforced && (
                <span className="inline-flex items-center gap-1 rounded-sm border border-[#14B8A6]/45 bg-[#14B8A6]/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#2DD4BF] whitespace-nowrap shrink-0">
                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>ENFORCED</span>
                </span>
              )}
            </div>

            <div>
              <div className="text-xs sm:text-sm font-semibold text-[#F5EFE0] tabular-nums">
                {policy.value}
              </div>
              <p className="text-[11px] text-[#B4A890] mt-1 leading-relaxed">{policy.detail}</p>
            </div>

            {policy.utilization && (
              <div className="pt-2 border-t border-[#D4AF37]/15 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[#B4A890] tabular-nums">
                  <span>{policy.utilization.usedLabel}</span>
                  <span>{policy.utilization.percent}%</span>
                </div>
                <div className="h-1 w-full bg-[#0B0A08] overflow-hidden">
                  <div
                    className={`h-full ${
                      policy.utilization.percent >= 85
                        ? 'bg-red-500'
                        : policy.utilization.percent >= 60
                          ? 'bg-amber-500'
                          : 'bg-[#14B8A6]'
                    }`}
                    style={{ width: `${Math.min(100, policy.utilization.percent)}%` }}
                  />
                </div>
              </div>
            )}

            {policy.address && (
              <div className="pt-2 border-t border-[#D4AF37]/15 flex items-center justify-between text-[10px]">
                <span className="text-[#B4A890]">{truncateAddress(policy.address)}</span>
                <a
                  href={sepoliaAddressUrl(policy.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#60A5FA] hover:text-[#93C5FD] underline-offset-4 hover:underline"
                >
                  <span>Verify</span>
                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
