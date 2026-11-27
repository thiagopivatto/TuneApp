import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import { useVolume } from '../context/VolumeContext';
import { audioEngine } from '../audio/audioEngine';
import { unlockAudio } from '../audio/context';
import { PowerUpType } from '../types/game';
import { createInitialState, gameReducer } from '../game/gameReducer';
import { useRound } from '../game/useRound';
import { GameSession, GameSummary, buildSummary } from '../game/summary';
import { MAX_COMBO_STREAK, COMBO_MULTIPLIERS } from '../game/scoring';
import { MAX_COMPLETE_ATTEMPTS, REVEAL_MS } from '../game/rules';
import { useTrackDetails } from '../game/useTrackDetails';
import { useAnimatedNumber } from '../game/useCountUp';
import { isCloseEnough } from '../game/text';
import { shuffleArray } from '../services/music';
import {
  playComboSound,
  playCorrectSound,
  playGoSound,
  playHeartbeatSound,
  playRevealSound,
  playTickSound,
  playWrongSound,
} from '../utils/sound';
import AudioVisualizer from './game/AudioVisualizer';
import AnswerOptions from './game/AnswerOptions';
import ComboBadge from './game/ComboBadge';
import Confetti from './game/Confetti';
import FloatingPoints from './game/FloatingPoints';
import PowerUpBar, { POWER_UP_KEYS } from './game/PowerUpBar';
import Scoreboard from './game/Scoreboard';
import TimerBar from './game/TimerBar';
import TitleInput from './game/TitleInput';
import RevealCard from './game/RevealCard';
import ComboFx, { ComboFlames, ComboScreenGlow } from './game/ComboFx';
import type { TranslationKey } from '../i18n/translations';

interface Props {
  session: GameSession;
  onFinish: (summary: GameSummary) => void;
  onQuit: () => void;
}

const DUEL_KEYS = [
  ['a', 's', 'd', 'f'],
  ['j', 'k', 'l', ';'],
];

const PROMPT_KEYS: Record<'title' | 'artist' | 'complete', TranslationKey> = {
  title: 'qTitle',
  artist: 'qArtist',
  complete: 'qComplete',
};

const MODE_KEYS: Record<string, TranslationKey> = {
  classic: 'mode_classic',
  artist: 'mode_artist',
  complete: 'mode_complete',
  snippets: 'mode_snippets',
  survival: 'mode_survival',
};

const MODE_DESC_KEYS: Record<string, TranslationKey> = {
  classic: 'mode_classic_desc',
  artist: 'mode_artist_desc',
  complete: 'mode_complete_desc',
  snippets: 'mode_snippets_desc',
  survival: 'mode_survival_desc',
};

function isTierUp(combo: number): boolean {
  const now = COMBO_MULTIPLIERS[Math.min(combo, MAX_COMBO_STREAK)];
  const before = COMBO_MULTIPLIERS[Math.min(Math.max(combo - 1, 0), MAX_COMBO_STREAK)];
  return now > before;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Vibracao nao suportada.
  }
}

export default function Game({ session, onFinish, onQuit }: Props) {
  const { t } = useLanguage();
  const { volume, isMuted } = useVolume();
  const reduceMotion = useReducedMotion();
  const shake = useAnimationControls();
  const { settings } = session;
  const duel = settings.multiplayer === 'duel';
  const turns = settings.multiplayer === 'turns';
  const multi = settings.multiplayer !== 'solo';
  const survival = settings.mode === 'survival';

  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    createInitialState(settings, session.questions, session.spares)
  );
  const [showQuit, setShowQuit] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongSignal, setWrongSignal] = useState(0);
  const [confettiKey, setConfettiKey] = useState(0);

  const sfx = useRef({ volume, isMuted });
  sfx.current = { volume, isMuted };

  const question = state.questions[state.index];
  const limitMs = state.roundLimitMs + state.bonusMs;

  const round = useRound({
    phase: state.phase,
    roundKey: state.roundKey,
    question,
    nextUrls: [
      ...state.questions.slice(state.index + 1, state.index + 3),
      ...state.spares.slice(0, 1),
    ].map((q) => q.track.preview),
    mode: settings.mode,
    baseLimitMs: state.roundLimitMs,
    bonusMs: state.bonusMs,
    paused: showQuit,
    onTimeout: () => dispatch({ type: 'TIMEOUT' }),
  });

  const { getSnapshot, stopAudio } = round;

  const detailTracks = [
    question,
    ...state.questions.slice(state.index + 1, state.index + 3),
    ...state.spares.slice(0, 1),
  ]
    .filter(Boolean)
    .map((q) => q.track);
  const details = useTrackDetails(detailTracks);
  const running = round.status === 'running';
  const canAnswer = state.phase === 'question' && running && !showQuit;

  /* ---------------------------- Preload inicial ---------------------------- */
  useEffect(() => {
    session.questions.slice(0, 3).forEach((q) => audioEngine.preload(q.track.preview));
    const first = session.questions[0];
    if (first) void audioEngine.warm(first.track.preview);
  }, [session.questions]);

  /* ------------------------------ Contagem regressiva ---------------------- */
  useEffect(() => {
    if (state.phase !== 'countdown') return;

    if (state.countdown > 0) {
      playTickSound(sfx.current.volume, sfx.current.isMuted);
      const id = setTimeout(() => dispatch({ type: 'COUNTDOWN_TICK' }), 900);
      return () => clearTimeout(id);
    }

    playGoSound(sfx.current.volume, sfx.current.isMuted);
    const id = setTimeout(() => dispatch({ type: 'START_QUESTIONS' }), 450);
    return () => clearTimeout(id);
  }, [state.phase, state.countdown]);

  /* ------------------------------- Reset por rodada ------------------------ */
  useEffect(() => {
    setAttempts(0);
    setWrongSignal(0);
  }, [state.roundKey]);

  /* ------------------------------ Faixa quebrada --------------------------- */
  useEffect(() => {
    if (round.status === 'failed' && state.phase === 'question') {
      dispatch({ type: 'SKIP_BROKEN' });
    }
  }, [round.status, state.phase]);

  /* ----------------------- Feedback (sons, vibracao, tremor) --------------- */
  useEffect(() => {
    const result = state.lastResult;
    if (!result || state.resultSeq === 0) return;
    const { volume: vol, isMuted: muted } = sfx.current;

    if (result.correct) {
      playCorrectSound(vol, muted, result.combo);
      if (isTierUp(result.combo)) {
        setTimeout(() => playComboSound(vol, muted, result.combo), 180);
      }
      if (result.combo >= MAX_COMBO_STREAK) setConfettiKey((key) => key + 1);
      vibrate(40);
    } else {
      playWrongSound(vol, muted);
      vibrate([80, 40, 80]);
      if (!reduceMotion) {
        void shake.start({ x: [0, -14, 14, -10, 10, -5, 0], transition: { duration: 0.5 } });
      }
    }
  }, [state.resultSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------- Tensao: coracao nos ultimos 3 segundos -------------- */
  const secondsLeft = Math.ceil(round.timeLeftMs / 1000);
  useEffect(() => {
    if (state.phase !== 'question' || !running || showQuit) return;
    if (secondsLeft >= 1 && secondsLeft <= 3) {
      playHeartbeatSound(sfx.current.volume, sfx.current.isMuted);
    }
  }, [secondsLeft, state.phase, running, showQuit]);

  /* ------------------------------ Som da revelacao ------------------------- */
  useEffect(() => {
    if (state.phase !== 'reveal') return;
    const id = setTimeout(() => playRevealSound(sfx.current.volume, sfx.current.isMuted), 120);
    return () => clearTimeout(id);
  }, [state.phase, state.roundKey]);

  /* --------------------------- Avanco automatico --------------------------- */
  const isLastQuestion = state.index + 1 >= state.questions.length;
  const goNext = useCallback(() => {
    if (isLastQuestion) stopAudio(350);
    dispatch({ type: 'NEXT' });
  }, [isLastQuestion, stopAudio]);

  useEffect(() => {
    if (state.phase !== 'reveal' || showQuit) return;
    const id = setTimeout(goNext, REVEAL_MS);
    return () => clearTimeout(id);
  }, [state.phase, state.index, state.roundKey, showQuit, goNext]);

  /* --------------------------------- Fim ----------------------------------- */
  const finishedRef = useRef(false);
  useEffect(() => {
    if (state.phase !== 'finished' || finishedRef.current) return;
    finishedRef.current = true;
    onFinish(buildSummary(state, session, details));
  }, [state, session, onFinish, details]);

  /* ------------------------------- Acoes ---------------------------------- */
  const submitAnswer = useCallback(
    (playerId: number, answer: string, correct: boolean, attemptsUsed: number) => {
      const snap = getSnapshot();
      dispatch({
        type: 'ANSWER',
        playerId,
        answer,
        correct,
        timeLeftMs: snap.timeLeftMs,
        elapsedMs: snap.elapsedMs,
        stageIndex: snap.stageIndex,
        attemptsUsed,
      });
    },
    [getSnapshot]
  );

  const handleOption = useCallback(
    (option: string, forcedPlayer?: number) => {
      if (!canAnswer || question.kind === 'complete') return;

      let playerId = forcedPlayer ?? 0;
      if (forcedPlayer === undefined) {
        if (turns) playerId = state.activePlayer;
        else if (duel) {
          const free = state.players.find((p) => !state.answers.some((a) => a.playerId === p.id));
          // Defensivo: o duelo termina quando todos respondem, entao sempre existe um jogador livre.
          /* v8 ignore next -- @preserve */
          if (!free) return;
          playerId = free.id;
        }
      }

      submitAnswer(playerId, option, option === question.correctAnswer, 0);
    },
    [canAnswer, question, turns, duel, state.activePlayer, state.players, state.answers, submitAnswer]
  );

  const handleTitleSubmit = useCallback(
    (text: string) => {
      // Defensivo: o TitleInput so existe em perguntas "complete" e ja bloqueia o envio quando desabilitado.
      /* v8 ignore next -- @preserve */
      if (!canAnswer || question.kind !== 'complete') return;
      const playerId = turns ? state.activePlayer : 0;

      if (isCloseEnough(text, question.correctAnswer)) {
        submitAnswer(playerId, text, true, attempts);
        return;
      }

      const used = attempts + 1;
      if (used >= MAX_COMPLETE_ATTEMPTS) {
        submitAnswer(playerId, text, false, used);
      } else {
        setAttempts(used);
        setWrongSignal((signal) => signal + 1);
        playWrongSound(sfx.current.volume, sfx.current.isMuted);
        vibrate(60);
      }
    },
    [canAnswer, question, turns, state.activePlayer, attempts, submitAnswer]
  );

  const activeId = turns ? state.activePlayer : 0;
  const activePlayer = state.players[activeId];

  const powerUpAvailable: Record<PowerUpType, boolean> = {
    fifty:
      canAnswer && !duel && question.kind !== 'complete' && state.eliminated.length === 0 && state.answers.length === 0,
    skip: canAnswer && !duel && state.spares.length > 0 && state.answers.length === 0,
    time: canAnswer && !duel && state.answers.length === 0,
    double: canAnswer && !duel && !activePlayer.doubleNext && state.answers.length === 0,
  };

  const activatePowerUp = useCallback(
    (type: PowerUpType) => {
      if (!powerUpAvailable[type] || activePlayer.powerUps[type] <= 0) return;

      if (type === 'fifty') {
        const wrong = question.options.filter(
          (option) => option !== question.correctAnswer && !state.eliminated.includes(option)
        );
        const eliminate = shuffleArray(wrong).slice(0, Math.min(2, wrong.length));
        dispatch({ type: 'POWER_UP', playerId: activeId, powerUp: type, eliminate });
        return;
      }

      dispatch({ type: 'POWER_UP', playerId: activeId, powerUp: type });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [powerUpAvailable.fifty, powerUpAvailable.skip, powerUpAvailable.time, powerUpAvailable.double, activeId, activePlayer, question, state.eliminated]
  );

  /* ------------------------------- Teclado -------------------------------- */
  const latest = useRef({ handleOption, activatePowerUp, state, question, showQuit });
  latest.current = { handleOption, activatePowerUp, state, question, showQuit };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const { handleOption: pick, activatePowerUp: power, state: s, question: q, showQuit: quitOpen } = latest.current;
      if (quitOpen) return;

      if (s.phase === 'reveal' && (event.key === 'Enter' || event.key === ' ')) {
        if (isTypingTarget(event.target) && event.key === ' ') return;
        event.preventDefault();
        dispatch({ type: 'NEXT' });
        return;
      }

      if (s.phase !== 'question' || isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();

      if (s.settings.multiplayer !== 'duel') {
        const powerType = (Object.keys(POWER_UP_KEYS) as PowerUpType[]).find(
          (type) => POWER_UP_KEYS[type].toLowerCase() === key
        );
        if (powerType) {
          event.preventDefault();
          power(powerType);
          return;
        }
      }

      if (q.kind === 'complete') return;

      if (s.settings.multiplayer === 'duel') {
        for (let player = 0; player < DUEL_KEYS.length; player++) {
          const index = DUEL_KEYS[player].indexOf(key);
          if (index >= 0 && q.options[index]) {
            event.preventDefault();
            pick(q.options[index], player);
            return;
          }
        }
        return;
      }

      const index = ['1', '2', '3', '4'].indexOf(key);
      if (index >= 0 && q.options[index]) {
        event.preventDefault();
        pick(q.options[index]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /* ------------------------------ Esc: sair -------------------------------- */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || state.phase === 'finished') return;
      setShowQuit((open) => !open);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.phase]);

  /* -------------------------------- Render -------------------------------- */
  const revealed = state.phase === 'reveal';
  const ratio = limitMs > 0 ? round.timeLeftMs / limitMs : 0;
  const blurPx = revealed ? 0 : state.phase === 'question' ? Math.round(24 - 12 * (1 - ratio)) : 26;
  const result = state.lastResult;
  const playerTags = state.players.map((p) => p.name);

  const keyLabels = duel
    ? [0, 1, 2, 3].map((i) => [DUEL_KEYS[0][i].toUpperCase(), DUEL_KEYS[1][i].toUpperCase()])
    : [['1'], ['2'], ['3'], ['4']];

  const lives = state.players[0].lives;
  const animatedScore = useAnimatedNumber(state.players[0].score, !reduceMotion);

  // Defensivo: toda revelacao tem ao menos uma resposta (o reducer registra timeout), entao "?? null" e inalcancavel.
  const frozenMs = revealed
    /* v8 ignore next -- @preserve */
    ? (state.answers.find((a) => a.correct) ?? state.answers[state.answers.length - 1])?.elapsedMs ?? null
    : null;

  const danger = state.phase === 'question' && running && !showQuit && round.timeLeftMs <= 3000;

  const announcement =
    revealed && result
      ? `${t(result.reaction)}. ${t('itWas')}: ${question.track.title} - ${question.track.artist.name}. ${t('album')}: ${
          details[question.track.id]?.albumTitle ?? question.track.album.title
        }. ${t('releaseYear')}: ${details[question.track.id]?.year ?? '-'}`
      : '';

  const bannerStreak =
    result?.correct && isTierUp(result.combo) && state.phase !== 'question' ? result.combo : 0;

  return (
    <div className="h-full relative overflow-hidden font-['Outfit']">
      <Confetti burstKey={confettiKey} amount={90} />
      <ComboScreenGlow streak={multi ? 0 : state.players[0].combo} />

      {danger && !reduceMotion && (
        <div aria-hidden="true" className="vignette-danger pointer-events-none fixed inset-0 z-20" />
      )}

      <AnimatePresence>
        {result && state.resultSeq > 0 && (
          <motion.div
            key={state.resultSeq}
            aria-hidden="true"
            initial={{ opacity: reduceMotion ? 0 : 0.45 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            className={`pointer-events-none fixed inset-0 z-20 ${
              result.correct ? 'bg-[#2fd27a]' : 'bg-[#ff3d3d]'
            }`}
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={shake}
        className="h-full w-full max-w-[72rem] mx-auto flex flex-col gap-[clamp(0.3rem,1vh,0.7rem)] px-[clamp(0.6rem,2vw,1.5rem)] py-[clamp(0.4rem,1.2vh,1rem)] relative z-10"
      >
        <div className="sr-only" aria-live="polite" role="status">
          {announcement}
        </div>

        {/* Cabecalho */}
        <div className="shrink-0 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowQuit(true)}
            className="h-[2.1rem] px-3 rounded-lg bg-[#ffffff0c] border border-[#ffffff20] text-[#ffffffb0] hover:text-white hover:bg-[#ffffff18] active:scale-95 text-sm"
          >
            ← {t('quit')}
          </button>
          <div className="text-xs text-[#ffffff90] text-center leading-tight">
            <div className="font-semibold text-[#c8b6ff]">{t(MODE_KEYS[settings.mode])}</div>
            <div>
              {survival
                ? t('roundNumber', { n: state.index + 1 })
                : t('questionOf', { n: state.index + 1, total: state.questions.length })}
            </div>
          </div>
          {!multi ? (
            <div className="flex items-center gap-2">
              <ComboBadge streak={state.players[0].combo} />
              {survival && (
                <div className="flex gap-0.5 text-sm" aria-label={`${t('lives')}: ${lives}`}>
                  {Array.from({ length: Math.max(lives, 3) }, (_, i) => (
                    <span key={i} className={i < lives ? '' : 'opacity-25 grayscale'} aria-hidden="true">
                      ❤️
                    </span>
                  ))}
                </div>
              )}
              <div className="text-right leading-none">
                <div className="text-[0.6rem] uppercase tracking-wide text-[#ffffff70]">{t('score')}</div>
                <motion.div
                  key={state.players[0].score}
                  initial={reduceMotion ? false : { scale: 1.3 }}
                  animate={{ scale: 1 }}
                  className="text-xl font-extrabold text-white tabular-nums origin-right"
                >
                  {animatedScore}
                </motion.div>
              </div>
            </div>
          ) : (
            <div className="w-[4.5rem]" />
          )}
        </div>

        {multi ? (
          <div className="shrink-0">
            <Scoreboard
              players={state.players}
              activePlayer={state.activePlayer}
              multiplayer={settings.multiplayer}
              answers={state.answers}
              answering={state.phase === 'question'}
            />
          </div>
        ) : null}

        <div className="shrink-0">
          <TimerBar
            getElapsed={() => getSnapshot().elapsedMs}
            limitMs={limitMs}
            buffering={round.buffering}
            running={running || state.phase === 'reveal'}
            frozenMs={frozenMs}
            snippetStage={settings.mode === 'snippets' ? round.stageIndex : undefined}
          />
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-[clamp(0.4rem,1.2vh,0.9rem)]">
          {/* Area visual: capa + visualizador, ou cartao de revelacao */}
          <div className="relative flex-1 min-h-0 lg:flex-[1.1]">
            <AnimatePresence mode="wait" initial={false}>
              {revealed && question ? (
                <RevealCard
                  key={`reveal-${state.roundKey}`}
                  question={question}
                  details={details[question.track.id]}
                  result={result}
                  answers={state.answers}
                  players={state.players}
                  multi={multi}
                  duel={duel}
                  nextLabel={isLastQuestion && !survival ? t('seeResults') : t('nextSong')}
                  durationMs={REVEAL_MS}
                  roundKey={state.roundKey}
                  onNext={goNext}
                />
              ) : (
                <motion.div
                  key="visual"
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="absolute inset-0 rounded-2xl overflow-hidden border border-[#ffffff15] bg-[#0b1020]"
                >
                  {question && (
                    <img
                      src={question.track.album.cover}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover scale-125 transition-[filter] duration-700"
                      style={{ filter: `blur(${Math.max(blurPx, 0)}px) brightness(0.55)` }}
                    />
                  )}
                  <div className="absolute inset-0 flex items-center justify-center pb-[20%]">
                    {question && (
                      <div
                        className="h-[78%] aspect-square"
                        style={{ transform: 'scale(calc(1 + var(--bass, 0) * 0.07))', transition: 'transform 80ms linear' }}
                      >
                        <motion.img
                          key={question.id + state.roundKey}
                          src={question.track.album.cover}
                          alt=""
                          initial={reduceMotion ? false : { scale: 0.8, opacity: 0, rotate: -6 }}
                          animate={{ scale: 1, opacity: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 220, damping: 18 }}
                          className="w-full h-full rounded-xl object-cover shadow-2xl transition-[filter] duration-700"
                          style={{ filter: `blur(${Math.max(blurPx, 0)}px)` }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="absolute bottom-0 inset-x-0 h-[22%] px-3 pb-1 bg-gradient-to-t from-[#0b1020] to-transparent">
                    <AudioVisualizer active={running && !round.buffering && state.phase !== 'finished'} />
                  </div>
                  {!multi && <ComboFlames streak={state.players[0].combo} />}
                </motion.div>
              )}
            </AnimatePresence>

            <FloatingPoints
              resultId={state.resultSeq}
              points={revealed && result?.correct ? result.points : 0}
              multiplier={result?.multiplier ?? 1}
            />
            <ComboFx bannerKey={state.resultSeq} bannerStreak={bannerStreak} />
          </div>

          {/* Pergunta, respostas e power-ups */}
          <div className="shrink-0 lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-[clamp(0.3rem,1vh,0.7rem)]">
            <div className="text-center leading-tight">
              {turns && state.phase === 'question' && (
                <div className="text-sm text-[#c8b6ff] font-semibold">{t('turnOf', { name: activePlayer.name })}</div>
              )}
              <h2 className="text-[clamp(1rem,2.6vh,1.5rem)] font-bold text-white">
                {question && t(PROMPT_KEYS[question.kind])}
              </h2>
              {settings.mode === 'snippets' && state.phase === 'question' && (
                <p className="text-xs text-[#ffffff70]">{t('snippetHint')}</p>
              )}
            </div>

            {question && question.kind !== 'complete' && (
              <AnswerOptions
                options={question.options}
                eliminated={state.eliminated}
                disabled={!canAnswer}
                revealed={revealed}
                correctAnswer={question.correctAnswer}
                picks={state.answers.map((a) => ({ playerId: a.playerId, answer: a.answer }))}
                keyLabels={keyLabels}
                playerTags={playerTags}
                onSelect={(option) => handleOption(option)}
              />
            )}

            {question && question.kind === 'complete' && (
              <TitleInput
                title={question.correctAnswer}
                progress={1 - ratio}
                seedKey={state.roundKey + question.id}
                disabled={!canAnswer}
                revealed={revealed}
                attemptsUsed={attempts}
                maxAttempts={MAX_COMPLETE_ATTEMPTS}
                wrongSignal={wrongSignal}
                onSubmit={handleTitleSubmit}
              />
            )}

            {!duel ? (
              <PowerUpBar
                counts={activePlayer.powerUps}
                available={powerUpAvailable}
                doubleActive={activePlayer.doubleNext}
                onUse={activatePowerUp}
              />
            ) : (
              state.phase === 'question' && <p className="text-center text-xs text-[#ffffff70]">{t('duelHint')}</p>
            )}
          </div>
        </div>
      </motion.div>

      {/* Contagem regressiva */}
      <AnimatePresence>
        {state.phase === 'countdown' && (
          <motion.div
            key="countdown"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#0a0f1d]/95 px-6 text-center"
          >
            <div className="text-[#c8b6ff] font-semibold text-lg">{t(MODE_KEYS[settings.mode])}</div>
            <p className="text-[#ffffffb0] max-w-md mt-1 mb-6 text-sm">{t(MODE_DESC_KEYS[settings.mode])}</p>
            <div className="relative w-[12rem] h-[9rem] flex items-center justify-center">
              {!reduceMotion && <span key={`wave-${state.countdown}`} className="shockwave" />}
              <AnimatePresence mode="wait">
                <motion.div
                  key={state.countdown}
                  initial={reduceMotion ? false : { scale: 2.2, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={reduceMotion ? undefined : { scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="text-8xl font-extrabold bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-transparent bg-clip-text"
                >
                  {state.countdown > 0 ? state.countdown : t('go')}
                </motion.div>
              </AnimatePresence>
            </div>
            <p className="mt-6 text-[#ffffff80] text-sm">
              {duel ? t('duelHint') : settings.mode === 'complete' ? t('typeHint') : t('keyboardHint')}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Audio bloqueado pelo navegador */}
      {round.status === 'blocked' && state.phase === 'question' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              void round.resumePlayback();
            }}
            className="px-8 py-5 rounded-2xl text-xl font-bold bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729]"
          >
            ▶ {t('audioBlocked')}
          </button>
        </div>
      )}

      {/* Confirmacao de saida */}
      <AnimatePresence>
        {showQuit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label={t('quitConfirm')}
          >
            <div className="p-6 rounded-2xl bg-[#0f1729] border border-[#ffffff20] max-w-sm w-full text-center">
              <h3 className="text-2xl font-bold text-white mb-5">{t('quitConfirm')}</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowQuit(false)}
                  className="py-3 rounded-xl bg-[#ffffff10] border border-[#ffffff20] text-white font-semibold hover:bg-[#ffffff1a]"
                >
                  {t('continue')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAudio(0);
                    onQuit();
                  }}
                  className="py-3 rounded-xl bg-[#ff3d71] text-white font-bold hover:bg-[#ff5c8a]"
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
