interface Option<T> {
  value: T;
  label: string;
  hint?: string;
}

interface Props<T> {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}

/** Seletor segmentado (opcoes lado a lado, uma ativa). Alvos de toque >= 44px. */
export default function Segment<T extends string | number>({ options, value, onChange, label }: Props<T>) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.hint}
            onClick={() => onChange(option.value)}
            className={`flex-1 min-w-0 min-h-[2.75rem] px-2 rounded-2xl border-[3px] border-ink font-display text-base font-semibold shadow-pop-sm transition-all active:translate-y-[3px] active:shadow-none ${
              active ? 'bg-candy-yellow text-ink' : 'bg-white text-ink hover:bg-grape-50'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
