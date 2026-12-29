import { useEffect } from 'react';
import { useReducedMotion } from 'framer-motion';
import { audioEngine } from '../audio/audioEngine';
import { isLiteDevice } from '../audio/liteMode';
import ThemeDecor from '../themes/ThemeDecor';
import { useTheme } from '../themes/store';

/**
 * Fundo animado com orbes de gradiente. Alem de flutuar, o brilho reage aos graves da
 * musica: a energia (0..1) e publicada na variavel CSS `--bass` do <html>, que outros
 * componentes (capa, orbes) usam para "pulsar" no ritmo.
 */
export default function Background() {
  const reduceMotion = useReducedMotion();
  const { themeId } = useTheme();
  const animated = !reduceMotion && !isLiteDevice();

  useEffect(() => {
    if (reduceMotion || isLiteDevice()) return;
    const root = document.documentElement;
    let raf = 0;
    let level = 0;
    let data: Uint8Array | null = null;

    const tick = () => {
      const analyser = audioEngine.getAnalyser();
      let target = 0;
      if (analyser) {
        if (!data || data.length !== analyser.frequencyBinCount) {
          data = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        const bins = Math.min(5, data.length);
        for (let i = 0; i < bins; i++) sum += data[i];
        target = bins > 0 ? Math.min(1, Math.pow(sum / bins / 255, 1.6) * 1.4) : 0;
      }
      level += (target - level) * 0.25;
      root.style.setProperty('--bass', level.toFixed(3));
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      root.style.setProperty('--bass', '0');
    };
  }, [reduceMotion]);

  const pulse = { transform: 'scale(calc(1 + var(--bass, 0) * 0.35))', transition: 'transform 80ms linear' };

  const isArcade = themeId === 'arcade';

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden ${
        isArcade ? 'bento-backdrop' : 'bg-gradient-to-b from-grape-500 via-grape-600 to-grape-800'
      }`}
    >
      {/* Padrao de bolinhas bem sutil */}
      <div
        className="absolute inset-0"
        style={{
          opacity: isArcade ? 0.05 : 'var(--dots-o, 0.12)',
          backgroundImage: 'radial-gradient(rgb(var(--dots, 255 255 255)) 2px, transparent 2px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="absolute -top-[10%] -left-[8%] w-[45vmax] h-[45vmax]" style={{ ...pulse, opacity: isArcade ? 0.35 : 'var(--orb-o, 1)' }}>
        <div className="orb orb-motion w-full h-full bg-candy-pink opacity-30" />
      </div>
      <div className="absolute -bottom-[15%] -right-[10%] w-[50vmax] h-[50vmax]" style={{ ...pulse, opacity: isArcade ? 0.35 : 'var(--orb-o, 1)' }}>
        <div className="orb orb-motion w-full h-full bg-candy-blue opacity-30" style={{ animationDelay: '-6s' }} />
      </div>
      <div className="absolute top-[35%] left-[40%] w-[28vmax] h-[28vmax]" style={{ ...pulse, opacity: isArcade ? 0.25 : 'var(--orb-o, 1)' }}>
        <div className="orb orb-motion w-full h-full bg-candy-yellow opacity-20" style={{ animationDelay: '-11s' }} />
      </div>
      <ThemeDecor themeId={themeId} animated={animated} />
    </div>
  );
}
