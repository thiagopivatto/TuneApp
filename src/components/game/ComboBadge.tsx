import { motion, useReducedMotion } from 'framer-motion';
import { MAX_COMBO_STREAK, comboMultiplier } from '../../game/scoring';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  streak: number;
}

export default function ComboBadge({ streak }: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const multiplier = comboMultiplier(streak);
  const hot = streak >= 2;
  const maxed = streak >= MAX_COMBO_STREAK;

  return (
    <div
      className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold transition-colors ${
        hot
          ? 'bg-[#ff8a3d22] border-[#ff8a3d80] text-[#ffb27a]'
          : 'bg-[#ffffff08] border-[#ffffff15] text-[#ffffff80]'
      }`}
      aria-label={`${t('combo')} ${streak}, x${multiplier}`}
    >
      <motion.span
        key={streak}
        initial={reduceMotion ? false : { scale: 1.8, rotate: -12 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 14 }}
        aria-hidden="true"
      >
        {maxed ? '🔥' : hot ? '🔥' : '✦'}
      </motion.span>
      <span>
        {t('combo')} {streak}
      </span>
      <span className={`px-2 rounded-full text-xs ${hot ? 'bg-[#ffd166] text-[#0f1729]' : 'bg-[#ffffff15]'}`}>
        x{multiplier}
      </span>
    </div>
  );
}
