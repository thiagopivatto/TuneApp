import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { GameSummary } from '../game/summary';
import { GameRecordResult } from '../storage/progress';
import { ACHIEVEMENTS } from '../game/achievements';
import { useCountUp } from '../game/useCountUp';
import { formatMsShort } from '../game/time';
import { useLanguage } from '../context/LanguageContext';
import { useVolume } from '../context/VolumeContext';
import { playFinishSound } from '../utils/sound';
import Confetti from './game/Confetti';
import PagedGrid from './home/PagedGrid';
import RankEmblem from './rank/RankEmblem';
import RankProgressBanner from './rank/RankProgressBanner';
import type { TranslationKey } from '../i18n/translations';

interface Props {
  summary: GameSummary;
  record: GameRecordResult;
  onPlayAgain: () => void;
  onBackToHome: () => void;
  onInspectProfile?: (userId: string) => void;
}

const PLAYER_COLORS = ['text-[#4ff4f9]', 'text-[#ff6fb5]'];
const chip = 'px-2.5 py-0.5 rounded-full text-xs font-semibold';

export default function GameOver({ summary, record, onPlayAgain, onBackToHome, onInspectProfile }: Props) {
  const { t } = useLanguage();
  const { volume, isMuted } = useVolume();
  const reduceMotion = useReducedMotion();
  const { settings } = summary.session;
  const onlineMeta = summary.online;
  const multi = Boolean(onlineMeta) || settings.multiplayer !== 'solo';
  const survival = settings.mode === 'survival';

  const solo = summary.players[0];
  const accuracy = solo.answered > 0 ? Math.round((solo.correct / solo.answered) * 100) : 0;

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

  return (
    <div className="h-full font-['Outfit']">
      <Confetti burstKey={confettiKey} amount={multi ? 160 : 130} />

      <div className="h-full max-w-[66rem] mx-auto flex flex-col gap-[clamp(0.4rem,1.2vh,0.9rem)] px-[clamp(0.6rem,2vw,1.5rem)] py-[clamp(0.5rem,1.5vh,1.2rem)]">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="shrink-0 text-center"
        >
          <h1 className="text-[clamp(1.4rem,4.2vh,2.4rem)] font-bold leading-tight bg-gradient-to-r from-[#4ff4f9] via-[#4facff] to-[#9c6fff] text-transparent bg-clip-text">
            {headerTitle}
          </h1>
          <p className="text-xs text-[#ffffff90] truncate">
            {summary.session.label} · {t(`mode_${settings.mode}` as TranslationKey)} ·{' '}
            {t(`diff_${settings.difficulty}` as TranslationKey)}
          </p>
        </motion.div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-[clamp(0.5rem,1.4vh,1rem)]">
          {/* Coluna esquerda: Resumo + Rank / Placar */}
          <div className="shrink-0 lg:w-[44%] flex flex-col gap-[clamp(0.35rem,1vh,0.75rem)] lg:justify-center min-h-0">
            {onlineMeta ? (
              <div className="flex flex-col gap-2 min-h-0">
                {onlineMeta.isRanked && onlineSelf && (
                  <RankProgressBanner
                    player={onlineSelf}
                    matchesPlayedAfter={onlineMeta.matchesPlayedAfter}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {onlineMeta.players.slice(0, 6).map((p) => {
                    const isChamp = p.placement === 1;
                    const isMe = p.actorKey === onlineMeta.selfActorKey;
                    const teamColor =
                      onlineMeta.playlist === 'doubles_2v2'
                        ? p.team === 0
                          ? 'border-[#38bdf8]'
                          : 'border-[#fb923c]'
                        : isChamp
                          ? 'border-[#ffd166]'
                          : 'border-[#ffffff18]';
                    return (
                      <div
                        key={p.actorKey}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${teamColor} ${
                          isMe ? 'bg-[#4ff4f915]' : 'bg-[#ffffff08]'
                        }`}
                      >
                        <span className="text-xs font-extrabold text-[#ffd166] w-5">
                          #{p.placement ?? 1}
                        </span>
                        {onlineMeta.isRanked ? (
                          <RankEmblem tier={p.tierAfter ?? p.tierBefore} size="xs" />
                        ) : (
                          <span className="text-base" aria-hidden="true">
                            {p.avatarUrl.startsWith('http') ? '🎧' : p.avatarUrl}
                          </span>
                        )}
                        <div className="min-w-0 flex-1 leading-tight">
                          {p.userId && onInspectProfile ? (
                            <button
                              type="button"
                              onClick={() => onInspectProfile(p.userId!)}
                              className="text-xs font-bold text-white hover:text-[#4ff4f9] truncate block text-left"
                            >
                              {p.displayName}
                            </button>
                          ) : (
                            <div className="text-xs font-bold text-white truncate">{p.displayName}</div>
                          )}
                          <div className="text-[0.65rem] text-[#ffffff80]">
                            {p.correct}/{summary.totalQuestions} · 🔥 {p.bestCombo}
                          </div>
                        </div>
                        <span className="text-sm font-extrabold text-white tabular-nums">{p.score}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : !multi ? (
              <motion.div
                initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="p-[clamp(0.5rem,1.6vh,1.2rem)] rounded-2xl bg-[#ffffff08] border border-[#ffffff15] text-center"
              >
                <div className="text-xs uppercase tracking-wide text-[#ffffff80]">{t('finalScore')}</div>
                <div className="text-[clamp(2.2rem,8vh,4.5rem)] leading-none font-extrabold text-white tabular-nums my-1">
                  {displayScore}
                </div>

                <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                  {record.newRecord && (
                    <span className={`${chip} bg-[#ffd166] text-[#0f1729] font-bold`}>🏆 {t('newRecord')}</span>
                  )}
                  {record.rank !== null && (
                    <span className={`${chip} bg-[#9c6fff40] border border-[#9c6fff] text-white`}>
                      {t('rankPosition', { n: record.rank })}
                    </span>
                  )}
                  {summary.perfect && (
                    <span className={`${chip} bg-[#6dff9c33] border border-[#6dff9c] text-[#6dff9c]`}>
                      💎 {t('perfectBonus', { n: summary.perfectBonus })}
                    </span>
                  )}
                  {record.levelAfter > record.levelBefore && (
                    <span className={`${chip} bg-[#4ff4f933] border border-[#4ff4f9] text-[#4ff4f9]`}>
                      ⭐ {t('levelUp', { n: record.levelAfter })}
                    </span>
                  )}
                </div>
                {!record.newRecord && record.previousBest > 0 && (
                  <p className="text-xs text-[#ffffff70] mt-1">
                    {t('personalBest')}: {record.previousBest}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 mt-[clamp(0.4rem,1.2vh,0.9rem)]">
                  <div className="p-1.5 rounded-xl bg-[#ffffff08]">
                    <div className="text-base font-bold text-white">
                      {solo.correct}/{summary.totalQuestions}
                    </div>
                    <div className="text-[0.65rem] text-[#ffffff80] leading-tight">
                      {survival ? t('songsSurvived') : t('correct')}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-[#ffffff08]">
                    <div className="text-base font-bold text-white">{accuracy}%</div>
                    <div className="text-[0.65rem] text-[#ffffff80] leading-tight">{t('accuracy')}</div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-[#ffffff08]">
                    <div className="text-base font-bold text-white">🔥 {solo.bestCombo}</div>
                    <div className="text-[0.65rem] text-[#ffffff80] leading-tight">{t('bestCombo')}</div>
                  </div>
                </div>
              </motion.div>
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
                      className={`p-[clamp(0.4rem,1.4vh,1rem)] rounded-2xl border-2 text-center ${
                        isWinner
                          ? 'bg-[#ffd16615] border-[#ffd166] shadow-[0_0_20px_rgba(255,209,102,0.3)]'
                          : 'bg-[#ffffff08] border-[#ffffff15]'
                      }`}
                    >
                      {isWinner && <div className="text-lg leading-none">👑</div>}
                      <div className={`font-bold truncate ${PLAYER_COLORS[player.id % 2]}`}>{player.name}</div>
                      <div className="text-[clamp(1.6rem,5vh,2.6rem)] leading-none font-extrabold text-white tabular-nums">
                        {player.score}
                      </div>
                      <div className="text-xs text-[#ffffff90] mt-1">
                        {player.correct}/{summary.totalQuestions} · 🔥 {player.bestCombo}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {newAchievements.length > 0 && (
              <div className="p-2 rounded-2xl bg-[#ffd16612] border border-[#ffd16660]">
                <div className="text-xs font-bold text-[#ffd166] mb-1">{t('achievementUnlocked')}</div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {newAchievements.map(({ id, def }, index) => (
                    <motion.div
                      key={id}
                      initial={reduceMotion ? false : { opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.4 + index * 0.15 }}
                      className="flex items-center gap-1.5 text-xs text-white"
                      title={t(`ach_${id}_desc` as TranslationKey)}
                    >
                      <span aria-hidden="true">{def?.icon ?? '🏅'}</span>
                      {t(`ach_${id}` as TranslationKey)}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Historico paginado */}
          <div className="flex-1 min-h-0 flex flex-col">
            <h2 className="shrink-0 text-sm font-semibold text-white mb-1">{t('songsPlayed')}</h2>
            <div className="flex-1 min-h-0">
              <PagedGrid
                items={summary.history.map((round, index) => ({ round, index }))}
                getKey={({ round, index }) => `${round.question.id}-${index}`}
                rowRem={4}
                maxCols={1}
                renderItem={({ round }) => {
                  const info = summary.details[round.question.track.id];
                  const album = info?.albumTitle ?? round.question.track.album.title;
                  return (
                    <div className="h-full flex items-center gap-2.5 px-2 rounded-xl bg-[#ffffff08] border border-[#ffffff10]">
                      <img
                        src={round.question.track.album.cover}
                        alt=""
                        className="w-[2.6rem] h-[2.6rem] rounded-lg object-cover flex-shrink-0"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="text-sm font-medium text-white truncate">{round.question.track.title}</div>
                        <div className="text-xs text-[#ffffffa0] truncate">{round.question.track.artist.name}</div>
                        <div className="text-[0.7rem] text-[#ffffff70] truncate">
                          {album}
                          {info?.year ? ` · ${info.year}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 text-xs leading-tight">
                        {round.answers.slice(0, 2).map((answer) => {
                          const player = summary.players[answer.playerId];
                          return (
                            <span
                              key={answer.playerId}
                              className={answer.correct ? 'text-[#6dff9c]' : 'text-[#ff8a8a]'}
                            >
                              {multi && player && <span className="text-[#ffffff80]">{player.name}: </span>}
                              {answer.correct ? `+${answer.points}` : answer.timedOut ? t('timeUp') : t('missed')}
                              {!answer.timedOut && (
                                <span className="text-[#ffffff60]"> · {formatMsShort(answer.elapsedMs)}s</span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                }}
              />
            </div>
          </div>
        </div>

        <div className="shrink-0 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-[clamp(2.6rem,6.5vh,3.4rem)] rounded-xl font-bold bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-[#0f1729] hover:scale-[1.02] active:scale-95 transition-transform"
          >
            {onlineMeta ? t('findNextMatch') : t('playAgain')}
          </button>
          <button
            type="button"
            onClick={onBackToHome}
            className="h-[clamp(2.6rem,6.5vh,3.4rem)] rounded-xl font-bold bg-[#ffffff10] border border-[#ffffff25] text-white hover:bg-[#ffffff1a] active:scale-95"
          >
            {t('backToHome')}
          </button>
        </div>
      </div>
    </div>
  );
}
