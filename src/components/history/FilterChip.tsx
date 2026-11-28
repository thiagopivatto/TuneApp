import type { ReactNode } from 'react';
import { Chip } from '../ui';

interface Props {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** Chip alternavel (botao com aria-pressed) com area de toque de 44px. */
export default function FilterChip({ active, onClick, children }: Props) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="min-h-[44px] flex items-center active:translate-y-[2px]"
    >
      <Chip tone={active ? 'yellow' : 'white'} className="!px-4 !py-1.5 text-sm">
        {children}
      </Chip>
    </button>
  );
}
