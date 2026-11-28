import { motion, useReducedMotion } from 'framer-motion';
import { comboMultiplier } from '../../game/scoring';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  streak: number;
}

/** Pilula compacta de combo: icone, sequencia e multiplicador (laranja quando "quente"). */
export default function ComboBadge({ streak }: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const multiplier = comboMultiplier(streak);
  const hot = streak >= 2;

  return (
    <div
      className={`inline-flex items-center gap-1 h-8 px-2 rounded-full border-[3px] border-ink font-display text-sm font-semibold text-ink transition-colors ${
        hot ? 'bg-candy-orange' : 'bg-white'
      }`}
      role="img"
      aria-label={`${t('combo')} ${streak}, x${multiplier}`}
    >
      <motion.span
        key={streak}
        initial={reduceMotion ? false : { scale: 1.8, rotate: -12 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 14 }}
        aria-hidden="true"
      >
        {hot ? '🔥' : '✦'}
      </motion.span>
      <span aria-hidden="true">{streak}</span>
      <span aria-hidden="true" className={`px-1.5 rounded-full text-xs ${hot ? 'bg-candy-yellow' : 'bg-grape-100'}`}>
        x{multiplier}
      </span>
    </div>
  );
}
