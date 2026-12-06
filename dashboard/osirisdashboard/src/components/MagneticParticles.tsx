import { useEffect, useRef } from 'react';
import {
  createFlowParticles,
  DEFAULT_FLOW_CONFIG,
  stepFlowParticles,
  type FlowParticle,
  type PointerState,
} from '../utils/particles';

const HUE_COLORS: Record<FlowParticle['hue'], string> = {
  gold: '212, 175, 55',
  amber: '226, 168, 72',
  turquoise: '20, 184, 166',
};

interface MagneticParticlesProps {
  particleCount?: number;
  className?: string;
}

export function MagneticParticles({
  particleCount = 135,
  className = '',
}: MagneticParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = canvas.clientWidth || window.innerWidth;
    let height = canvas.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let particles: FlowParticle[] = createFlowParticles(particleCount, width, height, 2026);
    const pointer: PointerState = { x: width * 0.5, y: height * 0.4, active: false };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      particles = createFlowParticles(particleCount, width, height, 2026);
    };

    syncSize();

    const drawFrame = (timeSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!prefersReducedMotion) {
        stepFlowParticles(particles, width, height, pointer, timeSec, DEFAULT_FLOW_CONFIG);
      }

      // Subtle concentric vortex ring aura when pointer is active
      if (pointer.active) {
        const radial = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          DEFAULT_FLOW_CONFIG.swirlRadius,
        );
        radial.addColorStop(0, 'rgba(212, 175, 55, 0.13)');
        radial.addColorStop(0.5, 'rgba(20, 184, 166, 0.05)');
        radial.addColorStop(1, 'rgba(11, 10, 8, 0)');
        ctx.fillStyle = radial;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, DEFAULT_FLOW_CONFIG.swirlRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Render glowing embers & motion trails along velocity vector
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const rgb = HUE_COLORS[p.hue];
        const twinkle = 0.72 + 0.28 * Math.sin(timeSec * 1.9 + p.phase);
        const alpha = Math.min(1, p.alpha * twinkle);

        // Motion wake streak
        const tailX = p.x - p.vx * 6.5;
        const tailY = p.y - p.vy * 6.5;
        ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.48).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, p.size * 0.65);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Soft outer halo for larger embers
        if (p.size > 2.2) {
          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.18).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp core particle
        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      if (localX >= 0 && localX <= rect.width && localY >= 0 && localY <= rect.height) {
        pointer.x = localX;
        pointer.y = localY;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('resize', syncSize);

    let rafId = 0;
    const startMs = performance.now();

    if (prefersReducedMotion) {
      drawFrame(0);
    } else {
      const loop = (now: number) => {
        drawFrame((now - startMs) / 1000);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('resize', syncSize);
    };
  }, [particleCount]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="magnetic-particles-canvas"
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  );
}
