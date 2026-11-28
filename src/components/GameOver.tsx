import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { GameSummary } from '../game/summary';
import { Source } from '../types/game';
import { relatedArtists } from '../services/music';
import { GameRecordResult } from '../storage/progress';
import { ACHIEVEMENTS } from '../game/achievements';
import { useCountUp } from '../game/useCountUp';
import { formatMsShort } from '../game/time';
import { useLanguage } from '../context/LanguageContext';
import { useVolume } from '../context/VolumeContext';
import { playFinishSound } from '../utils/sound';
import Confetti from './game/Confetti';
import RankEmblem from './rank/RankEmblem';
import RankProgressBanner from './rank/RankProgressBanner';
import { Avatar, Button, Card, Chip, StatTile } from './ui';
import type { TranslationKey } from '../i18n/translations';

interface Props {
  summary: GameSummary;
  record: GameRecordResult;
  onPlayAgain: () => void;
  /** Começa outra partida com um artista parecido. */
  onPlaySource?: (source: Source) => void;
  onBackToHome: () => void;
  onInspectProfile?: (userId: string) => void;
  /** Quando informado, mostra o botao que abre o historico detalhado da partida. */
  onViewDetails?: () => void;
}

/** Avatares dos jogadores locais (versus no mesmo aparelho). */
const LOCAL_AVATARS = ['🦊', '🐼'];

export default function GameOver({
  summary,
  record,
  onPlayAgain,
  onPlaySource,
  onBackToHome,
  onInspectProfile,
  onViewDetails,
}: Props) {
  const { t } = useLanguage();
  const { volume, isMuted } = useVolume();
  const reduceMotion = useReducedMotion();
  const { settings } = summary.session;
  const onlineMeta = summary.online;
  const multi = Boolean(onlineMeta) || settings.multiplayer !== 'solo';
  const survival = settings.mode === 'survival';

  const solo = summary.players[0];
  const accuracy = solo.answered > 0 ? Math.round((solo.correct / solo.answered) * 100) : 0;

  // Tempo medio de resposta do jogador (ignora tempo esgotado); null quando nao ha dados.
  const timed = summary.history
    .flatMap((round) => round.answers)
    .filter((answer) => answer.playerId === solo.id && !answer.timedOut);
  const avgSeconds =
    timed.length > 0 ? (timed.reduce((sum, answer) => sum + answer.elapsedMs, 0) / timed.length / 1000).toFixed(1) : null;

  const onlineSelf = onlineMeta?.players.find((p) => p.actorKey === onlineMeta.selfActorKey);
  const onlineWinner = onlineMeta?.players.find((p) => p.placement === 1);
  const celebrate = onlineMeta
    ? onlineSelf?.placement === 1
    : multi
      ? summary.winnerId !== null
      : record.newRecord || accuracy >= 70;

  const displayScore = useCountUp(solo.score, 1200, !reduceMotion);
  const [confettiKey, setConfettiKey] = useState(0);

  useEffect(() => {
    playFinishSound(volume, isMuted, Boolean(celebrate));
    if (celebrate) setConfettiKey(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const highlights = useMemo(() => {
    const flat = summary.history.flatMap((round) =>
      round.answers.map((answer) => ({ answer, track: round.question.track }))
    );
    const fastest = flat
      .filter((item) => item.answer.correct && !item.answer.timedOut)
      .sort((a, b) => a.answer.elapsedMs - b.answer.elapsedMs)[0];
    const missed = flat.find((item) => !item.answer.correct);
    const bestCombo = Math.max(0, ...summary.players.map((player) => player.bestCombo));
    return { fastest, missed, bestCombo };
  }, [summary]);

  const [similar, setSimilar] = useState<Source[]>([]);
  useEffect(() => {
    const counts = new Map<string, { id: string; n: number }>();
    for (const round of summary.history) {
      const artist = round.question.track.artist;
      const current = counts.get(artist.id) ?? { id: artist.id, n: 0 };
      current.n += 1;
      counts.set(artist.id, current);
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n)[0];
    if (!top || !onPlaySource) return;
    let cancel = false;
    void relatedArtists(top.id).then((list) => {
      if (!cancel) setSimilar(list);
    });
    return () => {
      cancel = true;
    };
    // onPlaySource muda de identidade a cada render; a busca depende só da partida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary]);

  const winner = summary.winnerId !== null ? summary.players[summary.winnerId] : null;
  const newAchievements = record.newAchievements
    .map((id) => ({ id, def: ACHIEVEMENTS.find((a) => a.id === id) }))
    .filter((item) => item.def);

  const headerTitle = onlineMeta
    ? onlineSelf?.placement === 1
      ? t('victoryBanner')
      : onlineWinner
        ? t('winnerIs', { name: onlineWinner.displayName })
        : t('gameOver')
    : multi
      ? winner
        ? t('winnerIs', { name: winner.name })
        : t('tie')
      : t('gameOver');

  const statCols = avgSeconds !== null ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3';

  return (
    <div className="h-full">
      <Confetti burstKey={confettiKey} amount={multi ? 160 : 130} />

      <div className="h-full max-w-5xl mx-auto flex flex-col gap-3 px-3 py-3 sm:px-5">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="shrink-0 text-center"
        >
          <div aria-hidden="true" className="text-3xl leading-none mb-1">
            {celebrate ? '🏆' : '🎵'}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-white text-outline">
            {headerTitle}
          </h1>
          <p className="text-sm font-bold text-white/90 truncate">
            {summary.session.label} · {t(`mode_${settings.mode}` as TranslationKey)} ·{' '}
            {t(`diff_${settings.difficulty}` as TranslationKey)}
          </p>
        </motion.div>

        {(highlights.fastest || highlights.missed || highlights.bestCombo > 0) && (
          <div className="grid shrink-0 grid-cols-3 gap-2">
            {highlights.fastest && (
              <Card tone="yellow" className="!p-2">
                <div className="text-xs font-bold uppercase tracking-wide opacity-70">{t('overHighlightFast')}</div>
                <div className="truncate font-display text-sm font-bold">{highlights.fastest.track.title}</div>
                <div className="text-xs font-semibold tabular-nums">{(highlights.fastest.answer.elapsedMs / 1000).toFixed(1)}s</div>
              </Card>
            )}
            {highlights.bestCombo > 0 && (
              <Card tone="pink" className="!p-2">
                <div className="text-xs font-bold uppercase tracking-wide opacity-80">{t('overHighlightCombo')}</div>
                <div className="font-display text-2xl font-bold leading-none">🔥 {highlights.bestCombo}</div>
              </Card>
            )}
            {highlights.missed && (
              <Card tone="white" className="!p-2">
                <div className="text-xs font-bold uppercase tracking-wide opacity-70">{t('overHighlightMiss')}</div>
                <div className="truncate font-display text-sm font-bold">{highlights.missed.track.title}</div>
                <div className="truncate text-xs font-semibold opacity-70">{highlights.missed.track.artist.name}</div>
              </Card>
            )}
          </div>
        )}

        {/* Painel unico rolavel: no celular tudo empilhado; no desktop duas colunas independentes. */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 scroll-y lg:overflow-hidden">
          <div className="shrink-0 lg:shrink lg:w-5/12 flex flex-col gap-3 lg:min-h-0 lg:scroll-y lg:pr-1">
            {onlineMeta ? (
              <>
                {onlineMeta.isRanked && onlineSelf && (
                  <RankProgressBanner player={onlineSelf} matchesPlayedAfter={onlineMeta.matchesPlayedAfter} />
                )}

                <ul className="flex flex-col gap-2">
                  {onlineMeta.players.slice(0, 6).map((p) => {
                    const isChamp = p.placement === 1;
                    const isMe = p.actorKey === onlineMeta.selfActorKey;
                    const tone =
                      onlineMeta.playlist === 'doubles_2v2' ? (p.team === 0 ? 'blue' : 'pink') : isMe ? 'yellow' : 'white';
                    return (
                      <li key={p.actorKey}>
                        <Card tone={tone} className="flex items-center gap-2 !p-2 min-h-[3.25rem] shadow-pop-sm">
                          <span className="w-7 shrink-0 text-center font-display text-lg font-bold">
                            #{p.placement ?? 1}
                          </span>
                          <Avatar value={p.avatarUrl} size="sm" />
                          <div className="min-w-0 flex-1 leading-tight">
                            <div className="flex items-center gap-1 min-w-0">
                              {p.userId && onInspectProfile ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectProfile(p.userId!)}
                                  className="min-w-0 truncate py-1.5 -my-1.5 text-left text-sm font-bold underline-offset-2 hover:underline"
                                >
                                  {p.displayName}
                                </button>
                              ) : (
                                <span className="min-w-0 truncate text-sm font-bold">{p.displayName}</span>
                              )}
                              {isChamp && (
                                <span role="img" aria-label={t('overWinner')} className="shrink-0">
                                  👑
                                </span>
                              )}
                              {isMe && <Chip tone="grape">{t('overYou')}</Chip>}
                            </div>
                            <div className="text-xs font-semibold opacity-70">
                              {p.correct}/{summary.totalQuestions} · 🔥 {p.bestCombo}
                            </div>
                          </div>
                          {onlineMeta.isRanked && <RankEmblem tier={p.tierAfter ?? p.tierBefore} size="xs" />}
                          <span className="font-display text-xl font-bold tabular-nums">{p.score}</span>
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : !multi ? (
              <>
                <motion.div
                  initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                >
                  <Card tone="white" className="text-center">
                    <div className="text-xs font-bold uppercase tracking-wide opacity-70">{t('finalScore')}</div>
                    <div className="font-display text-6xl sm:text-7xl font-bold leading-none tabular-nums my-2">
                      {displayScore}
                    </div>

                    <div className="flex flex-wrap justify-center gap-1.5">
                      {record.newRecord && <Chip tone="yellow">🏆 {t('newRecord')}</Chip>}
                      {record.rank !== null && <Chip tone="blue">{t('rankPosition', { n: record.rank })}</Chip>}
                      {summary.perfect && <Chip tone="green">💎 {t('perfectBonus', { n: summary.perfectBonus })}</Chip>}
                      {record.levelAfter > record.levelBefore && (
                        <Chip tone="pink">⭐ {t('levelUp', { n: record.levelAfter })}</Chip>
                      )}
                    </div>
                    {!record.newRecord && record.previousBest > 0 && (
                      <p className="text-sm font-semibold opacity-70 mt-2">
                        {t('personalBest')}: {record.previousBest}
                      </p>
                    )}
                  </Card>
                </motion.div>

                <div className={`grid ${statCols} gap-2`}>
                  <StatTile
                    tone="green"
                    label={survival ? t('songsSurvived') : t('correct')}
                    value={`${solo.correct}/${summary.totalQuestions}`}
                  />
                  <StatTile tone="blue" label={t('accuracy')} value={`${accuracy}%`} />
                  <StatTile tone="yellow" label={t('bestCombo')} icon="🔥" value={solo.bestCombo} />
                  {avgSeconds !== null && <StatTile tone="pink" label={t('overAvgTime')} value={`${avgSeconds}s`} />}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {summary.players.map((player) => {
                  const isWinner = summary.winnerId === player.id;
                  return (
                    <motion.div
                      key={player.id}
                      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: player.id * 0.12 }}
                    >
                      <Card tone={isWinner ? 'yellow' : 'white'} className="relative text-center !p-3">
                        {isWinner && (
                          <div role="img" aria-label={t('overWinner')} className="absolute -top-3 left-1/2 -translate-x-1/2 text-2xl leading-none">
                            👑
                          </div>
                        )}
                        <Avatar value={LOCAL_AVATARS[player.id % 2]} size="md" className="mb-1" />
                        <div className="font-display text-lg font-bold truncate">{player.name}</div>
                        <div className="font-display text-4xl font-bold leading-none tabular-nums">{player.score}</div>
                        <div className="text-xs font-bold opacity-70 mt-1">
                          {player.correct}/{summary.totalQuestions} · 🔥 {player.bestCombo}
                        </div>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {newAchievements.length > 0 && (
              <Card tone="yellow" className="!p-3">
                <div className="font-display text-base font-bold mb-2">{t('achievementUnlocked')}</div>
                <div className="flex flex-wrap gap-2">
                  {newAchievements.map(({ id, def }, index) => (
                    <motion.div
                      key={id}
                      initial={reduceMotion ? false : { opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.4 + index * 0.15 }}
                    >
                      <Chip tone="white" title={t(`ach_${id}_desc` as TranslationKey)} className="!text-sm !px-3 !py-1">
                        <span aria-hidden="true">{def?.icon ?? '🏅'}</span>
                        {t(`ach_${id}` as TranslationKey)}
                      </Chip>
                    </motion.div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Musicas da partida */}
          <Card tone="white" flush className="shrink-0 lg:shrink lg:flex-1 lg:min-h-0 flex flex-col overflow-hidden">
            <h2 className="shrink-0 px-3 py-2 font-display text-lg font-bold bg-grape-100 border-b-[3px] border-ink">
              {t('songsPlayed')}
            </h2>
            <ul className="max-h-[45vh] min-h-0 flex-1 scroll-y divide-y-2 divide-grape-100 lg:max-h-none">
              {summary.history.map((round, index) => {
                const track = round.question.track;
                const info = summary.details[track.id];
                const album = info?.albumTitle ?? track.album.title;
                return (
                  <li key={`${round.question.id}-${index}`} className="flex items-center gap-2.5 px-3 py-2">
                    <img
                      src={track.album.cover}
                      alt=""
                      className="w-11 h-11 shrink-0 rounded-xl border-2 border-ink object-cover bg-grape-100"
                      loading="lazy"
                    />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="text-sm font-bold truncate">{track.title}</div>
                      <div className="text-xs font-semibold opacity-70 truncate">{track.artist.name}</div>
                      <div className="text-xs opacity-60 truncate">
                        {album}
                        {info?.year ? ` · ${info.year}` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-xs leading-tight">
                      {round.answers.slice(0, 2).map((answer) => {
                        const player = summary.players[answer.playerId];
                        return (
                          <span key={answer.playerId} className="inline-flex items-center gap-1">
                            {multi && player && <span className="font-semibold opacity-70">{player.name}:</span>}
                            {answer.correct ? (
                              <Chip tone="green">
                                ✓ {t('overHit')} +{answer.points}
                              </Chip>
                            ) : answer.timedOut ? (
                              <Chip tone="orange">⏰ {t('timeUp')}</Chip>
                            ) : (
                              <Chip tone="pink">✗ {t('missed')}</Chip>
                            )}
                            {!answer.timedOut && (
                              <span className="font-semibold opacity-60">{formatMsShort(answer.elapsedMs)}s</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {similar.length > 0 && onPlaySource && (
            <div className="flex shrink-0 flex-col gap-1.5">
              <p className="text-xs font-bold text-white">{t('overSimilar')}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {similar.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => onPlaySource(source)}
                    className="flex w-24 shrink-0 flex-col gap-1 rounded-2xl border-[3px] border-ink bg-white p-1 text-ink shadow-pop-sm"
                  >
                    <span className="relative mx-auto h-14 w-14 overflow-hidden rounded-xl border-2 border-ink bg-grape-100">
                      {source.image ? (
                        <img src={source.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span aria-hidden="true" className="flex h-full items-center justify-center text-2xl">
                          {source.emoji ?? '🎤'}
                        </span>
                      )}
                    </span>
                    <span className="line-clamp-2 text-center text-[0.7rem] font-bold leading-tight">{source.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 rounded-2xl bg-grape-900/95 p-2">
          <Button
            variant="primary"
            size="lg"
            onClick={onPlayAgain}
            className={onViewDetails ? 'col-span-2' : ''}
          >
            {onlineMeta ? t('findNextMatch') : t('playAgain')}
          </Button>
          {onViewDetails && (
            <Button variant="blue" size="md" onClick={onViewDetails} className="text-sm leading-tight">
              {t('overViewDetails')}
            </Button>
          )}
          <Button variant="light" size="md" onClick={onBackToHome}>
            {t('backToHome')}
          </Button>
        </div>
      </div>
    </div>
  );
}
