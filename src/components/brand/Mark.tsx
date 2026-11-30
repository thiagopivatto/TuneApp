interface Props {
  /** compact = só o monograma. */
  size?: 'sm' | 'md';
  light?: boolean;
}

/** Monograma GTT: um G cortado por uma onda. */
export default function Mark({ size = 'md', light = false }: Props) {
  const box = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  const ink = light ? '#ffffff' : '#1a1033';
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 48 48" className={`${box} shrink-0`} aria-hidden="true">
        <rect width="48" height="48" rx="14" fill={light ? '#1a1033' : '#ffe14a'} />
        <path
          d="M30 14.5a12 12 0 1 0 4.2 16.2"
          fill="none"
          stroke={ink}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path d="M24 24h12" fill="none" stroke="#7c3aed" strokeWidth="4" strokeLinecap="round" />
        <circle cx="34" cy="24" r="2.2" fill="#7c3aed" />
      </svg>
      {size === 'md' && (
        <span className={`font-display text-sm font-bold tracking-wide ${light ? 'text-white' : 'text-ink'}`}>GTT</span>
      )}
    </span>
  );
}
