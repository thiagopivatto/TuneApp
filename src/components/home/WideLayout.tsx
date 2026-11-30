import type { ReactNode } from 'react';

interface BlockProps {
  /** Número do passo (1, 2, 3), igual aos botões do celular. */
  step: number;
  title: string;
  /** "glass" fica sobre o fundo do tema; "paper" é um cartão claro. */
  tone?: 'glass' | 'paper';
  /** Algo à direita do título (ex.: a partida montada). */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Bloco do bento: cabeçalho com o número do passo e conteúdo que rola por dentro se faltar altura. */
function Block({ step, title, tone = 'glass', aside, className = '', children }: BlockProps) {
  const paper = tone === 'paper';
  return (
    <section
      className={`flex min-h-0 min-w-0 flex-col gap-2 rounded-3xl border-[3px] border-ink p-3 ${
        paper ? 'bg-white text-ink shadow-pop-sm' : 'bg-white/10'
      } ${className}`}
    >
      <header className="flex shrink-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-candy-yellow font-display text-sm font-bold text-ink shadow-pop-sm"
        >
          {step}
        </span>
        <h2 className={`shrink-0 font-display text-lg font-bold leading-tight ${paper ? 'text-ink' : 'text-white text-outline'}`}>
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

interface Props {
  modeTitle: string;
  musicTitle: string;
  settingsTitle: string;
  modes: ReactNode;
  music: ReactNode;
  settings: ReactNode;
  /** Partida montada (modo · tipo · dificuldade), ao lado do título do passo 2. */
  match: ReactNode;
  play: ReactNode;
}

/**
 * Tela inicial no computador: bento de 3 colunas que espelha os passos 1, 2 e 3 do celular.
 * Modos numa lista à esquerda, tipos e busca no centro, ajustes e JOGAR fixos à direita.
 */
export default function WideLayout({ modeTitle, musicTitle, settingsTitle, modes, music, settings, match, play }: Props) {
  return (
    <div
      data-testid="wide-layout"
      className="grid min-h-0 flex-1 grid-cols-[13rem_minmax(0,1fr)_16rem] gap-3 xl:grid-cols-[17rem_minmax(0,1fr)_19rem]"
    >
      <Block step={1} title={modeTitle}>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{modes}</div>
      </Block>

      <Block
        step={2}
        title={musicTitle}
        aside={
          <div className="ml-auto flex min-w-0 max-w-[65%] items-center gap-2 rounded-full border-[3px] border-ink bg-white px-3 py-0.5 text-ink shadow-pop-sm">
            {match}
          </div>
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">{music}</div>
      </Block>

      <div className="flex min-h-0 flex-col gap-3">
        <Block step={3} title={settingsTitle} tone="paper" className="flex-1">
          <div className="min-h-0 flex-1 overflow-y-auto">{settings}</div>
        </Block>
        <div className="shrink-0">{play}</div>
      </div>
    </div>
  );
}
