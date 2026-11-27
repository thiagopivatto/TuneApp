import { motion, useReducedMotion } from 'framer-motion';
import { Question, TrackDetails } from '../../types/game';
import { LastResult, PlayerState, RoundAnswer } from '../../game/gameReducer';
import { useCountUp, useTypewriter } from '../../game/useCountUp';
import { formatMsShort } from '../../game/time';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  question: Question;
  details: TrackDetails | undefined;
  result: LastResult | null;
  answers: RoundAnswer[];
  players: PlayerState[];
  multi: boolean;
  duel: boolean;
  nextLabel: string;
  durationMs: number;
  roundKey: string;
  onNext: () => void;
}

export default function RevealCard({
  question,
  details,
  result,
  answers,
  players,
  multi,
  duel,
  nextLabel,
  durationMs,
  roundKey,
  onNext,
}: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const { track } = question;

  const title = useTypewriter(track.title, !reduceMotion);
  const points = useCountUp(result?.correct ? result.points : 0, 800, !reduceMotion);
  const albumTitle = details?.albumTitle || track.album.title;
  const cover = details?.albumCover || track.album.cover;
  const year = details?.year;

  const shownAnswer = answers.find((a) => a.correct) ?? answers[answers.length - 1];

  const row = (icon: string, label: string, value: string) => (
    <div className="flex items-baseline gap-2 min-w-0">
      <span aria-hidden="true" className="shrink-0">
        {icon}
      </span>
      <span className="text-xs text-[#ffffff70] shrink-0">{label}</span>
      <span className="font-semibold text-white truncate">{value}</span>
    </div>
  );

  return (
    <motion.div
      key={`reveal-${roundKey}`}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="h-full min-h-0 flex flex-col gap-2 p-3 rounded-2xl bg-[#0b1020]/85 border border-[#ffffff18] backdrop-blur-md overflow-hidden"
    >
      <div className="flex-1 min-h-0 flex flex-row lg:flex-col gap-[clamp(0.6rem,1.6vh,1.2rem)] items-center lg:items-stretch">
        <div
          className="h-full max-h-[11rem] aspect-square shrink-0 min-w-0 lg:h-auto lg:max-h-none lg:aspect-auto lg:flex-1 lg:min-h-0 lg:w-full flex justify-center"
          style={{ perspective: '900px' }}
        >
          <motion.img
            src={cover}
            alt={albumTitle}
            initial={reduceMotion ? false : { rotateY: -100, filter: 'blur(14px)' }}
            animate={{ rotateY: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="h-full max-w-full aspect-square object-cover rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.6)]"
          />
        </div>

        <div className="min-w-0 flex-1 lg:flex-none flex flex-col justify-center gap-1 text-sm">
          {!duel && result && (
            <div className={`text-base font-extrabold ${result.correct ? 'text-[#6dff9c]' : 'text-[#ff8a8a]'}`}>
              {t(result.reaction)}
            </div>
          )}

          <div className="text-[clamp(1.1rem,3.2vh,1.8rem)] font-extrabold leading-tight text-white break-words min-h-[1.2em]">
            {title}
            {title.length < track.title.length && <span className="caret" />}
          </div>

          {row('🎤', t('artist'), track.artist.name)}
          {row('💿', t('album'), albumTitle)}
          {row('📅', t('releaseYear'), year ? String(year) : '—')}

          {shownAnswer && !multi && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[#ffd166]">
              {result?.correct && (
                <span className="font-bold tabular-nums">
                  +{points} {t('points')}
                  {result.multiplier > 1 && ` · x${result.multiplier}`}
                </span>
              )}
              {!shownAnswer.timedOut && (
                <span className="text-xs text-[#ffffffb0] tabular-nums">
                  ⏱ {t('answeredIn')} {formatMsShort(shownAnswer.elapsedMs)}s
                </span>
              )}
            </div>
          )}

          {multi && (
            <ul className="mt-1 space-y-0.5 text-xs">
              {answers.map((answer) => (
                <li key={answer.playerId} className="flex gap-2 text-[#ffffffd0] tabular-nums">
                  <span className="font-semibold">{players[answer.playerId].name}</span>
                  <span className={answer.correct ? 'text-[#6dff9c]' : 'text-[#ff8a8a]'}>
                    {answer.correct ? `✓ +${answer.points}` : answer.timedOut ? t('timeUp') : '✗'}
                  </span>
                  {!answer.timedOut && <span className="text-[#ffffff80]">{formatMsShort(answer.elapsedMs)}s</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="shrink-0 flex items-center gap-3">
        <button
          type="button"
          onClick={onNext}
          className="px-5 h-[2.3rem] rounded-xl font-bold text-sm bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729] active:scale-95 transition-transform"
        >
          {nextLabel} ↵
        </button>
        <div className="flex-1 h-1 rounded-full bg-[#ffffff12] overflow-hidden">
          <motion.div
            initial={{ width: '100%' }}
            animate={{ width: '0%' }}
            transition={{ duration: durationMs / 1000, ease: 'linear' }}
            className="h-full bg-[#4ff4f9]"
          />
        </div>
      </div>
    </motion.div>
  );
}
