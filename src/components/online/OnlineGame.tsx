import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { isLiteDevice } from '../../audio/liteMode';
import { unlockAudio } from '../../audio/context';
import { audioEngine } from '../../audio/audioEngine';
import { Question } from '../../types/game';
import { REVEAL_MS } from '../../game/rules';
import { levelFromScore } from '../../game/scoring';
import { loadProgress } from '../../storage/progress';
import { GameSummary } from '../../game/summary';
import { PlayerState, RoundAnswer } from '../../game/gameReducer';
import { useOnlineMatch } from '../../online/useOnlineMatch';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useVolume } from '../../context/VolumeContext';
import {
  playCorrectSound,
  playGoSound,
  playHeartbeatSound,
  playRevealSound,
  playTickSound,
  playWrongSound,
} from '../../utils/sound';
import AnswerOptions from '../game/AnswerOptions';
import AudioBlockedOverlay from '../game/AudioBlockedOverlay';
import Confetti from '../game/Confetti';
import CountdownOverlay from '../game/CountdownOverlay';
import CoverArt from '../game/CoverArt';
import FloatingPoints from '../game/FloatingPoints';
import HudPill from '../game/HudPill';
import QuitButton from '../game/QuitButton';
import QuitDialog from '../game/QuitDialog';
import ReactionToast from '../game/ReactionToast';
import RevealCard from '../game/RevealCard';
import TimerBar from '../game/TimerBar';
import LoadingSpinner from '../LoadingSpinner';
import Chip from '../ui/Chip';
import Mark from '../brand/Mark';
import QuickMuteButton from '../ui/QuickMuteButton';
import NetworkPill from './NetworkPill';
import OnlineScoreboard from './OnlineScoreboard';
import OnlineMatchChat from './OnlineMatchChat';
import useIsDesktop from '../../hooks/useIsDesktop';
import type { TranslationKey } from '../../i18n/translations';

interface Props {
  matchId: string;
  onFinish: (summary: GameSummary) => void;
  onQuit: () => void;
}

export default function OnlineGame({ matchId, onFinish, onQuit }: Props) {
  const { t } = useLanguage();
  const { volume, isMuted } = useVolume();
  const auth = useAuth();
  const reduceMotion = useReducedMotion();
  const isDesktop = useIsDesktop();
  const shake = useAnimationControls();

  const [showQuit, setShowQuit] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const localProgress = loadProgress();
  const accountLevel = auth.profile?.level || levelFromScore(localProgress.totalScore).level;
  const accountXp = auth.profile?.xp ?? Math.round(localProgress.totalScore / 5);
  const bestRating = [auth.ratings?.duel_1v1, auth.ratings?.doubles_2v2, auth.ratings?.arena_ffa].reduce(
    (best, rating) => (!rating ? best : !best || rating.tier > best.tier ? rating : best),
    undefined as (typeof auth.ratings)['duel_1v1'] | undefined
  );
  const accountTier = bestRating?.tier ?? 0;
  const accountDivision = bestRating?.division ?? 0;

  const sfx = useRef({ volume, isMuted });
  sfx.current = { volume, isMuted };

  const game = useOnlineMatch(matchId, onFinish);
  const {
    phase,
    networkStatus,
    countdown,
    match,
    players,
    rounds,
    roundIndex,
    currentRound,
    limitMs,
    timeLeftMs,
    audioStatus,
    buffering,
    myPick,
    answeredActors,
    reveal,
    lastResult,
    resultSeq,
    getElapsed,
    selectOption,
    resumeBlockedAudio,
  } = game;

  /* ------------------------ Sons de contagem e feedback ------------------- */
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown > 0) {
      playTickSound(sfx.current.volume, sfx.current.isMuted);
    } else {
      playGoSound(sfx.current.volume, sfx.current.isMuted);
    }
  }, [phase, countdown]);

  useEffect(() => {
    if (!lastResult || resultSeq === 0) return;
    if (lastResult.correct) {
      playCorrectSound(sfx.current.volume, sfx.current.isMuted, lastResult.combo);
      if (lastResult.combo >= 4) setConfettiKey((k) => k + 1);
    } else {
      playWrongSound(sfx.current.volume, sfx.current.isMuted);
      if (!reduceMotion) {
        void shake.start({ x: [0, -12, 12, -8, 8, 0], transition: { duration: 0.45 } });
      }
    }
  }, [resultSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  const secondsLeft = Math.ceil(timeLeftMs / 1000);
  useEffect(() => {
    if (phase !== 'question' || audioStatus !== 'running') return;
    if (secondsLeft >= 1 && secondsLeft <= 3) {
      playHeartbeatSound(sfx.current.volume, sfx.current.isMuted);
    }
  }, [secondsLeft, phase, audioStatus]);

  useEffect(() => {
    if (phase !== 'reveal') return;
    const id = setTimeout(() => playRevealSound(sfx.current.volume, sfx.current.isMuted), 120);
    return () => clearTimeout(id);
  }, [phase, roundIndex]);

  /* ---------------------------- Atalhos 1..4 ------------------------------ */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Usa o valor do closure (nao o updater): o Modal tambem fecha no Esc e a ordem dos listeners varia.
        setShowQuit(!showQuit);
        return;
      }
      if (phase !== 'question' || !currentRound || myPick !== null || showQuit) return;
      const idx = ['1', '2', '3', '4', '5'].indexOf(e.key);
      if (idx >= 0 && currentRound.options[idx]) {
        e.preventDefault();
        void selectOption(currentRound.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, currentRound, myPick, showQuit, selectOption]);

  if (phase === 'loading' || !currentRound || !match) {
    return (
      <div className="bento-screen h-full flex flex-col items-center justify-center gap-3 px-6 font-sans">
        <div className="bento-panel flex flex-col items-center gap-3 px-10 py-8">
          <Mark light />
          <LoadingSpinner size="large" />
          <p className="font-display text-lg font-semibold text-white text-outline">{t('loading')}</p>
        </div>
      </div>
    );
  }

  const revealed = phase === 'reveal' && reveal !== null;
  const running = audioStatus === 'running';
  const ratio = limitMs > 0 ? timeLeftMs / limitMs : 0;
  const lite = isLiteDevice();
  const blurPx = lite || revealed ? 0 : phase === 'question' ? Math.round(4 + 8 * ratio) : 10;
  const danger = phase === 'question' && running && timeLeftMs <= 3000;
  const playlistName = t(`playlist_${match.playlist}` as TranslationKey);

  const myAnswerInReveal = reveal?.answers.find((a) => a.actorKey === auth.actorKey);
  const frozenMs = revealed ? (myAnswerInReveal?.elapsedMs ?? limitMs) : myPick !== null ? getElapsed() : null;

  const revealQuestion: Question | null = reveal
    ? {
        id: `${currentRound.trackId}-${roundIndex}`,
        kind: currentRound.kind,
        options: currentRound.options,
        correctAnswer: reveal.correctAnswer,
        track: {
          id: currentRound.trackId,
          title: reveal.title,
          preview: currentRound.previewUrl,
          artist: { id: '0', name: reveal.artistName },
          album: { id: '0', title: reveal.albumTitle, cover: currentRound.coverUrl },
          rank: 0,
        },
      }
    : null;

  const mappedPlayers: PlayerState[] = players.map((p, idx) => ({
    id: idx,
    name: p.displayName,
    score: p.score,
    combo: p.combo,
    bestCombo: p.bestCombo,
    correct: p.correct,
    wrong: 0,
    answered: roundIndex + 1,
    lives: 0,
    powerUps: { fifty: 0, skip: 0, time: 0, double: 0 },
    doubleNext: false,
    fastestMs: p.fastestMs,
  }));

  const mappedAnswers: RoundAnswer[] = reveal
    ? players
        .map((p, idx) => {
          const found = reveal.answers.find((a) => a.actorKey === p.actorKey);
          if (!found) return null;
          return {
            playerId: idx,
            answer: found.answer,
            correct: found.correct,
            timedOut: found.answer === null,
            points: found.points,
            multiplier: found.multiplier,
            timeLeftMs: Math.max(0, limitMs - found.elapsedMs),
            elapsedMs: found.elapsedMs,
          };
        })
        .filter((x): x is RoundAnswer => x !== null)
    : myPick !== null
      ? [
          {
            playerId: Math.max(0, players.findIndex((p) => p.actorKey === auth.actorKey)),
            answer: myPick,
            correct: false,
            timedOut: false,
            points: 0,
            multiplier: 1,
            timeLeftMs,
            elapsedMs: getElapsed(),
          },
        ]
      : [];

  return (
    <div className="bento-screen h-full relative overflow-hidden font-sans">
      <Confetti burstKey={confettiKey} amount={80} />

      {danger && !reduceMotion && (
        <div aria-hidden="true" className="vignette-danger pointer-events-none fixed inset-0 z-20" />
      )}

      <motion.div
        animate={shake}
        className="relative z-10 mx-auto grid h-full w-full max-w-[92rem] grid-cols-1 gap-2 overflow-hidden px-3 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-2 lg:grid-cols-[minmax(0,1fr)_19rem]"
      >
        <div className="flex min-h-0 min-w-0 flex-col gap-1 overflow-y-auto overflow-x-hidden sm:gap-2">
        {/* Cabecalho enxuto */}
        <div className="bento-hud shrink-0 flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <QuitButton onClick={() => setShowQuit(true)} />
            <Mark size="sm" light />
            <HudPill>{t('gameRoundShort', { n: roundIndex + 1, total: rounds.length })}</HudPill>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <QuickMuteButton />
            <NetworkPill status={networkStatus} />
            <Chip tone="grape" className="max-sm:hidden truncate">
              {playlistName}
            </Chip>
            <HudPill className="tabular-nums">{match.code}</HudPill>
          </div>
        </div>

        {/* Placar online (1v1, 2v2 ou arena de 2 a 10) */}
        <div className="shrink-0">
          <OnlineScoreboard
            playlist={match.playlist}
            players={players}
            selfActorKey={auth.actorKey}
            answeredActors={answeredActors}
            answering={phase === 'question'}
            selfLevel={accountLevel}
            selfTier={accountTier}
            selfDivision={accountDivision}
            selfXp={accountXp}
          />
          </div>

        <div className="bento-hud shrink-0 px-2 py-1.5">
          <TimerBar
            getElapsed={getElapsed}
            limitMs={limitMs}
            buffering={buffering}
            running={running || revealed}
            frozenMs={frozenMs}
          />
        </div>

        {/* Area principal sem rolagem */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row lg:gap-6">
          <div className="bento-panel relative min-h-[6.5rem] flex-1 overflow-hidden lg:min-h-0 lg:flex-[1.1]">
            <CoverArt
              src={currentRound.coverUrl}
              blurPx={blurPx}
              roundKey={`online-${roundIndex}`}
              visualizerActive={!lite && running && !buffering}
              hidden={!revealed}
            />

            <FloatingPoints
              resultId={resultSeq}
              points={revealed && lastResult?.correct ? lastResult.points : 0}
            />
            <ReactionToast
              text={revealed && lastResult ? t(lastResult.reaction) : ''}
              correct={lastResult?.correct ?? false}
              resultId={resultSeq}
            />
          </div>

          <div className="bento-panel shrink-0 lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-2 p-2 sm:p-3">
            <div className="flex min-h-[6rem] flex-col justify-center">
              {revealed && revealQuestion && reveal ? (
                <RevealCard
                  question={revealQuestion}
                  details={{
                    albumTitle: reveal.albumTitle,
                    albumCover: currentRound.coverUrl,
                    year: reveal.releaseYear ?? undefined,
                  }}
                  result={lastResult}
                  answers={mappedAnswers}
                  players={mappedPlayers}
                  multi
                  duel={false}
                  isLast={roundIndex + 1 >= rounds.length}
                  durationMs={REVEAL_MS}
                  roundKey={`online-${roundIndex}`}
                />
              ) : (
                <div className="flex flex-col items-center gap-1 text-center leading-tight">
                  <h2 className="font-display text-[clamp(1.2rem,3.2vh,1.7rem)] font-semibold text-white text-outline">
                    {currentRound.kind === 'artist' ? t('qArtist') : currentRound.kind === 'year' ? t('qYear') : t('qTitle')}
                  </h2>
                  {myPick !== null && !revealed && (
                    <p className="text-xs font-bold text-candy-yellow">{t('waitingOtherPlayers')}</p>
                  )}
                </div>
              )}
            </div>

            <AnswerOptions
              options={currentRound.options}
              eliminated={[]}
              disabled={phase !== 'question' || !running || myPick !== null}
              revealed={revealed}
              correctAnswer={reveal?.correctAnswer ?? ''}
              picks={mappedAnswers.map((a) => ({ playerId: a.playerId, answer: a.answer }))}
              keyLabels={[['1'], ['2'], ['3'], ['4'], ['5']]}
              playerTags={players.map((p) => p.displayName)}
              onSelect={(opt) => void selectOption(opt)}
            />
          </div>
        </div>
        </div>
        {isDesktop && (
          <aside className="bento-panel flex min-h-0 flex-col !p-3" aria-label={t('chatToggle')}>
            <OnlineMatchChat matchId={matchId} docked />
          </aside>
        )}
      </motion.div>
      {!isDesktop && (
        <div className="absolute bottom-3 right-3 z-30">
          <OnlineMatchChat matchId={matchId} />
        </div>
      )}

      {/* Contagem inicial */}
      <AnimatePresence>
        {phase === 'countdown' && (
          <CountdownOverlay
            key="countdown"
            title={playlistName}
            subtitle={match.selectedSource?.name ?? t('topHits')}
            count={countdown}
            goLabel={t('go')}
          />
        )}
      </AnimatePresence>

      {audioStatus === 'blocked' && phase === 'question' && (
        <AudioBlockedOverlay
          onStart={() => {
            unlockAudio();
            void resumeBlockedAudio();
          }}
        />
      )}

      <QuitDialog
        open={showQuit}
        onContinue={() => setShowQuit(false)}
        onQuit={() => {
          audioEngine.stopAll();
          auth.setPresenceActivity('online');
          onQuit();
        }}
      />
    </div>
  );
}
