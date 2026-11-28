import { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: string;
  title: string;
  hint?: string;
  action?: ReactNode;
}

/** Mensagem amigavel para listas vazias. */
export default function EmptyState({ icon = '🎵', title, hint, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 py-10 px-4 text-ink">
      <div aria-hidden="true" className="text-5xl leading-none">
        {icon}
      </div>
      <h3 className="font-display text-xl font-bold">{title}</h3>
      {hint && <p className="text-sm font-semibold opacity-70 max-w-xs">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
