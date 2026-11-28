import { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { comboMultiplier } from '../../game/scoring';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  /** Mude para exibir o banner (ex.: id do ultimo resultado). */
  bannerKey: number;
  /** Sequencia que gerou o banner (0 = sem banner). */
  bannerStreak: number;
}

/**
 * Efeitos do combo: brilho nas bordas da tela (cresce com o multiplicador),
 * chamas subindo da base da capa e banner "COMBO xN!" ao subir de nivel.
 */
export function ComboScreenGlow({ streak }: { streak: number }) {
  const reduceMotion = useReducedMotion();
  const multiplier = comboMultiplier(streak);
  if (streak < 3) return null;

  const spread = Math.min(9, 3 + multiplier * 1.2);
  const alpha = Math.min(0.6, 0.18 + multiplier * 0.08);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-10 ${reduceMotion ? '' : 'edge-glow'}`}
      style={{ boxShadow: `inset 0 0 ${spread}rem rgba(255, 138, 61, ${alpha})` }}
    />
  );
}

export function ComboFlames({ streak }: { streak: number }) {
  const reduceMotion = useReducedMotion();
  const count = streak < 3 ? 0 : Math.min(14, 4 + streak * 2);
  const flames = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: ((i * 37) % 100) + (i % 3),
        delay: (i % 7) * 0.17,
        size: 0.6 + ((i * 13) % 5) * 0.15,
      })),
    [count]
  );

  if (count === 0 || reduceMotion) return null;

  return (
    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-12 overflow-hidden pointer-events-none">
      {flames.map((flame, index) => (
        <span
          key={index}
          className="flame"
          style={{
            left: `${Math.min(97, flame.left)}%`,
            animationDelay: `${flame.delay}s`,
            width: `${flame.size}rem`,
            height: `${flame.size}rem`,
          }}
        />
      ))}
    </div>
  );
}

export default function ComboFx({ bannerKey, bannerStreak }: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const multiplier = comboMultiplier(bannerStreak);

  return (
    <AnimatePresence>
      {bannerStreak >= 2 && (
        <motion.div
          key={bannerKey}
          aria-hidden="true"
          initial={{ opacity: 0, scale: reduceMotion ? 1 : 3.2, rotate: reduceMotion ? 0 : -8 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [reduceMotion ? 1 : 3.2, 1, 1, 1.1], rotate: [reduceMotion ? 0 : -8, -3, -3, -3] }}
          transition={{ duration: 1.3, times: [0, 0.18, 0.75, 1], ease: 'easeOut' }}
          className="pointer-events-none absolute left-1/2 top-[14%] z-30 -translate-x-1/2 text-center"
        >
          <div className="font-display text-[clamp(1.8rem,6vh,3.2rem)] font-bold italic text-candy-yellow text-outline whitespace-nowrap">
            {t('combo').toUpperCase()} x{multiplier}!
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
