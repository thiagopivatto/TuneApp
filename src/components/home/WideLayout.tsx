import type { ReactNode } from 'react';

interface BlockProps {
  /** Número do passo (1, 2, 3), igual aos botões do celular. */
  step: number;
  title: string;
  /** Escolha atual, ao lado do título. */
  choice?: string;
  /** "glass" fica sobre o fundo do tema; "paper" é um cartão claro. */
  tone?: 'glass' | 'paper';
  /** Algo à direita do título (ex.: a partida montada). */
  aside?: ReactNode;
  className?: string;
  expanded?: boolean;
  onToggle?: () => void;
  toggleLabel?: string;
  children: ReactNode;
}

/** Bloco do bento: cabeçalho com o número do passo e conteúdo que rola por dentro se faltar altura. */
function Block({
  step,
  title,
  choice,
  tone = 'glass',
  aside,
  className = '',
  expanded = true,
  onToggle,
  toggleLabel,
  children,
}: BlockProps) {
  const paper = tone === 'paper';
  const heading = (
    <>
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-candy-yellow font-display text-sm font-bold text-ink shadow-pop-sm"
      >
        {step}
      </span>
      <h2 className={`min-w-0 font-display text-lg font-bold leading-tight ${paper ? 'text-ink' : 'text-white text-outline'}`}>
        {choice ? `${title}: ${choice}` : title}
      </h2>
    </>
  );

  return (
    <section
      className={`flex min-h-0 min-w-0 flex-col gap-2 bento-panel rounded-3xl border-[3px] border-ink p-3 ${
        paper ? 'bg-white text-ink shadow-pop-sm' : 'bg-white/10'
      } ${className}`}
    >
      <header className="flex shrink-0 items-center gap-2">
        {onToggle ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={toggleLabel}
            onClick={onToggle}
            className="flex min-h-[2.75rem] min-w-0 flex-1 items-center gap-2 text-left"
          >
            {heading}
            <span aria-hidden="true" className={`ml-auto text-sm font-bold ${paper ? 'text-ink' : 'text-white'}`}>
              {expanded ? '▾' : '▸'}
            </span>
          </button>
        ) : (
          heading
        )}
        {aside}
      </header>
      {expanded ? children : null}
    </section>
  );
}

interface Props {
  modeTitle: string;
  musicTitle: string;
  settingsTitle: string;
  modeChoice?: string;
  musicChoice?: string;
  settingsChoice?: string;
  modeOpen?: boolean;
  onToggleMode?: () => void;
  modeToggleLabel?: string;
  modes: ReactNode;
  music: ReactNode;
  settings: ReactNode;
  /** Partida montada (modo · tipo · dificuldade), ao lado do título do passo 2. */
  match?: ReactNode;
  play: ReactNode;
}

/**
 * Tela inicial no computador: modos e tipos de música acima dos ajustes minimalistas.
 * Modos numa lista à esquerda, tipos e busca no centro, ajustes e JOGAR fixos à direita.
 */
export default function WideLayout({
  modeTitle,
  musicTitle,
  settingsTitle,
  modeChoice,
  musicChoice,
  settingsChoice,
  modeOpen = true,
  onToggleMode,
  modeToggleLabel,
  modes,
  music,
  settings,
  match,
  play,
}: Props) {
  return (
    <div
      data-testid="wide-layout"
      className="grid min-h-0 flex-1 grid-cols-[minmax(19rem,1fr)_minmax(0,1.65fr)] grid-rows-[minmax(0,1fr)_auto] gap-3"
    >
      <Block
        step={1}
        title={modeTitle}
        choice={modeChoice}
        expanded={modeOpen}
        onToggle={onToggleMode}
        toggleLabel={modeToggleLabel}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pr-0.5">{modes}</div>
      </Block>

      <Block
        step={2}
        title={musicTitle}
        choice={musicChoice}
        aside={
          match ? (
            <div className="ml-auto flex min-w-0 max-w-[65%] items-center gap-2 rounded-full border-[3px] border-ink bg-white px-3 py-0.5 text-ink shadow-pop-sm">
              {match}
            </div>
          ) : undefined
        }
      >
        <div className="bento-music-content min-h-0 flex-1 overflow-y-auto pr-1">{music}</div>
      </Block>

      <Block step={3} title={settingsTitle} choice={settingsChoice} tone="paper" className="bento-settings-panel col-span-2 flex-row items-center gap-4">
        <div className="bento-settings-content min-w-0 flex-1">{settings}</div>
        <div className="bento-play-slot w-44 shrink-0">{play}</div>
      </Block>
    </div>
  );
}
