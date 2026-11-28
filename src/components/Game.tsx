import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { loadProgress, loadTrackVote, saveTrackVote, type TrackVote } from '../storage/progress';
import PlayerMark from './game/PlayerMark';
import { useVolume } from '../context/VolumeContext';
import { audioEngine } from '../audio/audioEngine';
import { tracksToWarm } from '../audio/liteMode';
import { unlockAudio } from '../audio/context';
import { PowerUpType, QuestionKind, Source } from '../types/game';
import { createInitialState, gameReducer } from '../game/gameReducer';
import { useRound } from '../game/useRound';
import { GameSession, GameSummary, buildSummary } from '../game/summary';
import { MAX_COMBO_STREAK, COMBO_MULTIPLIERS, levelFromScore } from '../game/scoring';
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
import AnswerOptions from './game/AnswerOptions';
import AudioBlockedOverlay from './game/AudioBlockedOverlay';
import ComboBadge from './game/ComboBadge';
import Confetti from './game/Confetti';
import CountdownOverlay from './game/CountdownOverlay';
import CoverArt from './game/CoverArt';
import FloatingPoints from './game/FloatingPoints';
import HudPill from './game/HudPill';
import PowerUpBar, { POWER_UP_KEYS } from './game/PowerUpBar';
import QuitButton from './game/QuitButton';
import QuitDialog from './game/QuitDialog';
import ReactionToast from './game/ReactionToast';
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
  ['1', '2', '3', '4'],
  ['6', '7', '8', '9'],
];

const PROMPT_KEYS: Record<QuestionKind, TranslationKey> = {
  title: 'qTitle',
  artist: 'qArtist',
  complete: 'qComplete',
  year: 'qYear',
};

const MODE_KEYS: Record<string, TranslationKey> = {
  classic: 'mode_classic',
  artist: 'mode_artist',
  complete: 'mode_complete',
  snippets: 'mode_snippets',
  survival: 'mode_survival',
  year: 'mode_year',
  marathon: 'mode_marathon',
};

const MODE_DESC_KEYS: Record<string, TranslationKey> = {
  classic: 'mode_classic_desc',
  artist: 'mode_artist_desc',
  complete: 'mode_complete_desc',
  snippets: 'mode_snippets_desc',
  survival: 'mode_survival_desc',
  marathon: 'mode_marathon_desc',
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
  const auth = useAuth();
  const accountLevel = auth.profile?.level || levelFromScore(loadProgress().totalScore).level;
  const accountTier = Math.max(
    auth.ratings?.duel_1v1.tier ?? 0,
    auth.ratings?.doubles_2v2.tier ?? 0,
    auth.ratings?.arena_ffa.tier ?? 0
  );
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
  const [trackVote, setTrackVote] = useState<TrackVote | null>(null);
  const answeringRef = useRef(false);

  /* ---------------------------- Preload inicial ---------------------------- */
  useEffect(() => {
    const previews = tracksToWarm(session.questions.slice(0, 3).map((q) => q.track.preview));
    previews.forEach((url) => audioEngine.preload(url));
    if (previews[0]) void audioEngine.warm(previews[0]);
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
  // A revelacao dura exatamente REVEAL_MS e a proxima musica entra sozinha.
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

  useEffect(() => {
    answeringRef.current = false;
  }, [state.roundKey]);

  useEffect(() => {
    if (state.phase !== 'reveal') return;
    const id = state.questions[state.index]?.track.id;
    setTrackVote(id ? loadTrackVote(id) : null);
  }, [state.phase, state.roundKey, state.index, state.questions]);

  const castTrackVote = useCallback(
    (vote: TrackVote) => {
      const current = state.questions[state.index];
      if (!current) return;
      setTrackVote(vote);
      saveTrackVote(current.track.id, vote);
      if (vote !== 'like' || !auth.taste || typeof auth.updateTaste !== 'function') return;
      const name = current.track.artist.name;
      const exists = auth.taste.favoriteArtists.some((item) => item.name.toLowerCase() === name.toLowerCase());
      if (exists) return;
      const artist: Source = {
        id: current.track.artist.id || `name:${name}`,
        type: 'artist',
        name,
        image: current.track.album.cover,
      };
      void auth.updateTaste({
        ...auth.taste,
        favoriteArtists: [...auth.taste.favoriteArtists, artist].slice(0, 20),
      });
    },
    [auth, state.index, state.questions]
  );

  const handleOption = useCallback(
    (option: string, forcedPlayer?: number) => {
      if (!duel && answeringRef.current) return;
      if (!canAnswer || question.kind === 'complete') return;
      if (!duel) answeringRef.current = true;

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
  const latest = useRef({ handleOption, activatePowerUp, goNext, state, question, showQuit });
  latest.current = { handleOption, activatePowerUp, goNext, state, question, showQuit };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const {
        handleOption: pick,
        activatePowerUp: power,
        goNext: next,
        state: s,
        question: q,
        showQuit: quitOpen,
      } = latest.current;
      if (quitOpen) return;

      // Enter/Espaco pulam a espera da revelacao.
      if (s.phase === 'reveal' && (event.key === 'Enter' || event.key === ' ')) {
        if (isTypingTarget(event.target) && event.key === ' ') return;
        event.preventDefault();
        next();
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

  const continueGame = useCallback(() => setShowQuit(false), []);
  const confirmQuit = useCallback(() => {
    stopAudio(0);
    onQuit();
  }, [stopAudio, onQuit]);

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

  const roundLabel =
    survival || settings.mode === 'marathon'
      ? t('roundNumber', { n: state.index + 1 })
      : t('gameRoundShort', { n: state.index + 1, total: state.questions.length });

  return (
    <div className="h-full relative overflow-hidden font-sans">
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
            initial={{ opacity: reduceMotion ? 0 : 0.4 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            className={`pointer-events-none fixed inset-0 z-20 ${result.correct ? 'bg-candy-green' : 'bg-candy-red'}`}
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={shake}
        className="relative z-10 mx-auto flex h-full w-full max-w-[72rem] flex-col gap-1 overflow-y-auto px-3 py-1 sm:px-4 [@media(min-height:640px)]:overflow-hidden"
      >
        <div className="sr-only" aria-live="polite" role="status">
          {announcement}
        </div>

        {/* Cabecalho enxuto */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <QuitButton onClick={() => setShowQuit(true)} />
            {!multi && (
              <PlayerMark
                avatar={auth.avatarUrl}
                level={accountLevel}
                tier={accountTier}
                levelLabel={t('homeLevelShort')}
              />
            )}
            <HudPill>{roundLabel}</HudPill>
          </div>
          {!multi && (
            <div className="flex items-center gap-2">
              <ComboBadge streak={state.players[0].combo} />
              {settings.mode === 'marathon' && (
                <HudPill>
                  <span className="sr-only">{t('correct')}</span>
                  <span aria-hidden="true">✓</span>
                  <span className="tabular-nums">{state.players[0].correct}</span>
                </HudPill>
              )}
              {survival && (
                <div
                  role="img"
                  className="flex items-center gap-0.5 h-8 px-2 rounded-full border-[3px] border-ink bg-white text-sm"
                  aria-label={`${t('lives')}: ${lives}`}
                >
                  {Array.from({ length: Math.max(lives, 3) }, (_, i) => (
                    <span key={i} className={i < lives ? '' : 'opacity-30 grayscale'} aria-hidden="true">
                      ❤️
                    </span>
                  ))}
                </div>
              )}
              <HudPill>
                <span className="sr-only">{t('score')}</span>
                <span aria-hidden="true">⭐</span>
                <motion.span
                  key={state.players[0].score}
                  initial={reduceMotion ? false : { scale: 1.3 }}
                  animate={{ scale: 1 }}
                  className="tabular-nums origin-center"
                >
                  {animatedScore}
                </motion.span>
              </HudPill>
            </div>
          )}
        </div>

        {multi && (
          <div className="shrink-0">
            <Scoreboard
              mark={{ avatar: auth.avatarUrl, level: accountLevel, tier: accountTier }}
              players={state.players}
              activePlayer={state.activePlayer}
              multiplayer={settings.multiplayer}
              answers={state.answers}
              answering={state.phase === 'question'}
            />
          </div>
        )}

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

        <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row lg:gap-6">
          {/* Capa do album (nitida na revelacao) */}
          <div className="relative min-h-[8rem] flex-1 lg:min-h-0 lg:flex-[1.1]">
            {question && (
              <CoverArt
                src={question.track.album.cover}
                blurPx={blurPx}
                roundKey={question.id + state.roundKey}
                visualizerActive={running && !round.buffering && state.phase !== 'finished'}
              >
                {!multi && <ComboFlames streak={state.players[0].combo} />}
              </CoverArt>
            )}

            <FloatingPoints
              resultId={state.resultSeq}
              points={revealed && result?.correct ? result.points : 0}
              multiplier={result?.multiplier ?? 1}
            />
            <ReactionToast
              text={revealed && result && !duel ? t(result.reaction) : ''}
              correct={result?.correct ?? false}
              resultId={state.resultSeq}
            />
            <ComboFx bannerKey={state.resultSeq} bannerStreak={bannerStreak} />
          </div>

          {/* Pergunta (ou faixa de revelacao), respostas e power-ups */}
          <div className="shrink-0 lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-2">
            <div className="flex min-h-[4.5rem] flex-col justify-center">
              {revealed && question ? (
                <RevealCard
                  question={question}
                  details={details[question.track.id]}
                  result={result}
                  answers={state.answers}
                  players={state.players}
                  multi={multi}
                  duel={duel}
                  isLast={isLastQuestion && !survival}
                  durationMs={REVEAL_MS}
                  roundKey={state.roundKey}
                  skippable
                  trackVote={trackVote}
                  onTrackVote={castTrackVote}
                />
              ) : (
                <div className="flex flex-col items-center gap-1 text-center leading-tight">
                  {turns && state.phase === 'question' && (
                    <p
                      className={`font-display text-[clamp(1.4rem,4vh,2.2rem)] font-bold leading-none text-outline ${
                        activeId % 2 === 0 ? 'text-candy-pink' : 'text-candy-blue'
                      }`}
                    >
                      {t('turnOf', { name: activePlayer.name })}
                    </p>
                  )}
                  <h2 className="font-display text-[clamp(1.2rem,3.2vh,1.7rem)] font-semibold text-white text-outline">
                    {question && t(PROMPT_KEYS[question.kind])}
                  </h2>
                  {settings.mode === 'snippets' && state.phase === 'question' && (
                    <p className="text-xs font-semibold text-white/80">{t('snippetHint')}</p>
                  )}
                </div>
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
              state.phase === 'question' && (
                <p className="text-center text-xs font-semibold text-white/80">{t('duelHint')}</p>
              )
            )}
          </div>
        </div>
      </motion.div>

      {/* Contagem regressiva */}
      <AnimatePresence>
        {state.phase === 'countdown' && (
          <CountdownOverlay
            key="countdown"
            title={t(MODE_KEYS[settings.mode])}
            subtitle={t(MODE_DESC_KEYS[settings.mode])}
            count={state.countdown}
            goLabel={t('go')}
            hint={duel ? t('duelHint') : settings.mode === 'complete' ? t('typeHint') : t('keyboardHint')}
          />
        )}
      </AnimatePresence>

      {/* Audio bloqueado pelo navegador */}
      {round.status === 'blocked' && state.phase === 'question' && (
        <AudioBlockedOverlay
          onStart={() => {
            unlockAudio();
            void round.resumePlayback();
          }}
        />
      )}

      {/* Confirmacao de saida */}
      <QuitDialog open={showQuit} onContinue={continueGame} onQuit={confirmQuit} />
    </div>
  );
}
