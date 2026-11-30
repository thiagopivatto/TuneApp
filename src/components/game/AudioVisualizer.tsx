import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { audioEngine } from '../../audio/audioEngine';
import { isLiteDevice } from '../../audio/liteMode';
import { accentColor, foregroundColor } from '../../themes/store';

interface Props {
  active: boolean;
  className?: string;
}

const BARS = 36;

/**
 * Visualizador de audio em canvas. Usa o AnalyserNode real quando disponivel
 * e uma animacao suave de fallback quando o navegador nao libera o espectro.
 */
export default function AudioVisualizer({ active, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useReducedMotion();
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (isLiteDevice()) return;
    const canvas = canvasRef.current;
    // Defensivo: o ref do canvas sempre esta preenchido quando o efeito roda.
    /* v8 ignore next -- @preserve */
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frame = 0;
    let raf = 0;
    const levels = new Array<number>(BARS).fill(0);
    let data: Uint8Array | null = null;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      const { clientWidth, clientHeight } = canvas;
      canvas.width = Math.max(1, Math.floor(clientWidth * ratio));
      canvas.height = Math.max(1, Math.floor(clientHeight * ratio));
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      frame += 1;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);

      const analyser = audioEngine.getAnalyser();
      let real = false;

      if (analyser && activeRef.current && !reduceMotion) {
        if (!data || data.length !== analyser.frequencyBinCount) {
          data = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        real = sum > 0;
      }

      for (let i = 0; i < BARS; i++) {
        let target = 0.06;
        if (activeRef.current && !reduceMotion) {
          if (real && data) {
            const index = Math.min(data.length - 1, Math.floor((i / BARS) * data.length * 0.75));
            target = Math.max(0.06, data[index] / 255);
          } else {
            target = 0.18 + 0.3 * Math.abs(Math.sin(frame / 14 + i * 0.55)) * Math.abs(Math.cos(frame / 31 + i));
          }
        } else if (activeRef.current) {
          target = 0.2;
        }
        levels[i] += (target - levels[i]) * 0.35;
      }

      const gap = width / BARS;
      const barWidth = gap * 0.62;
      const gradient = ctx.createLinearGradient(0, height, 0, 0);
      // Cores "candy" do design system (rosa na base, amarelo, branco na ponta).
      gradient.addColorStop(0, accentColor('pink'));
      gradient.addColorStop(0.55, accentColor('yellow'));
      gradient.addColorStop(1, foregroundColor());
      ctx.fillStyle = gradient;

      for (let i = 0; i < BARS; i++) {
        const barHeight = Math.max(3, levels[i] * height);
        const x = i * gap + (gap - barWidth) / 2;
        const radius = Math.min(barWidth / 2, 6);
        ctx.beginPath();
        ctx.roundRect(x, height - barHeight, barWidth, barHeight, radius);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduceMotion]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`w-full h-full ${className}`} />;
}
