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
import Mark from './brand/Mark';
import type { TranslationKey } from '../i18n/translations';
import { buildShareCard, renderShareImage, shareOrSaveImage } from '../game/shareImage';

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
  /** Revanche online: a fonte votada reabre a mesma sala. */
  onRematch?: (source: Source) => void;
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
  onRematch,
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
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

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
  const [voting, setVoting] = useState(false);
  const [picked, setPicked] = useState(0);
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

  /** Gera o cartão de estatísticas e abre o compartilhar do aparelho (ou baixa a imagem). */
  const shareStats = async () => {
    setSharing(true);
    setShareNote(null);
    try {
      const data = buildShareCard({
        summary,
        headline: headerTitle,
        t,
        footer: window.location.host || t('title'),
      });
      const blob = await renderShareImage(data);
      if (!blob) {
        setShareNote(t('shareImageError'));
        return;
      }
      const outcome = await shareOrSaveImage(blob, 'tuneapp-stats.png', t('shareImageText', { score: solo.score }));
      if (outcome === 'saved') setShareNote(t('shareImageSaved'));
    } catch {
      setShareNote(t('shareImageError'));
    } finally {
      setSharing(false);
    }
  };

  const statCols = avgSeconds !== null ? 'grid-cols-4' : 'grid-cols-3';
  const visibleSimilar = similar.slice(0, 5);

  return (
    <div className="h-full overflow-hidden">
      <Confetti burstKey={confettiKey} amount={multi ? 160 : 130} />

      <div className="mx-auto flex h-full max-w-5xl flex-col gap-1.5 overflow-hidden px-3 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:gap-2 sm:px-5 sm:py-2">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="shrink-0 text-center"
        >
          <div className="mb-1 flex items-center justify-center gap-2 max-sm:hidden">
            <Mark size="sm" light />
            <span aria-hidden="true" className="text-2xl leading-none">
              {celebrate ? '🏆' : '🎵'}
            </span>
          </div>
          <h1 className="font-display text-xl font-bold leading-tight text-white text-outline sm:text-3xl">
            {headerTitle}
          </h1>
          <p className="truncate text-xs font-bold text-white/90 sm:text-sm">
            {summary.session.label} · {t(`mode_${settings.mode}` as TranslationKey)} ·{' '}
            {t(`diff_${settings.difficulty}` as TranslationKey)}
          </p>
        </motion.div>

        {(highlights.fastest || highlights.missed || highlights.bestCombo > 0) && (
          <div className="grid shrink-0 grid-cols-3 gap-2 [@media(max-height:719px)]:hidden">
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
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 max-lg:scroll-y sm:gap-2 lg:flex-row lg:overflow-hidden">
          <div className="flex shrink-0 flex-col gap-1.5 sm:gap-2 lg:w-5/12 lg:min-h-0">
            {onlineMeta ? (
              <>
                {onlineMeta.isRanked && onlineSelf && (
                  <RankProgressBanner player={onlineSelf} matchesPlayedAfter={onlineMeta.matchesPlayedAfter} />
                )}

                <ul className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  {onlineMeta.players.slice(0, 6).map((p) => {
                    const isChamp = p.placement === 1;
                    const isMe = p.actorKey === onlineMeta.selfActorKey;
                    const tone =
                      onlineMeta.playlist === 'doubles_2v2' ? (p.team === 0 ? 'blue' : 'pink') : isMe ? 'yellow' : 'white';
                    return (
                      <li key={p.actorKey}>
                        <Card tone={tone} className="flex items-center gap-1.5 !p-1.5 min-h-[3rem] shadow-pop-sm sm:gap-2 sm:!p-2">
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
                            {p.fastestMs !== null && (
                              <div className="text-xs font-semibold tabular-nums">{(p.fastestMs / 1000).toFixed(1)}s</div>
                            )}
                            {onlineMeta.players.length > 2 && p.placement !== null && p.placement <= 3 && (
                              <div className="text-sm" aria-hidden="true">
                                {['🥇', '🥈', '🥉'][p.placement - 1]}
                              </div>
                            )}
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
                  <Card tone="white" className="text-center max-sm:!p-2">
                    <div className="text-xs font-bold uppercase tracking-wide opacity-70">{t('finalScore')}</div>
                    <div className="my-1 font-display text-5xl font-bold leading-none tabular-nums sm:my-2 sm:text-7xl">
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

                <div className={`grid ${statCols} gap-1.5 sm:gap-2`}>
                  <StatTile compact
                    tone="green"
                    label={survival ? t('songsSurvived') : t('correct')}
                    value={`${solo.correct}/${summary.totalQuestions}`}
                  />
                  <StatTile compact tone="blue" label={t('accuracy')} value={`${accuracy}%`} />
                  <StatTile compact tone="yellow" label={t('bestCombo')} icon="🔥" value={solo.bestCombo} />
                  {avgSeconds !== null && <StatTile compact tone="pink" label={t('overAvgTime')} value={`${avgSeconds}s`} />}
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

          <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* Musicas da partida */}
          <Card tone="white" flush className="flex shrink-0 flex-col overflow-hidden">
            <h2 className="shrink-0 border-b-[3px] border-ink bg-grape-100 px-3 py-0.5 font-display text-sm font-bold sm:py-1 sm:text-base">
              {t('songsPlayed')}
            </h2>
            <ul className="grid grid-cols-2 gap-1 p-1 sm:p-1.5">
              {summary.history.map((round, index) => {
                const track = round.question.track;
                const info = summary.details[track.id];
                const album = info?.albumTitle ?? track.album.title;
                return (
                  <li key={`${round.question.id}-${index}`} className="flex min-w-0 items-center gap-1.5 rounded-xl bg-grape-50 px-1 py-0.5 sm:px-1.5 sm:py-1">
                    <img
                      src={track.album.cover}
                      alt=""
                      className="h-7 w-7 shrink-0 rounded-md border border-ink object-cover bg-grape-100"
                      loading="lazy"
                    />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-xs font-bold">{track.title}</span>
                      <span className="block truncate text-[0.7rem] font-semibold opacity-70 sm:text-xs">{track.artist.name}</span>
                      <span className="block truncate text-xs opacity-60 max-sm:hidden">
                        {album}
                        {info?.year ? ` · ${info.year}` : ''}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center justify-end gap-0.5 sm:gap-1">
                      {round.answers.map((answer) => {
                        const player = summary.players[answer.playerId];
                        return (
                          <span key={answer.playerId} className="inline-flex items-center gap-1 text-xs">
                            {multi && player && <span className="font-semibold opacity-70 max-sm:hidden">{player.name}:</span>}
                            {answer.correct ? (
                              <Chip tone="green" title={t('overHit')}>
                                ✓<span className="max-sm:sr-only"> {t('overHit')} +{answer.points}</span>
                              </Chip>
                            ) : answer.timedOut ? (
                              <Chip tone="orange" title={t('timeUp')}>
                                ⏰<span className="max-sm:sr-only"> {t('timeUp')}</span>
                              </Chip>
                            ) : (
                              <Chip tone="pink" title={t('missed')}>
                                ✗<span className="max-sm:sr-only"> {t('missed')}</span>
                              </Chip>
                            )}
                            {!answer.timedOut && (
                              <span className="font-semibold opacity-60 max-sm:hidden">{formatMsShort(answer.elapsedMs)}s</span>
                            )}
                          </span>
                        );
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          {similar.length > 0 && onPlaySource && (
            <div className="grid w-full grid-cols-2 items-center gap-1.5 sm:flex sm:flex-wrap">
              <p className="col-span-2 shrink-0 text-xs font-bold text-white">{t('overSimilar')}</p>
              {visibleSimilar.map((source, index) => (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => onPlaySource(source)}
                  className={`flex w-full min-w-0 items-center gap-1 rounded-full border-2 border-ink bg-white py-0.5 pl-0.5 pr-2 text-xs font-bold text-ink sm:w-auto sm:max-w-[9rem] ${index >= 2 ? 'max-sm:hidden' : ''}`}
                >
                  {source.image ? (
                    <img
                      src={source.image}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-grape-100 text-xs">
                      {source.emoji ?? '🎤'}
                    </span>
                  )}
                  <span className="min-w-0 truncate">{source.name}</span>
                </button>
              ))}
            </div>
          )}
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-3 gap-1.5 rounded-2xl bg-grape-900/95 p-1.5 sm:gap-2 sm:p-2">
          {onlineMeta && onRematch && (
            <Button variant="pink" size="md" className="col-span-3" onClick={() => setVoting((open) => !open)}>
              {t('rematch')}
            </Button>
          )}
          {voting && onRematch && (
            <div className="col-span-3 grid grid-cols-2 gap-1.5">
              <p className="col-span-2 text-xs font-bold text-white">{t('rematchPick')}</p>
              {[
                { source: summary.session.source, label: t('rematchCurrent') },
                { source: { id: 'room', type: 'chart' as const, name: t('rematchRoom'), emoji: '📀' }, label: t('rematchRoom') },
                { source: { id: 'pop', type: 'genre' as const, name: 'Pop', emoji: '🎤' }, label: t('rematchGenre') },
                { source: { id: '0', type: 'chart' as const, name: t('rematchTrending'), emoji: '🔥' }, label: t('rematchTrending') },
              ].map((option, index) => (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={picked === index}
                  onClick={() => {
                    setPicked(index);
                    onRematch(option.source);
                  }}
                  className={`rounded-2xl border-[3px] border-ink px-2 py-1.5 text-sm font-bold text-ink ${
                    picked === index ? 'bg-candy-yellow' : 'bg-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
          <Button variant="primary" size="md" onClick={onPlayAgain} className="col-span-3 sm:min-h-[3.25rem] sm:text-lg">
            {onlineMeta ? t('backToLobby') : t('playAgain')}
          </Button>
          <Button
            variant="green"
            size="sm"
            disabled={sharing}
            onClick={() => void shareStats()}
            className="px-2 text-xs leading-tight sm:text-sm"
          >
            <span aria-hidden="true">📤</span> {sharing ? t('shareImageBusy') : t('shareImage')}
          </Button>
          {onViewDetails ? (
            <Button variant="blue" size="sm" onClick={onViewDetails} className="px-2 text-xs leading-tight sm:text-sm">
              {t('overViewDetails')}
            </Button>
          ) : (
            <span aria-hidden="true" />
          )}
          <Button variant="light" size="sm" onClick={onBackToHome} className="px-2 text-xs leading-tight sm:text-sm">
            {t('backToHome')}
          </Button>
          {shareNote && (
            <p role="status" className="col-span-3 text-center text-xs font-bold text-white">
              {shareNote}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
