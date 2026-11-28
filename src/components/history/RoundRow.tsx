import { useLanguage } from '../../context/LanguageContext';
import type { HistoryRound } from '../../types/history';
import { Chip } from '../ui';
import { formatMsShort } from '../../game/time';
import { formatNumber, signed } from './format';

/** Percentual (0..100) do tempo limite usado na rodada. */
export function timeUsedPercent(elapsedMs: number, limitMs: number): number {
  if (limitMs <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((elapsedMs / limitMs) * 100)));
}

/** Uma musica da partida: capa, dados, acerto/erro, respostas, tempo e pontos. */
export default function RoundRow({ round }: { round: HistoryRound }) {
  const { t, language } = useLanguage();

  const status = round.correct
    ? { tone: 'green' as const, label: t('histBadgeCorrect') }
    : round.timedOut
      ? { tone: 'orange' as const, label: t('histBadgeTimeout') }
      : { tone: 'pink' as const, label: t('histBadgeWrong') };

  const meta = [round.artist, round.album, round.year].filter(Boolean).join(' · ');
  const pct = timeUsedPercent(round.elapsedMs, round.limitMs);

  return (
    <li className="rounded-3xl border-[3px] border-ink bg-paper text-ink shadow-pop-sm p-3 flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="shrink-0 w-7 h-7 rounded-full border-2 border-ink bg-white font-display text-sm font-bold flex items-center justify-center"
        >
          {round.index + 1}
        </span>
        {round.cover ? (
          <img
            src={round.cover}
            alt=""
            loading="lazy"
            className="shrink-0 w-14 h-14 rounded-xl border-[3px] border-ink object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="shrink-0 w-14 h-14 rounded-xl border-[3px] border-ink bg-grape-100 flex items-center justify-center text-2xl"
          >
            🎵
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-bold leading-tight truncate">{round.title}</p>
          <p className="text-xs font-semibold opacity-70 truncate">{meta}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <Chip tone={status.tone}>{status.label}</Chip>
            {round.multiplier > 1 && <Chip tone="yellow">x{formatNumber(round.multiplier, language)}</Chip>}
          </div>
        </div>
        <p className="shrink-0 font-display text-xl font-bold tabular-nums">
          {signed(round.points)}
        </p>
      </div>

      {!round.correct && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide opacity-60">{t('histYourAnswer')}</dt>
            <dd className="font-semibold text-candy-red break-words">{round.answer ?? t('histNoAnswer')}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide opacity-60">{t('histRightAnswer')}</dt>
            <dd className="font-semibold break-words">{round.correctAnswer}</dd>
          </div>
        </dl>
      )}

      <div>
        <p className="text-xs font-bold opacity-70">
          {t('histTimeOf', { time: formatMsShort(round.elapsedMs), limit: round.limitMs / 1000 })}
        </p>
        <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-grape-100 border-2 border-ink overflow-hidden">
          <div
            data-testid="time-bar"
            className={`h-full ${round.correct ? 'bg-candy-green' : 'bg-candy-pink'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {round.others && round.others.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wide opacity-60">{t('histOthers')}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {round.others.map((other, i) => (
              <li
                key={`${other.name}-${i}`}
                className="flex items-center gap-2 rounded-2xl bg-white border-2 border-ink px-2 py-1 text-sm"
              >
                <span className="font-bold truncate">{other.name}</span>
                <span className="min-w-0 flex-1 truncate opacity-80">{other.answer ?? t('histNoAnswer')}</span>
                <Chip tone={other.correct ? 'green' : 'pink'}>
                  {other.correct ? t('histBadgeCorrect') : t('histBadgeWrong')}
                </Chip>
                <span className="text-xs font-semibold tabular-nums opacity-70">
                  {formatMsShort(other.elapsedMs)}s
                </span>
                <span className="font-display font-bold tabular-nums">{signed(other.points)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
