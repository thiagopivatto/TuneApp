import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Question, TrackDetails } from '../../types/game';
import { LastResult, PlayerState, RoundAnswer } from '../../game/gameReducer';
import { useLanguage } from '../../context/LanguageContext';
import Card from '../ui/Card';
import Chip from '../ui/Chip';

interface Props {
  question: Question;
  details: TrackDetails | undefined;
  result: LastResult | null;
  answers: RoundAnswer[];
  players: PlayerState[];
  /** Mais de um jogador: lista o resultado de cada um em etiquetas. */
  multi: boolean;
  /** Duelo: nao ha um unico resultado, entao o selo de acerto/erro some. */
  duel: boolean;
  /** Ultima rodada: o texto indica "ver resultado" em vez de "proxima". */
  isLast: boolean;
  /** Duracao da revelacao (ms): a barrinha de progresso esvazia neste tempo. */
  durationMs: number;
  roundKey: string;
  /** Local: Enter/Espaco pulam a espera (mostra a dica da tecla). */
  skippable?: boolean;
  /** Curtida ja registrada para esta faixa. */
  trackVote?: 'like' | 'dislike' | null;
  onTrackVote?: (vote: 'like' | 'dislike') => void;
}

/**
 * Faixa compacta de revelacao (a capa fica nitida logo acima): titulo - artista, album e ano,
 * resultado do jogador (acertou/errou/tempo esgotado + pontos + combo) e barrinha "proxima em Ns".
 */
export default function RevealCard({
  question,
  details,
  result,
  answers,
  players,
  multi,
  duel,
  isLast,
  durationMs,
  roundKey,
  skippable = false,
  trackVote = null,
  onTrackVote,
}: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const { track } = question;
  const [left, setLeft] = useState(durationMs);

  // Contagem regressiva da revelacao (reinicia a cada rodada).
  useEffect(() => {
    const startedAt = Date.now();
    setLeft(durationMs);
    const id = setInterval(() => setLeft(Math.max(0, durationMs - (Date.now() - startedAt))), 100);
    return () => clearInterval(id);
  }, [durationMs, roundKey]);

  const albumTitle = details?.albumTitle || track.album.title;
  const year = details?.year;
  const seconds = Math.max(1, Math.ceil(left / 1000));
  const nextLabel = isLast ? t('gameResultsIn', { n: seconds }) : t('gameNextIn', { n: seconds });

  let badge = '✓';
  let badgeColor = 'bg-candy-green text-ink';
  let resultLabel = t('gameResultCorrect');
  if (result && !result.correct) {
    badge = result.timedOut ? '⏰' : '✗';
    badgeColor = result.timedOut ? 'bg-candy-orange text-ink' : 'bg-candy-red text-white';
    resultLabel = result.timedOut ? t('timeUp') : t('gameResultWrong');
  }

  return (
    <motion.div
      key={`reveal-${roundKey}`}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2 }}
      className="h-full"
    >
      <Card tone="white" flush className="h-full min-w-0 px-3 py-2 flex flex-col justify-center gap-1">
        <div className="flex items-center gap-2 min-w-0">
          {!duel && result && (
            <span
              role="img"
              aria-label={resultLabel}
              className={`shrink-0 w-10 h-10 flex items-center justify-center rounded-full border-[3px] border-ink font-display text-xl font-bold leading-none ${badgeColor}`}
            >
              {badge}
            </span>
          )}

          <div className="flex-1 min-w-0 leading-tight">
            <div className="font-display text-lg font-bold truncate" title={`${track.title} - ${track.artist.name}`}>
              {track.title}
            </div>
            <div className="text-sm font-bold text-grape-800 truncate">{track.artist.name}</div>
            <div className="text-sm font-semibold text-grape-700 truncate">
              {albumTitle}
              {year ? ` · ${year}` : ''}
            </div>
          </div>

          {multi ? (
            <ul className="shrink min-w-0 max-w-[45%] max-h-[2.75rem] overflow-hidden flex flex-wrap justify-end gap-1">
              {answers.map((answer) => (
                <li key={answer.playerId} className="min-w-0">
                  <Chip tone={answer.playerId % 2 === 0 ? 'pink' : 'blue'} className="max-w-full">
                    <span className="truncate">{players[answer.playerId].name}</span>
                    <span className="shrink-0 tabular-nums">
                      {answer.correct ? `✓ +${answer.points}` : answer.timedOut ? '⏰' : '✗'}
                    </span>
                  </Chip>
                </li>
              ))}
            </ul>
          ) : (
            result && (
              <div className="shrink-0 flex flex-col items-end gap-0.5 leading-none">
                {result.correct && (
                  <span className="px-2.5 py-0.5 rounded-full border-[3px] border-ink bg-candy-green font-display text-lg font-bold tabular-nums">
                    +{result.points}
                  </span>
                )}
                {(result.combo >= 2 || result.multiplier > 1) && (
                  <span className="text-xs font-bold tabular-nums">
                    {result.combo >= 2 && `🔥 ${result.combo}`}
                    {result.combo >= 2 && result.multiplier > 1 && ' · '}
                    {result.multiplier > 1 && `x${result.multiplier}`}
                  </span>
                )}
              </div>
            )
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-bold text-grape-800">
          <span className="shrink-0 tabular-nums">{nextLabel}</span>
          <div aria-hidden="true" className="flex-1 h-1.5 rounded-full bg-grape-100 overflow-hidden">
            <div
              data-testid="reveal-progress"
              className="h-full rounded-full bg-candy-pink"
              style={{ width: `${(left * 100) / Math.max(1, durationMs)}%` }}
            />
          </div>
          {skippable && (
            <kbd aria-hidden="true" className="px-1.5 rounded-md border-2 border-ink bg-white text-ink max-sm:hidden">
              ↵
            </kbd>
          )}
          {onTrackVote && (
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                aria-label={t('gameLike')}
                aria-pressed={trackVote === 'like'}
                onClick={() => onTrackVote('like')}
                className={`h-7 min-w-7 rounded-full border-2 border-ink px-1.5 text-sm leading-none ${
                  trackVote === 'like' ? 'bg-candy-green' : 'bg-white'
                }`}
              >
                <span aria-hidden="true">👍</span>
              </button>
              <button
                type="button"
                aria-label={t('gameDislike')}
                aria-pressed={trackVote === 'dislike'}
                onClick={() => onTrackVote('dislike')}
                className={`h-7 min-w-7 rounded-full border-2 border-ink px-1.5 text-sm leading-none ${
                  trackVote === 'dislike' ? 'bg-candy-red text-white' : 'bg-white'
                }`}
              >
                <span aria-hidden="true">👎</span>
              </button>
            </span>
          )}
        </div>
      </Card>
    </motion.div>
  );
}
