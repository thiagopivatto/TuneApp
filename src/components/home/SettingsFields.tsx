export interface PillOption<T> {
  value: T;
  name: string;
  /** Nome acessível quando o texto da pílula é só um número. */
  ariaName?: string;
}

/** Uma linha de ajuste: o nome à esquerda e pílulas do mesmo tamanho, sempre alinhadas. */
export function PillRow<T extends string | number | boolean>({
  label,
  options,
  value,
  onPick,
  stacked = false,
}: {
  label: string;
  options: PillOption<T>[];
  value: T;
  onPick: (value: T) => void;
  /** Nome em cima e pílulas embaixo, para colunas estreitas. */
  stacked?: boolean;
}) {
  return (
    <div
      className={
        stacked
          ? 'grid grid-cols-1 gap-1'
          : 'grid grid-cols-[5.5rem_1fr] items-center gap-x-2 sm:grid-cols-[7.5rem_1fr] sm:gap-x-3'
      }
    >
      <span className="text-sm font-bold leading-tight text-ink">{label}</span>
      <div className="flex flex-wrap gap-1.5 sm:gap-2" role="radiogroup" aria-label={label}>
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
              className={`flex h-8 shrink-0 items-center justify-center rounded-full border-[3px] border-ink px-1 text-center text-[11px] font-bold leading-tight text-ink sm:h-9 sm:text-xs ${
                stacked ? 'min-w-[2.6rem] flex-1 sm:h-8' : 'w-[4.4rem] sm:w-[5.25rem]'
              } ${active ? 'bg-candy-yellow' : 'bg-white'}`}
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
          : 'grid grid-cols-[5.5rem_1fr] items-center gap-x-2 sm:grid-cols-[7.5rem_1fr] sm:gap-x-3'
      }
    >
      <span className="text-sm font-bold leading-tight text-ink">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full border-[3px] border-ink transition-colors ${
          checked ? 'bg-candy-green' : 'bg-grape-200'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-[3px] border-ink bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}