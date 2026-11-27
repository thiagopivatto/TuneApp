import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { unlockAudio } from '../../audio/context';
import { audioEngine } from '../../audio/audioEngine';
import { Question } from '../../types/game';
import { REVEAL_MS } from '../../game/rules';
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
import AudioVisualizer from '../game/AudioVisualizer';
import AnswerOptions from '../game/AnswerOptions';
import Confetti from '../game/Confetti';
import FloatingPoints from '../game/FloatingPoints';
import RevealCard from '../game/RevealCard';
import TimerBar from '../game/TimerBar';
import LoadingSpinner from '../LoadingSpinner';
import OnlineScoreboard from './OnlineScoreboard';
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
  const shake = useAnimationControls();

  const [showQuit, setShowQuit] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);

  const sfx = useRef({ volume, isMuted });
  sfx.current = { volume, isMuted };

  const game = useOnlineMatch(matchId, onFinish);
  const {
    phase,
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
    requestNextRound,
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
        setShowQuit((s) => !s);
        return;
      }
      if (phase !== 'question' || !currentRound || myPick !== null || showQuit) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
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
      <div className="h-full flex flex-col items-center justify-center gap-3 font-['Outfit']">
        <LoadingSpinner size="large" />
        <p className="text-sm text-[#4ff4f9]">{t('loading')}</p>
      </div>
    );
  }

  const revealed = phase === 'reveal' && reveal !== null;
  const running = audioStatus === 'running';
  const ratio = limitMs > 0 ? timeLeftMs / limitMs : 0;
  const blurPx = revealed ? 0 : phase === 'question' ? Math.round(24 - 12 * (1 - ratio)) : 26;
  const danger = phase === 'question' && running && timeLeftMs <= 3000;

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
    <div className="h-full relative overflow-hidden font-['Outfit']">
      <Confetti burstKey={confettiKey} amount={80} />

      {danger && !reduceMotion && (
        <div aria-hidden="true" className="vignette-danger pointer-events-none fixed inset-0 z-20" />
      )}

      <motion.div
        animate={shake}
        className="h-full w-full max-w-[72rem] mx-auto flex flex-col gap-[clamp(0.3rem,1vh,0.65rem)] px-[clamp(0.6rem,2vw,1.5rem)] py-[clamp(0.4rem,1.2vh,1rem)] relative z-10"
      >
        {/* Cabecalho */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowQuit(true)}
            className="h-[2.1rem] px-3 rounded-lg bg-[#ffffff0c] border border-[#ffffff20] text-[#ffffffb0] hover:text-white text-sm"
          >
            ← {t('quit')}
          </button>
          <div className="text-xs text-[#ffffff90] text-center leading-tight">
            <div className="font-bold text-[#c8b6ff]">
              {t(`playlist_${match.playlist}` as TranslationKey)} · {match.region}
            </div>
            <div>{t('questionOf', { n: roundIndex + 1, total: rounds.length })}</div>
          </div>
          <div className="text-xs font-bold text-[#4ff4f9] tabular-nums">{match.code}</div>
        </div>

        {/* Placar online compacto (1v1, 2v2 Azul vs Laranja ou Arena 3-6p) */}
        <div className="shrink-0">
          <OnlineScoreboard
            playlist={match.playlist}
            isRanked={match.isRanked}
            players={players}
            selfActorKey={auth.actorKey}
            answeredActors={answeredActors}
            answering={phase === 'question'}
          />
        </div>

        {/* Cronometro crescente em ms */}
        <div className="shrink-0">
          <TimerBar
            getElapsed={getElapsed}
            limitMs={limitMs}
            buffering={buffering}
            running={running || revealed}
            frozenMs={frozenMs}
          />
        </div>

        {/* Area principal sem scroll */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-[clamp(0.4rem,1.2vh,0.9rem)]">
          <div className="relative flex-1 min-h-0 lg:flex-[1.1]">
            <AnimatePresence mode="wait" initial={false}>
              {revealed && revealQuestion && reveal ? (
                <RevealCard
                  key={`rev-${roundIndex}`}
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
                  nextLabel={roundIndex + 1 >= rounds.length ? t('seeResults') : t('nextSong')}
                  durationMs={REVEAL_MS}
                  roundKey={`online-${roundIndex}`}
                  onNext={() => void requestNextRound()}
                />
              ) : (
                <motion.div
                  key="visual"
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 rounded-2xl overflow-hidden border border-[#ffffff15] bg-[#0b1020]"
                >
                  <img
                    src={currentRound.coverUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover scale-125 transition-[filter] duration-700"
                    style={{ filter: `blur(${Math.max(blurPx, 0)}px) brightness(0.55)` }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center pb-[20%]">
                    <div
                      className="h-[78%] aspect-square"
                      style={{ transform: 'scale(calc(1 + var(--bass, 0) * 0.07))' }}
                    >
                      <img
                        src={currentRound.coverUrl}
                        alt=""
                        className="w-full h-full rounded-xl object-cover shadow-2xl transition-[filter] duration-700"
                        style={{ filter: `blur(${Math.max(blurPx, 0)}px)` }}
                      />
                    </div>
                  </div>
                  <div className="absolute bottom-0 inset-x-0 h-[22%] px-3 pb-1 bg-gradient-to-t from-[#0b1020] to-transparent">
                    <AudioVisualizer active={running && !buffering} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <FloatingPoints
              resultId={resultSeq}
              points={revealed && lastResult?.correct ? lastResult.points : 0}
              multiplier={lastResult?.multiplier ?? 1}
            />
          </div>

          <div className="shrink-0 lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-[clamp(0.35rem,1vh,0.7rem)]">
            <div className="text-center leading-tight">
              <h2 className="text-[clamp(1rem,2.6vh,1.5rem)] font-bold text-white">
                {currentRound.kind === 'artist' ? t('qArtist') : t('qTitle')}
              </h2>
              {myPick !== null && !revealed && (
                <p className="text-xs text-[#4ff4f9] mt-0.5">{t('waitingOtherPlayers')}</p>
              )}
            </div>

            <AnswerOptions
              options={currentRound.options}
              eliminated={[]}
              disabled={phase !== 'question' || !running || myPick !== null}
              revealed={revealed}
              correctAnswer={reveal?.correctAnswer ?? ''}
              picks={mappedAnswers.map((a) => ({ playerId: a.playerId, answer: a.answer }))}
              keyLabels={[['1'], ['2'], ['3'], ['4']]}
              playerTags={players.map((p) => p.displayName)}
              onSelect={(opt) => void selectOption(opt)}
            />
          </div>
        </div>
      </motion.div>

      {/* Contagem inicial */}
      <AnimatePresence>
        {phase === 'countdown' && (
          <motion.div
            key="countdown"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#0a0f1d]/95 px-6 text-center"
          >
            <div className="text-[#c8b6ff] font-bold text-lg">
              {t(`playlist_${match.playlist}` as TranslationKey)}
            </div>
            <p className="text-[#ffffffb0] text-sm mt-1 mb-6">
              {match.selectedSource?.name ?? t('topHits')}
            </p>
            <div className="relative w-[12rem] h-[9rem] flex items-center justify-center">
              {!reduceMotion && <span key={`w-${countdown}`} className="shockwave" />}
              <div className="text-8xl font-extrabold bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-transparent bg-clip-text">
                {countdown > 0 ? countdown : t('go')}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {audioStatus === 'blocked' && phase === 'question' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              void resumeBlockedAudio();
            }}
            className="px-8 py-5 rounded-2xl text-xl font-bold bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729]"
          >
            ▶ {t('audioBlocked')}
          </button>
        </div>
      )}

      <AnimatePresence>
        {showQuit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          >
            <div className="p-6 rounded-2xl bg-[#0f1729] border border-[#ffffff20] max-w-sm w-full text-center">
              <h3 className="text-2xl font-bold text-white mb-5">{t('quitConfirm')}</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowQuit(false)}
                  className="py-3 rounded-xl bg-[#ffffff10] border border-[#ffffff20] text-white font-semibold"
                >
                  {t('continue')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.stopAll();
                    auth.setPresenceActivity('online');
                    onQuit();
                  }}
                  className="py-3 rounded-xl bg-[#ff3d71] text-white font-bold"
                >
                  {t('quit')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
