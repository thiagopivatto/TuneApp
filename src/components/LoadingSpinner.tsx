import { motion, useReducedMotion } from 'framer-motion';

interface Props {
  size?: 'small' | 'medium' | 'large';
}

const SIZE_CLASSES = {
  small: 'w-6 h-6 text-xs',
  medium: 'w-10 h-10 text-base',
  large: 'w-16 h-16 text-2xl',
};

/** Spinner colorido: anel giratorio nas cores do tema com uma nota musical no centro. */
export default function LoadingSpinner({ size = 'medium' }: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <div className={`relative ${SIZE_CLASSES[size]} flex items-center justify-center`} aria-hidden="true">
      <motion.span
        className="absolute inset-0 rounded-full border-4 border-white/30 border-t-candy-yellow border-r-candy-pink border-b-candy-blue"
        animate={reduceMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
      />
      <span className="leading-none">🎵</span>
    </div>
  );
}
