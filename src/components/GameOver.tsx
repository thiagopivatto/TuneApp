import { useEffect, useRef, useState } from 'react';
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
import { supabase } from '../lib/supabase';
import { fetchMatchBundle, submitThemeVote } from '../online/matchmaking';
import type { RealtimeChannel } from '@supabase/supabase-js';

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

  const [similar, setSimilar] = useState<Source[]>([]);
  const [rematchVotes, setRematchVotes] = useState<Record<string, boolean>>({});
  const [myRematchVote, setMyRematchVote] = useState(false);
  const [startingRematch, setStartingRematch] = useState(false);
  const [returningLobby, setReturningLobby] = useState(false);
  const rematchChannelRef = useRef<RealtimeChannel | null>(null);
  const isRematchHost = !onlineMeta?.hostActorKey || onlineMeta.hostActorKey === onlineMeta.selfActorKey;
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

  useEffect(() => {
    if (!onlineMeta || !supabase) return;
    void fetchMatchBundle(onlineMeta.matchId)
      .then((bundle) => {
        const votes = bundle.match?.themeVotes ?? {};
        const persisted: Record<string, boolean> = {};
        for (const [actorKey, choice] of Object.entries(votes)) {
          if (choice === 100) persisted[actorKey] = true;
          if (choice === 101) persisted[actorKey] = false;
        }
        if (Object.keys(persisted).length > 0) {
          setRematchVotes((prev) => ({ ...persisted, ...prev }));
          if (persisted[onlineMeta.selfActorKey] !== undefined) {
            setMyRematchVote(Boolean(persisted[onlineMeta.selfActorKey]));
          }
        }
      })
      .catch(() => undefined);
    const channel = supabase
      .channel(`match-lobby:${onlineMeta.matchId}`)
      .on('broadcast', { event: 'rematch_vote' }, ({ payload }) => {
        const vote = payload as { actorKey?: string; wantsRematch?: boolean };
        if (!vote.actorKey) return;
        setRematchVotes((prev) => ({ ...prev, [vote.actorKey!]: Boolean(vote.wantsRematch) }));
      })
      .on('broadcast', { event: 'rematch_start' }, () => {
        if (!isRematchHost) onPlayAgain();
      })
      .subscribe();
    rematchChannelRef.current = channel;
    return () => {
      rematchChannelRef.current = null;
      void supabase?.removeChannel(channel);
    };
    // onPlayAgain e recriado pelo pai; a assinatura depende da sala e do papel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineMeta?.matchId, isRematchHost]);

  const toggleRematchVote = async () => {
    if (!onlineMeta) return;
    const next = !myRematchVote;
    setMyRematchVote(next);
    setRematchVotes((prev) => ({ ...prev, [onlineMeta.selfActorKey]: next }));
    // Persistido (migration 010) para o admin ver mesmo se chegar depois;
    // broadcast continua como aviso imediato e fallback sem a migration.
    void submitThemeVote(onlineMeta.matchId, onlineMeta.selfActorKey, next ? 100 : 101);
    await rematchChannelRef.current?.send({
      type: 'broadcast',
      event: 'rematch_vote',
      payload: { actorKey: onlineMeta.selfActorKey, wantsRematch: next },
    });
  };

  const startRematch = async () => {
    if (!onRematch || startingRematch) return;
    setStartingRematch(true);
    await rematchChannelRef.current?.send({ type: 'broadcast', event: 'rematch_start', payload: {} });
    onRematch(summary.session.source);
  };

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

  const statCols = avgSeconds !== null ? 'grid-cols-3' : 'grid-cols-2';
  const visibleSimilar = similar.slice(0, 5);

  return (
    <div className="bento-screen h-full overflow-hidden">
      <Confetti burstKey={confettiKey} amount={multi ? 160 : 130} />

      <div className="mx-auto flex h-full w-full max-w-7xl flex-col gap-2 overflow-hidden px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-2.5 sm:px-5 sm:py-3">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="bento-topbar flex shrink-0 items-center justify-center gap-3 px-4 py-2 text-center"
        >
          <Mark size="sm" light />
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold leading-tight text-white text-outline sm:text-3xl">
              {celebrate ? '🏆 ' : ''}{headerTitle}
            </h1>
            <p className="truncate text-xs font-bold text-white/80 sm:text-sm">
              {summary.session.label} · {t(`mode_${settings.mode}` as TranslationKey)} ·{' '}
              {t(`diff_${settings.difficulty}` as TranslationKey)}
            </p>
          </div>
        </motion.div>

        {/* Painel principal: no celular tudo empilhado; no desktop duas colunas com lista completa e sem cortes. */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 max-lg:scroll-y lg:flex-row lg:overflow-hidden">
          <div className="flex min-w-0 shrink-0 flex-col gap-2 lg:w-[42%] lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            {onlineMeta ? (
              <>
                {onlineMeta.isRanked && onlineSelf && (
                  <RankProgressBanner player={onlineSelf} matchesPlayedAfter={onlineMeta.matchesPlayedAfter} />
                )}

                <div className="results-scroll-x bento-panel overflow-x-auto !p-2" data-testid="online-results-table">
                  <table className="w-full border-separate border-spacing-1 text-white" style={{ minWidth: `${Math.max(22, onlineMeta.players.length * 8.5)}rem` }}>
                    <thead>
                      <tr>
                        {onlineMeta.players.map((p) => {
                          const isChamp = p.placement === 1;
                          const isMe = p.actorKey === onlineMeta.selfActorKey;
                          return (
                            <th key={p.actorKey} scope="col" title={p.actorKey} className={`min-w-32 rounded-2xl border border-white/15 px-2 py-2 align-top ${onlineMeta.playlist === 'doubles_2v2' ? (p.team === 0 ? 'bg-candy-blue/35' : 'bg-candy-pink/35') : isMe ? 'bg-candy-yellow text-ink' : 'bg-white/10'}`}>
                              <span className="flex flex-col items-center gap-1">
                                <Avatar value={p.avatarUrl} size="sm" />
                                {p.userId && onInspectProfile ? (
                                  <button type="button" onClick={() => onInspectProfile(p.userId!)} className="max-w-28 truncate text-sm font-bold underline-offset-2 hover:underline">
                                    {p.displayName}
                                  </button>
                                ) : (
                                  <span className="max-w-28 truncate text-sm font-bold">{p.displayName}</span>
                                )}
                                <span className="flex items-center gap-1 text-xs font-bold opacity-80">
                                  #{p.placement ?? 1}
                                  {isChamp && <span role="img" aria-label={t('overWinner')}>👑</span>}
                                  {isMe && <Chip tone="grape">{t('overYou')}</Chip>}
                                </span>
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="text-center">
                      <tr>
                        {onlineMeta.players.map((p) => (
                          <td key={p.actorKey} className="rounded-xl bg-white/10 px-2 py-2 font-display text-2xl font-bold tabular-nums">{p.score}</td>
                        ))}
                      </tr>
                      <tr>
                        {onlineMeta.players.map((p) => (
                          <td key={p.actorKey} className="rounded-xl bg-white/5 px-2 py-1.5 text-xs font-bold text-white/85">
                            <span className="block">{p.correct}/{summary.totalQuestions}</span>
                            {p.fastestMs !== null && <span className="block">{(p.fastestMs / 1000).toFixed(1)}s</span>}
                            {onlineMeta.players.length > 2 && p.placement !== null && p.placement <= 3 && (
                              <span className="block">{['🥇', '🥈', '🥉'][p.placement - 1]}</span>
                            )}
                          </td>
                        ))}
                      </tr>
                      {onlineMeta.isRanked && (
                        <tr>
                          {onlineMeta.players.map((p) => (
                            <td key={p.actorKey} className="rounded-xl bg-white/5 px-2 py-1.5">
                              <span className="inline-flex justify-center"><RankEmblem tier={p.tierAfter ?? p.tierBefore} size="xs" /></span>
                            </td>
                          ))}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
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
                          {player.correct}/{summary.totalQuestions}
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

          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 lg:overflow-hidden">
          {/* Musicas da partida */}
          <Card tone="white" flush className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <h2 className="shrink-0 border-b border-ink/15 bg-grape-100 px-3 py-1.5 font-display text-sm font-bold sm:text-base">
              {t('songsPlayed')}
            </h2>
            <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-1.5 overflow-y-auto overflow-x-hidden p-2 scroll-y xl:grid-cols-2">
              {summary.history.map((round, index) => {
                const track = round.question.track;
                const info = summary.details[track.id];
                const album = info?.albumTitle ?? track.album.title;
                return (
                  <li key={`${round.question.id}-${index}`} className="flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-ink/10 bg-grape-50 px-2 py-1.5">
                    <img
                      src={track.album.cover}
                      alt=""
                      className="h-9 w-9 shrink-0 rounded-md border border-ink/20 object-cover bg-grape-100"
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
                    <span className="flex max-w-[45%] shrink flex-wrap items-center justify-end gap-0.5 sm:gap-1">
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

        <div className="bento-action-deck grid shrink-0 grid-cols-3 gap-1.5 p-1.5 sm:gap-2 sm:p-2">
          {onlineMeta && onRematch && (
            <div className="col-span-3 flex flex-col gap-2">
              {isRematchHost ? (
                <>
                  <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 text-white">
                    <p className="text-xs font-bold uppercase tracking-wide text-white/70">{t('rematchVotesTitle')}</p>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {onlineMeta.players
                        .filter((player) => player.actorKey !== onlineMeta.selfActorKey)
                        .map((player) => {
                          const voted = Boolean(rematchVotes[player.actorKey]);
                          return (
                            <li key={player.actorKey} className={`rounded-full px-2.5 py-1 text-xs font-bold ${voted ? 'bg-candy-green text-ink' : 'bg-white/10 text-white/75'}`}>
                              {voted ? '✓' : '…'} {player.displayName} · {voted ? t('rematchVoted') : t('rematchWaitingVote')}
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                  <Button variant="pink" size="md" disabled={startingRematch} onClick={() => void startRematch()}>
                    {startingRematch ? '...' : `${t('rematchStart')} · ${t('rematchCurrent')}`}
                  </Button>
                </>
              ) : (
                <Button
                  variant={myRematchVote ? 'green' : 'pink'}
                  size="md"
                  aria-pressed={myRematchVote}
                  onClick={() => void toggleRematchVote()}
                >
                  {myRematchVote ? `✓ ${t('rematchVoted')}` : t('rematchVote')}
                </Button>
              )}
            </div>
          )}
          <Button
            variant="primary"
            size="md"
            disabled={returningLobby}
            onClick={() => {
              setReturningLobby(true);
              onPlayAgain();
            }}
            className="col-span-3 sm:min-h-[3.25rem] sm:text-lg"
          >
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
