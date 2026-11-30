import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { isLiteDevice } from '../../audio/liteMode';
import { accentColor } from '../../themes/store';

interface Props {
  /** Mude este valor para disparar uma nova explosao de confete. */
  burstKey: number;
  /** Quantidade de pecas. */
  amount?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  spin: number;
  color: string;
  life: number;
}

// Paleta "candy" do tema ativo.
const CONFETTI_KEYS = ['yellow', 'green', 'mint', 'pink', 'blue', 'orange'] as const;

export default function Confetti({ burstKey, amount = 120 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (burstKey <= 0 || reduceMotion || isLiteDevice()) return;
    const canvas = canvasRef.current;
    // Defensivo: o ref do canvas sempre esta preenchido quando o efeito roda.
    /* v8 ignore next -- @preserve */
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    ctx.scale(ratio, ratio);

    const originX = window.innerWidth / 2;
    const originY = window.innerHeight * 0.35;

    const COLORS = CONFETTI_KEYS.map((name) => accentColor(name));
    const particles: Particle[] = Array.from({ length: amount }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 9;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 5,
        size: 5 + Math.random() * 6,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.4,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        life: 1,
      };
    });

    let raf = 0;
    const startedAt = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startedAt;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (const p of particles) {
        p.vy += 0.22;
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.spin;
        p.life = Math.max(0, 1 - Math.max(0, elapsed - 1800) / 1700);

        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }

      if (elapsed < 3500) {
        raf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [burstKey, amount, reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 w-full h-full"
    />
  );
}
