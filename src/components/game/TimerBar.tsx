import { useEffect, useRef } from 'react';
import { SNIPPET_STAGES } from '../../game/rules';
import { formatMs, formatMsShort } from '../../game/time';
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
 * Cronometro crescente com milissegundos. O texto e a barra sao atualizados direto no DOM
 * via requestAnimationFrame para ficar suave sem re-renderizar a tela inteira.
 */
export default function TimerBar({ getElapsed, limitMs, buffering, running, frozenMs, snippetStage }: Props) {
  const { t } = useLanguage();
  const textRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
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
      const ratio = Math.max(0, Math.min(1, elapsed / limit));
      const left = limit - elapsed;

      if (textRef.current) textRef.current.textContent = formatMs(elapsed);
      if (barRef.current) barRef.current.style.width = `${ratio * 100}%`;

      const level = left <= 3000 ? 'danger' : ratio > 0.5 ? 'warn' : 'ok';
      if (level !== lastLevel && rootRef.current) {
        rootRef.current.dataset.level = level;
        lastLevel = level;
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={rootRef} data-level="ok" className="group w-full">
      <div className="flex items-end justify-between gap-2 mb-1">
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span
            ref={textRef}
            className="text-[clamp(1.6rem,4.2vh,2.4rem)] leading-none font-extrabold text-white transition-colors group-data-[level=warn]:text-[#ffd166] group-data-[level=danger]:text-[#ff5c7a] group-data-[level=danger]:animate-pulse"
          >
            00.000
          </span>
          <span className="text-sm font-semibold text-[#ffffff90]">s</span>
          <span className="text-xs text-[#ffffff60]" aria-label={`${t('timeLimit')} ${formatMsShort(limitMs)}s`}>
            / {formatMsShort(limitMs)}s
          </span>
        </div>
        <span className="text-xs text-[#ffffff80] h-4 text-right">
          {!running ? (
            t('audioLoading')
          ) : buffering ? (
            t('buffering')
          ) : snippetStage !== undefined ? (
            <span className="text-[#c8b6ff]">
              {t('snippetStage')} {snippetStage + 1}/{SNIPPET_STAGES.length}
            </span>
          ) : null}
        </span>
      </div>
      <div
        className="h-[0.6rem] rounded-full bg-[#ffffff12] overflow-hidden"
        role="progressbar"
        aria-label={t('timeLimit')}
      >
        <div
          ref={barRef}
          className={`h-full rounded-full bg-gradient-to-r from-[#4ff4f9] to-[#4facff] group-data-[level=warn]:from-[#ffd166] group-data-[level=warn]:to-[#ff8a3d] group-data-[level=danger]:from-[#ff6b6b] group-data-[level=danger]:to-[#ff3d71] ${
            buffering ? 'opacity-50' : ''
          }`}
          style={{ width: '0%' }}
        />
      </div>
    </div>
  );
}
