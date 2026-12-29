import type { ReactNode } from 'react';

export interface PillOption<T> {
  value: T;
  name: string;
  /** Nome acessível quando o texto da pílula é só um número. */
  ariaName?: string;
}

function SelectionState({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-black transition-all ${
        selected
          ? 'border-candy-green/70 bg-candy-green text-ink'
          : 'border-white/25 bg-white/5 text-white/45'
      }`}
    >
      {selected ? '✓' : '·'}
    </span>
  );
}

/** Uma linha de ajuste no mesmo padrão visual dos botões de modo. */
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
  stacked?: boolean;
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <div
      data-selected={selected ? 'true' : 'false'}
      className={`bento-setting-row rounded-2xl border p-2 text-white transition-all ${
        selected
          ? 'border-candy-green/45 bg-grape-900/45 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.04)]'
          : 'border-dashed border-white/25 bg-grape-900/25'
      } ${stacked ? 'flex flex-1 flex-col justify-center gap-2' : 'grid grid-cols-[6.5rem_1fr] items-center gap-x-2.5 sm:grid-cols-[7.5rem_1fr] sm:gap-x-3'}`}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold leading-tight sm:text-sm">
        <SelectionState selected={Boolean(selected)} />
        <span className="min-w-0 truncate">
          {label}
          {selected ? <span className="font-black text-candy-yellow">: {selected.name}</span> : null}
        </span>
      </span>
      <div
        role="radiogroup"
        aria-label={label}
        className="grid min-w-0 w-full gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 5)}, minmax(0, 1fr))` }}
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
              className={`bento-interactive flex min-h-10 min-w-0 items-center justify-center rounded-xl border px-1.5 text-center text-xs font-black leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candy-yellow ${
                active
                  ? 'border-ink bg-candy-yellow text-ink shadow-pop-sm'
                  : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              {option.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Ajuste liga/desliga no mesmo cartão dos demais ajustes. */
export function ToggleRow({
  label,
  checked,
  onChange,
  stacked = false,
  info,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  stacked?: boolean;
  info?: ReactNode;
}) {
  return (
    <div
      data-selected="true"
      className={`bento-setting-row rounded-2xl border border-candy-green/45 bg-grape-900/45 p-2 text-white transition-all ${
        stacked ? 'flex flex-1 items-center justify-between gap-2' : 'grid grid-cols-[6.5rem_1fr] items-center gap-x-2.5 sm:grid-cols-[7.5rem_1fr] sm:gap-x-3'
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold leading-tight sm:text-sm">
        <SelectionState selected />
        <span className="min-w-0 truncate">
          {label}
          <span className="font-black text-candy-yellow">: {checked ? 'ON' : 'OFF'}</span>
        </span>
        {info}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative ml-auto h-9 w-16 shrink-0 rounded-full border-2 border-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candy-yellow ${
          checked ? 'bg-candy-green' : 'bg-white/20'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0.5 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-2 border-ink bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-7' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
