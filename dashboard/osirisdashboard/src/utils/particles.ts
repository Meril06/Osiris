export interface FlowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  speed: number;
  hue: 'gold' | 'amber' | 'turquoise';
}

export interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

export interface FlowFieldConfig {
  swirlRadius: number;
  swirlTangentialForce: number;
  swirlRadialPull: number;
  damping: number;
  baseDriftSpeed: number;
}

export const DEFAULT_FLOW_CONFIG: FlowFieldConfig = {
  swirlRadius: 210,
  swirlTangentialForce: 0.42,
  swirlRadialPull: 0.08,
  damping: 0.94,
  baseDriftSpeed: 0.48,
};

export function createFlowParticles(
  count: number,
  width: number,
  height: number,
  seed = 2026,
): FlowParticle[] {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  let state = seed >>> 0;

  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const particles: FlowParticle[] = [];
  for (let i = 0; i < count; i++) {
    const roll = nextRand();
    const hue: FlowParticle['hue'] =
      roll > 0.84 ? 'turquoise' : roll > 0.45 ? 'gold' : 'amber';
    particles.push({
      x: nextRand() * safeW,
      y: nextRand() * safeH,
      vx: (nextRand() - 0.5) * 0.4,
      vy: (nextRand() - 0.5) * 0.4,
      size: 1.0 + nextRand() * 2.4,
      alpha: 0.25 + nextRand() * 0.65,
      phase: nextRand() * Math.PI * 2,
      speed: 0.5 + nextRand() * 0.9,
      hue,
    });
  }
  return particles;
}

export function stepFlowParticles(
  particles: FlowParticle[],
  width: number,
  height: number,
  pointer: PointerState,
  timeSec: number,
  config: FlowFieldConfig = DEFAULT_FLOW_CONFIG,
): void {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const swirlRadiusSq = config.swirlRadius * config.swirlRadius;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // Harmonic flow-field wave (upward & diagonal desert-wind current)
    const angle =
      Math.sin(p.x * 0.0035 + timeSec * 0.35 + p.phase) * 1.4 +
      Math.cos(p.y * 0.004 - timeSec * 0.28) * 1.1;

    p.vx += Math.cos(angle) * config.baseDriftSpeed * 0.05 * p.speed;
    p.vy += (Math.sin(angle) * 0.04 - 0.018) * config.baseDriftSpeed * p.speed;

    // Orbital vortex swirl around active pointer
    if (pointer.active) {
      const dx = pointer.x - p.x;
      const dy = pointer.y - p.y;
      const distSq = dx * dx + dy * dy;

      if (distSq > 9 && distSq < swirlRadiusSq) {
        const dist = Math.sqrt(distSq);
        const falloff = 1 - dist / config.swirlRadius;
        const nx = dx / dist;
        const ny = dy / dist;
        // Tangential swirl (-ny, nx) + gentle inward attraction
        p.vx += (-ny * config.swirlTangentialForce + nx * config.swirlRadialPull) * falloff;
        p.vy += (nx * config.swirlTangentialForce + ny * config.swirlRadialPull) * falloff;
      }
    }

    p.vx *= config.damping;
    p.vy *= config.damping;
    p.x += p.vx;
    p.y += p.vy;

    // Seamless toroidal screen wrap
    if (p.x < -12) p.x = safeW + 12;
    else if (p.x > safeW + 12) p.x = -12;

    if (p.y < -12) p.y = safeH + 12;
    else if (p.y > safeH + 12) p.y = -12;
  }
}
