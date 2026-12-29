import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { loadProgress } from '../storage/progress';
import PlayerMark from './game/PlayerMark';
import Mark from './brand/Mark';
import QuickMuteButton from './ui/QuickMuteButton';
import { useVolume } from '../context/VolumeContext';
import { audioEngine } from '../audio/audioEngine';
import { isLiteDevice, tracksToWarm } from '../audio/liteMode';
import { unlockAudio } from '../audio/context';
import { PowerUpType, QuestionKind } from '../types/game';
import { createInitialState, gameReducer } from '../game/gameReducer';
import { useRound } from '../game/useRound';
import { GameSession, GameSummary, buildSummary } from '../game/summary';
import { MAX_COMBO_STREAK, levelFromScore } from '../game/scoring';
import { COUNTDOWN_STEP_MS, MAX_COMPLETE_ATTEMPTS, REVEAL_MS } from '../game/rules';
import { useTrackDetails } from '../game/useTrackDetails';
import { useAnimatedNumber } from '../game/useCountUp';
import { isCloseEnough } from '../game/text';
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
import PowerUpBar, { POWER_UP_KEYS } from './game/PowerUpBar';
import FloatingPoints from './game/FloatingPoints';
import HudPill from './game/HudPill';
import QuitButton from './game/QuitButton';
import QuitDialog from './game/QuitDialog';
import Button from './ui/Button';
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
  ['1', '2', '3', '4', '5'],
  ['6', '7', '8', '9', '0'],
];
const SOLO_KEYS = ['1', '2', '3', '4', '5'];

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

/** O banner de sequência aparece de 2 acertos seguidos até o teto da comemoração. */
function isTierUp(combo: number): boolean {
  return combo >= 2 && combo <= MAX_COMBO_STREAK;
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
  const [paused, setPaused] = useState(false);
  const frozen = showQuit || paused;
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
    paused: frozen,
    snippetStart: settings.snippetStart ?? 'chorus',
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
  const canAnswer = state.phase === 'question' && running && !frozen;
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
      const id = setTimeout(() => dispatch({ type: 'COUNTDOWN_TICK' }), COUNTDOWN_STEP_MS);
      return () => clearTimeout(id);
    }

    playGoSound(sfx.current.volume, sfx.current.isMuted);
    const id = setTimeout(() => dispatch({ type: 'START_QUESTIONS' }), COUNTDOWN_STEP_MS);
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
    if (state.phase !== 'question' || !running || frozen) return;
    if (secondsLeft >= 1 && secondsLeft <= 3) {
      playHeartbeatSound(sfx.current.volume, sfx.current.isMuted);
    }
  }, [secondsLeft, state.phase, running, frozen]);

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
    if (state.phase !== 'reveal' || frozen) return;
    const id = setTimeout(goNext, REVEAL_MS);
    return () => clearTimeout(id);
  }, [state.phase, state.index, state.roundKey, frozen, goNext]);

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

  /* ----------------------- Power-ups e pulo (partida local) --------------- */
  const applyPowerUp = useCallback(
    (type: PowerUpType) => {
      if (!settings.powerUps || !canAnswer || !question) return;
      const playerId = turns ? state.activePlayer : 0;
      const wrong = question.options.filter((option) => option !== question.correctAnswer);
      const eliminate = type === 'fifty' ? [...wrong].sort(() => Math.random() - 0.5).slice(0, 2) : undefined;
      dispatch({ type: 'POWER_UP', playerId, powerUp: type, eliminate });
    },
    [settings.powerUps, canAnswer, question, turns, state.activePlayer]
  );

  /* ------------------------------- Teclado -------------------------------- */
  const latest = useRef({ handleOption, goNext, state, question, frozen, applyPowerUp });
  latest.current = { handleOption, goNext, state, question, frozen, applyPowerUp };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const {
        handleOption: pick,
        goNext: next,
        state: s,
        question: q,
        frozen: blocked,
        applyPowerUp,
      } = latest.current;
      if (blocked) return;

      // Enter/Espaco pulam a espera da revelacao.
      if (s.phase === 'reveal' && (event.key === 'Enter' || event.key === ' ')) {
        if (isTypingTarget(event.target) && event.key === ' ') return;
        event.preventDefault();
        next();
        return;
      }

      if (s.phase !== 'question' || isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();

      if (s.settings.powerUps) {
        const type = (Object.keys(POWER_UP_KEYS) as PowerUpType[]).find((item) => POWER_UP_KEYS[item].toLowerCase() === key);
        if (type) {
          event.preventDefault();
          applyPowerUp(type);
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

      const index = SOLO_KEYS.indexOf(key);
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
  const lite = isLiteDevice();
  const blurPx = lite || revealed ? 0 : state.phase === 'question' ? Math.round(4 + 8 * ratio) : 10;
  const result = state.lastResult;
  const playerTags = state.players.map((p) => p.name);

  const keyLabels = duel
    ? [0, 1, 2, 3, 4].map((i) => [DUEL_KEYS[0][i].toUpperCase(), DUEL_KEYS[1][i].toUpperCase()])
    : SOLO_KEYS.map((key) => [key]);

  const lives = state.players[0].lives;
  const animatedScore = useAnimatedNumber(state.players[0].score, !reduceMotion);

  // Defensivo: toda revelacao tem ao menos uma resposta (o reducer registra timeout), entao "?? null" e inalcancavel.
  const frozenMs = revealed
    /* v8 ignore next -- @preserve */
    ? (state.answers.find((a) => a.correct) ?? state.answers[state.answers.length - 1])?.elapsedMs ?? null
    : null;

  const danger = state.phase === 'question' && running && !frozen && round.timeLeftMs <= 3000;
  const canPause = !multi && (state.phase === 'question' || state.phase === 'reveal');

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
    <div className="bento-screen h-full relative overflow-hidden font-sans">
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
            initial={{ opacity: reduceMotion ? 0 : result.correct ? 0.35 : 0.3 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            // Clarão neutro (claro = acertou, escuro = errou): verde/vermelho já são as cores das alternativas.
            className={`pointer-events-none fixed inset-0 z-20 ${result.correct ? 'bg-white' : 'bg-ink'}`}
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={shake}
        className="relative z-10 mx-auto flex h-full w-full max-w-[72rem] flex-col gap-1 overflow-y-auto overflow-x-hidden px-3 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:gap-2 sm:px-4"
      >
        <div className="sr-only" aria-live="polite" role="status">
          {announcement}
        </div>

        {/* Cabecalho enxuto */}
        <header className="bento-hud shrink-0 flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <QuitButton onClick={() => setShowQuit(true)} />
            <Mark size="sm" light />
            <div className="min-w-0 max-w-[9rem] leading-tight max-sm:hidden">
              <div className="truncate text-[10px] font-bold uppercase tracking-wide text-white/65">{t(MODE_KEYS[settings.mode])}</div>
              <div className="truncate text-xs font-bold text-white">{session.label}</div>
            </div>
            {canPause && (
              <Button
                variant="ghost"
                size="sm"
                icon="⏸"
                aria-label={t('gamePause')}
                onClick={() => setPaused(true)}
                style={{ minHeight: '44px', minWidth: '44px' }}
              >
                <span className="max-sm:hidden">{t('gamePause')}</span>
              </Button>
            )}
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
          <div className="flex items-center gap-1.5 sm:gap-2">
            <QuickMuteButton />
            {!multi && <>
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
            </>}
          </div>
        </header>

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

        <div className="bento-hud shrink-0 px-2 py-1.5">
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
          <div className="bento-panel relative min-h-[6.5rem] flex-1 overflow-hidden lg:min-h-0 lg:flex-[1.1]">
            {question && (
              <CoverArt
                src={question.track.album.cover}
                blurPx={blurPx}
                roundKey={question.id + state.roundKey}
                visualizerActive={!lite && running && !round.buffering && state.phase !== 'finished'}
                hidden={!revealed}
              >
                {!multi && <ComboFlames streak={state.players[0].combo} />}
              </CoverArt>
            )}

            <FloatingPoints
              resultId={state.resultSeq}
              points={revealed && result?.correct ? result.points : 0}
            />
            <ReactionToast
              text={revealed && result && !duel ? t(result.reaction) : ''}
              correct={result?.correct ?? false}
              resultId={state.resultSeq}
            />
            <ComboFx bannerKey={state.resultSeq} bannerStreak={bannerStreak} />
          </div>

          {/* Pergunta (ou faixa de revelacao), respostas e power-ups */}
          <div className="bento-panel shrink-0 lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-2 p-2 sm:p-3">
            <div className="flex min-h-[6rem] flex-col justify-center">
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

            {settings.powerUps && !revealed && (
              <div className="flex shrink-0 items-center justify-center gap-3">
                {settings.powerUps && (
                  <PowerUpBar
                    counts={state.players[activeId].powerUps}
                    available={{
                      fifty: canAnswer && !!question && question.kind !== 'complete' && state.eliminated.length === 0,
                      skip: canAnswer && state.spares.length > 0 && settings.mode !== 'marathon',
                      time: canAnswer,
                      double: canAnswer && !state.players[activeId].doubleNext,
                    }}
                    doubleActive={state.players[activeId].doubleNext}
                    onUse={applyPowerUp}
                  />
                )}
              </div>
            )}

            {duel && state.phase === 'question' && (
              <p className="text-center text-xs font-semibold text-white/80">{t('duelHint')}</p>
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

      {paused && !showQuit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('gamePaused')}
          className="absolute inset-0 z-30 flex items-center justify-center bg-scrim/75 p-4 backdrop-blur-sm"
        >
          <div className="bento-panel flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-white/15 bg-[#1c2042]/95 p-6 text-white shadow-pop">
            <p className="text-center font-display text-2xl font-bold text-white text-outline">{t('gamePaused')}</p>
            <Button variant="primary" size="lg" block onClick={() => setPaused(false)}>
              {t('continue')}
            </Button>
          </div>
        </div>
      )}

      {/* Confirmacao de saida */}
      <QuitDialog open={showQuit} onContinue={continueGame} onQuit={confirmQuit} />
    </div>
  );
}
