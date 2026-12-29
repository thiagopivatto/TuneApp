export interface PillOption<T> {
  value: T;
  name: string;
  /** Nome acessível quando o texto da pílula é só um número. */
  ariaName?: string;
}

/** Uma linha de ajuste: botão segmentado (triplo para dificuldade, questões e escolhas). */
export function PillRow<T extends string | number | boolean>({
  label,
  options,
  value,
  onPick,
  stacked = false,
}: {
  label: string;
  options: PillOption<T>[];
  value: T | null;
  onPick: (value: T) => void;
  /** Nome em cima e controle embaixo, para a tabelinha de ajustes. */
  stacked?: boolean;
}) {
  return (
    <div
      className={
        stacked
          ? 'grid grid-cols-1 items-center gap-1.5'
          : 'grid grid-cols-[6.5rem_1fr] items-center gap-x-2.5 sm:grid-cols-[7.5rem_1fr] sm:gap-x-3'
      }
    >
      <span className="truncate text-xs font-bold leading-tight text-ink sm:text-sm">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        className={`inline-flex min-w-0 w-full items-stretch overflow-hidden rounded-full border-2 border-ink bg-white divide-x divide-ink/20 ${
          options.length > 4 ? 'flex-wrap rounded-2xl divide-x-0 gap-0.5 p-0.5' : ''
        }`}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={option.ariaName}
              onClick={() => onPick(option.value)}
              className={`flex h-9 min-w-[2.1rem] flex-1 items-center justify-center px-2 text-center text-xs font-bold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-candy-blue ${
                options.length > 4 ? 'rounded-xl' : ''
              } ${active ? 'bg-candy-yellow text-ink' : 'bg-white text-ink hover:bg-grape-50'}`}
            >
              {option.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Ajuste liga/desliga: só um interruptor ao lado do nome. */
export function ToggleRow({
  label,
  checked,
  onChange,
  stacked = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  stacked?: boolean;
}) {
  return (
    <div
      className={
        stacked
          ? 'flex items-center justify-between gap-2'
          : 'grid grid-cols-[6.5rem_1fr] items-center gap-x-2.5 sm:grid-cols-[7.5rem_1fr] sm:gap-x-3'
      }
    >
      <span className="text-xs font-bold leading-tight text-ink sm:text-sm">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors ${
          checked ? 'bg-candy-green' : 'bg-grape-200'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-ink bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}