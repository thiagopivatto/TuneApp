export interface AvatarProps {
  /** Emoji (padrao) ou URL de imagem (http...). */
  value: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Nome acessivel; quando vazio o avatar e decorativo. */
  label?: string;
  className?: string;
}

const SIZES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-lg',
  md: 'w-11 h-11 text-2xl',
  lg: 'w-16 h-16 text-4xl',
  xl: 'w-24 h-24 text-6xl',
};

/** Avatar redondo com contorno; mostra emoji ou imagem. */
export default function Avatar({ value, size = 'md', label = '', className = '' }: AvatarProps) {
  const isImage = value.startsWith('http');
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };

  return (
    <span
      {...a11y}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-ink bg-grape-200 leading-none ${SIZES[size]} ${className}`}
    >
      {isImage ? <img src={value} alt="" className="w-full h-full object-cover" /> : value || '🎧'}
    </span>
  );
}
