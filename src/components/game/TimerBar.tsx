import { useEffect, useRef } from 'react';
import { SNIPPET_STAGES } from '../../game/rules';
import { formatMs } from '../../game/time';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  /** Leitura do tempo decorrido (ms) sem re-render; consultada a cada frame. */
  getElapsed: () => number;
  limitMs: number;
  buffering: boolean;
  running: boolean;
  /** Quando definido (revelacao), congela o cronometro neste valor. */
  frozenMs?: number | null;
  /** Em Trechos Crescentes, mostra o estagio atual. */
  snippetStage?: number;
}

/**
 * Cronometro regressivo: segundos grandes, milissegundos menores e barra grossa que esvazia.
 * Muda de cor (verde, amarelo, vermelho) e pulsa nos 3 ultimos segundos. Texto e barra sao
 * atualizados direto no DOM via requestAnimationFrame para nao re-renderizar a tela inteira.
 */
export default function TimerBar({ getElapsed, limitMs, buffering, running, frozenMs, snippetStage }: Props) {
  const { t } = useLanguage();
  const textRef = useRef<HTMLSpanElement>(null);
  const msRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const limitRef = useRef(limitMs);
  limitRef.current = limitMs;
  const frozenRef = useRef<number | null | undefined>(frozenMs);
  frozenRef.current = frozenMs;
  const getRef = useRef(getElapsed);
  getRef.current = getElapsed;

  useEffect(() => {
    let raf = 0;
    let lastLevel = '';

    const draw = () => {
      const frozen = frozenRef.current;
      const elapsed = frozen !== null && frozen !== undefined ? frozen : getRef.current();
      const limit = Math.max(1, limitRef.current);
      const left = Math.min(limit, Math.max(0, limit - elapsed));
      const ratioLeft = left / limit;
      const seconds = String(Math.ceil(left / 1000));
      const clock = formatMs(left);
      const dot = clock.indexOf('.');

      // Os refs existem enquanto o efeito esta ativo (montado e ainda nao limpo).
      textRef.current!.textContent = clock.slice(0, dot);
      msRef.current!.textContent = clock.slice(dot);
      barRef.current!.style.width = `${(left * 100) / limit}%`;
      trackRef.current!.setAttribute('aria-valuenow', seconds);

      const level = left <= 3000 ? 'danger' : ratioLeft < 0.5 ? 'warn' : 'ok';
      if (level !== lastLevel) {
        rootRef.current!.dataset.level = level;
        lastLevel = level;
      }
      raf = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  const limitSeconds = Math.ceil(Math.max(1, limitMs) / 1000);

  return (
    <div ref={rootRef} data-level="ok" className="group w-full flex items-center gap-3">
      <div
        data-testid="timer-seconds"
        className="shrink-0 min-w-[7rem] flex items-baseline justify-end gap-0 whitespace-nowrap font-display font-bold tabular-nums text-white text-outline transition-colors
          group-data-[level=warn]:text-candy-yellow group-data-[level=danger]:text-candy-red group-data-[level=danger]:animate-pulse motion-reduce:group-data-[level=danger]:animate-none"
      >
        <span ref={textRef} className="text-[clamp(1.7rem,4.6vh,2.6rem)] leading-none" />
        <span ref={msRef} data-testid="timer-ms" className="text-[clamp(0.95rem,2.2vh,1.25rem)] leading-none" />
      </div>
      <div className="flex-1 min-w-0">
        <div
          ref={trackRef}
          role="progressbar"
          aria-label={t('timeLimit')}
          aria-valuemin={0}
          aria-valuemax={limitSeconds}
          className="h-[clamp(1rem,2.6vh,1.5rem)] rounded-full border-[3px] border-ink bg-white/30 overflow-hidden"
        >
          <div
            ref={barRef}
            className={`h-full rounded-full bg-candy-green group-data-[level=warn]:bg-candy-yellow group-data-[level=danger]:bg-candy-red ${
              buffering ? 'opacity-50' : ''
            }`}
            style={{ width: '100%' }}
          />
        </div>
        <div className="h-4 mt-0.5 text-center text-xs font-bold leading-4 text-white/90">
          {!running ? (
            t('audioLoading')
          ) : buffering ? (
            t('buffering')
          ) : snippetStage !== undefined ? (
            <span>
              {t('snippetStage')} {snippetStage + 1}/{SNIPPET_STAGES.length}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
