import { ReactNode } from 'react';

export interface ScreenHeaderProps {
  title: string;
  /** Quando informado, mostra o botao "voltar" a esquerda. */
  onBack?: () => void;
  backLabel?: string;
  /** Area a direita (acoes, avatar, contadores). */
  right?: ReactNode;
}

/** Barra superior padrao das telas cheias (historico, estatisticas, escolha de musica...). */
export default function ScreenHeader({ title, onBack, backLabel = 'Back', right }: ScreenHeaderProps) {
  return (
    <header className="shrink-0 flex items-center gap-3 px-3 sm:px-5 py-3">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="shrink-0 w-11 h-11 rounded-2xl border-[3px] border-ink bg-white text-ink font-display text-xl font-bold leading-none shadow-pop-sm active:translate-y-[3px] active:shadow-none"
        >
          <span aria-hidden="true">←</span>
        </button>
      )}
      <h1 className="flex-1 min-w-0 truncate font-display text-2xl sm:text-3xl font-bold text-white text-outline">
        {title}
      </h1>
      {right && <div className="shrink-0 flex items-center gap-2">{right}</div>}
    </header>
  );
}
