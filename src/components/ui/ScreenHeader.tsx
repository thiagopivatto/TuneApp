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
    <header className="bento-topbar shrink-0 flex items-center gap-3 px-3 sm:px-5 py-2.5 my-1">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="shrink-0 w-10 h-10 rounded-full border border-white/25 bg-white/10 text-white font-display text-lg font-bold leading-none hover:bg-white/20 active:scale-95"
        >
          <span aria-hidden="true">←</span>
        </button>
      )}
      <h1 className="flex-1 min-w-0 truncate font-display text-xl sm:text-2xl font-bold text-white text-outline">
        {title}
      </h1>
      {right && <div className="shrink-0 flex items-center gap-2">{right}</div>}
    </header>
  );
}
