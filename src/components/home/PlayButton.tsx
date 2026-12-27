export type PlayVariant = 'bar' | 'hero';

const BASE =
  'play-btn relative flex h-full w-full items-center justify-center overflow-hidden border-[3px] border-ink bg-gradient-to-b from-candy-yellow to-candy-orange font-display font-bold uppercase tracking-wide shadow-pop transition duration-150 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-60 disabled:saturate-50 disabled:hover:translate-y-0';

const VARIANT: Record<PlayVariant, string> = {
  bar: `${BASE} min-h-[3.75rem] gap-3 rounded-3xl px-5 text-2xl`,
  hero: `${BASE} min-h-[4.5rem] gap-3 rounded-[1.75rem] px-4 text-3xl`,
};

/** Botão JOGAR: grande, em degradê, com ícone de play e brilho que passa de tempos em tempos. */
export default function PlayButton({
  disabled,
  title,
  onClick,
  children,
  variant = 'bar',
  testId,
  label,
}: {
  disabled: boolean;
  title?: string;
  onClick: () => void;
  children: string;
  variant?: PlayVariant;
  testId?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      aria-label={label}
      data-testid={testId}
      onClick={onClick}
      style={{ color: 'rgb(var(--on-yellow))' }}
      className={VARIANT[variant]}
    >
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-white pl-0.5 text-ink shadow-pop-sm ${
          variant === 'hero' ? 'h-11 w-11 text-base' : 'h-9 w-9 text-sm'
        }`}
      >
        ▶
      </span>
      <span className="relative">{children}</span>
    </button>
  );
}
