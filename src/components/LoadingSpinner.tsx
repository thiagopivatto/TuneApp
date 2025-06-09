import { motion } from 'framer-motion';

interface Props {
  size?: 'small' | 'medium' | 'large';
}

const LoadingSpinner = ({ size = 'medium' }: Props) => {
  const sizeClasses = {
    small: 'w-6 h-6',
    medium: 'w-10 h-10',
    large: 'w-16 h-16'
  };

  return (
    <motion.div
      className={`${sizeClasses[size]} flex items-center justify-center`}
      animate={{ rotate: 360 }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
    >
      <span className="text-2xl">🎵</span>
    </motion.div>
  );
}

export default LoadingSpinner; 