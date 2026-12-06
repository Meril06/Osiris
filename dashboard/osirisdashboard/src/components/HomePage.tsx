import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DEFAULT_GUARD_ENS } from '../utils/formatters';
import { MagneticParticles } from './MagneticParticles';
import { TempleCornerFiligree } from './TempleOrnament';

const TAGLINE_TEXT = 'Autonomous Treasury Guard';
const MOVING_STATEMENT =
  'Deterministic on-chain spending invariants, ENS-resolved vault governance, and pre-execution calldata inspection protecting autonomous treasuries on Ethereum Sepolia.';

interface HomePageProps {
  onOpenDashboard: (guardEns?: string) => void;
}

function useContinuousTyping(fullText: string) {
  const [count, setCount] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return fullText.length;
    }
    return 0;
  });
  const [phase, setPhase] = useState<'typing' | 'holding' | 'erasing' | 'pausing'>('typing');

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let delay = 52;
    if (phase === 'holding') delay = 1350;
    else if (phase === 'erasing') delay = 28;
    else if (phase === 'pausing') delay = 320;

    const timer = window.setTimeout(() => {
      if (phase === 'typing') {
        if (count < fullText.length) {
          setCount((c) => c + 1);
        } else {
          setPhase('holding');
        }
      } else if (phase === 'holding') {
        setPhase('erasing');
      } else if (phase === 'erasing') {
        if (count > 0) {
          setCount((c) => c - 1);
        } else {
          setPhase('pausing');
        }
      } else if (phase === 'pausing') {
        setPhase('typing');
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [count, phase, fullText]);

  return fullText.slice(0, count);
}

export function HomePage({ onOpenDashboard }: HomePageProps) {
  const typedTagline = useContinuousTyping(TAGLINE_TEXT);

  return (
    <div className="relative min-h-screen bg-[#0B0A08] text-[#F5EFE0] flex flex-col overflow-x-hidden font-mono">
      {/* Full-page orbital flow & swirl particle field */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <MagneticParticles particleCount={135} />
      </div>

      <main id="top" className="relative z-10 flex-1">
        {/* Hero Section */}
        <section
          aria-labelledby="home-hero-title"
          className="relative mx-auto w-full max-w-[1280px] min-h-screen px-4 sm:px-6 lg:px-8 py-20 flex flex-col items-center justify-center text-center"
        >
          <h1
            id="home-hero-title"
            style={{ fontFamily: 'var(--font-egyptian)' }}
            className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-[0.18em] text-[#F5EFE0] text-balance"
          >
            OSIRIS
          </h1>

          <p
            aria-label={TAGLINE_TEXT}
            className="mt-3 min-h-[1.75rem] font-mono text-sm sm:text-base font-medium tracking-wider text-[#D4AF37]"
          >
            <span>{typedTagline}</span>
            <span
              aria-hidden="true"
              className="inline-block ml-1 text-[#D4AF37] animate-osiris-caret"
            >
              |
            </span>
          </p>

          {/* Moving text marquee ribbon */}
          <div
            aria-label={MOVING_STATEMENT}
            className="mt-6 w-full max-w-4xl overflow-hidden border-y border-[#D4AF37]/25 bg-[#16130F]/65 py-2.5"
          >
            <div className="animate-osiris-marquee">
              <span className="px-8 text-xs text-[#DED5C3] whitespace-nowrap">
                {MOVING_STATEMENT}
              </span>
              <span
                aria-hidden="true"
                className="px-8 text-xs text-[#DED5C3] whitespace-nowrap"
              >
                {MOVING_STATEMENT}
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center gap-3.5">
            <button
              type="button"
              onClick={() => onOpenDashboard(DEFAULT_GUARD_ENS)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37] px-7 py-3 text-xs font-semibold text-[#0B0A08] hover:bg-[#E2C25B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5EFE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-[10px] font-light tracking-[0.22em] lowercase text-[#B4A890]/85 hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] transition-colors cursor-pointer"
            >
              about
            </a>
          </div>
        </section>

        {/* Wider Compact About Section — Lower below hero, Glowing Card on Hover */}
        <section
          id="about"
          aria-labelledby="about-heading"
          className="mx-auto w-full max-w-4xl px-4 sm:px-6 pb-20 pt-8"
        >
          <article className="group relative rounded-xl border border-[#D4AF37]/35 bg-[#16130F]/90 p-5 sm:p-6 transition-all duration-300 hover:border-[#D4AF37] hover:shadow-[0_0_38px_rgba(212,175,55,0.24)]">
            <TempleCornerFiligree />

            {/* Subtle hover glow aura */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_50%_0%,rgba(212,175,55,0.13),transparent_65%)]"
            />

            <div className="relative z-10 space-y-3.5">
              <div className="pb-2.5 border-b border-[#D4AF37]/20">
                <h2
                  id="about-heading"
                  className="text-sm sm:text-base font-semibold tracking-wide text-[#D4AF37]"
                >
                  About
                </h2>
                <p className="mt-1 text-xs font-semibold text-[#F5EFE0]">
                  Osiris keeps an AI trading bot&apos;s money safe.
                </p>
              </div>

              <div className="space-y-2 text-[11px] sm:text-xs text-[#DED5C3] leading-relaxed">
                <p>
                  Normally, a trading bot holds its own wallet key. If someone tricks the bot, or
                  hacks the server it runs on, they can take all the money.
                </p>
                <p>
                  Osiris fixes this. The money sits in a locked vault on the blockchain. The bot can
                  ask to trade, but it doesn&apos;t hold the key. The vault only allows one kind of
                  trade: swapping WETH for USDC on Uniswap. Anything else is refused by the
                  blockchain itself.
                </p>
              </div>

              <div className="pt-1 space-y-1.5">
                <h3 className="text-xs font-semibold tracking-wide text-[#F5EFE0]">
                  The flow
                </h3>
                <ol className="space-y-1.5 text-[11px] sm:text-xs text-[#DED5C3] leading-relaxed list-decimal list-inside marker:text-[#D4AF37]">
                  <li>
                    The money is kept in a Bloxchain vault. Only the owner (a human) controls it.
                  </li>
                  <li>
                    Before each trade, the bot looks up{' '}
                    <span className="text-[#D4AF37]">guard.osiris.eth</span> to find the current
                    vault and its rules.
                  </li>
                  <li>
                    The bot can only ask for a swap on Uniswap. Any other request is blocked.
                  </li>
                  <li>
                    If the bot reads something suspicious, the trade is held for a human to review.
                  </li>
                  <li>
                    A forensic report is written for the human reviewer. Gemini writes the summary,
                    but it has no permission to approve, block, or move anything. The addresses and
                    the evidence are pulled out by plain code, so the AI can&apos;t invent a
                    wallet address.
                  </li>
                  <li>
                    If the bot is ever compromised, the owner shuts it out, moves the money to a
                    fresh vault, and points the same name at the new vault.
                  </li>
                  <li>
                    ENS holds the rules, but it can&apos;t enforce them. The blockchain enforces
                    them.
                  </li>
                  <li>
                    An attacker who gets into the bot can&apos;t reach the money, and even if they
                    do, the damage stops at the vault. Because the name stays the same, the bot and
                    anyone checking the system keep working without changing anything, while the
                    old, compromised vault becomes useless.
                  </li>
                </ol>
              </div>

              <div className="pt-2.5 border-t border-[#D4AF37]/20">
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#DED5C3]">
                  <li className="leading-relaxed">
                    <strong className="font-semibold text-[#D4AF37]">Bloxchain:</strong> the vault
                    that holds the money and blocks unauthorized actions.
                  </li>
                  <li className="leading-relaxed">
                    <strong className="font-semibold text-[#D4AF37]">ENS:</strong> the public name
                    and rules the bot checks before trading.
                  </li>
                  <li className="leading-relaxed">
                    <strong className="font-semibold text-[#D4AF37]">Uniswap:</strong> the only
                    exchange the bot is allowed to use.
                  </li>
                  <li className="leading-relaxed">
                    <strong className="font-semibold text-[#D4AF37]">Gemini:</strong> writes the
                    forensic summary for the reviewer. It can read and explain, but never decide.
                  </li>
                </ul>
              </div>
            </div>
          </article>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#D4AF37]/15 bg-[#0B0A08]/85">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between text-[11px] text-[#B4A890]">
          <span>OSIRIS — Autonomous Treasury Guard</span>
        </div>
      </footer>
    </div>
  );
}
