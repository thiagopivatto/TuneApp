import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { unlockAudio } from '../../audio/context';
import { audioEngine } from '../../audio/audioEngine';
import { Question, Source } from '../../types/game';
import { REVEAL_MS } from '../../game/rules';
import { levelFromScore } from '../../game/scoring';
import { loadProgress, loadTrackVote, saveTrackVote, type TrackVote } from '../../storage/progress';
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
import OnlineScoreboard from './OnlineScoreboard';
import MatchChatDrawer, { ChatLine } from './MatchChatDrawer';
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
  const [bursts, setBursts] = useState<{ id: string; emoji: string; name: string }[]>([]);
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [trackVote, setTrackVote] = useState<TrackVote | null>(null);
  const reactRef = useRef<RealtimeChannel | null>(null);
  const REACTIONS = ['🔥', '😂', '👏', '😱', '💜', '🎵'];
  const localProgress = loadProgress();
  const accountLevel = auth.profile?.level || levelFromScore(localProgress.totalScore).level;
  const accountXp = auth.profile?.xp ?? Math.round(localProgress.totalScore / 5);
  const bestRating = [auth.ratings?.duel_1v1, auth.ratings?.doubles_2v2, auth.ratings?.arena_ffa].reduce(
    (best, rating) => (!rating ? best : !best || rating.tier > best.tier ? rating : best),
    undefined as (typeof auth.ratings)['duel_1v1'] | undefined
  );
  const accountTier = bestRating?.tier ?? 0;
  const accountDivision = bestRating?.division ?? 0;

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client
      .channel(`match-react:${matchId}`)
      .on('broadcast', { event: 'emoji' }, ({ payload }) => {
        const body = payload as { id: string; emoji: string; name: string };
        if (!body?.id) return;
        setBursts((prev) => [...prev.filter((item) => item.id !== body.id).slice(-6), body]);
        setChatLines((prev) => [...prev, { id: body.id, sender: body.name, text: body.emoji }]);
        window.setTimeout(() => setBursts((prev) => prev.filter((item) => item.id !== body.id)), 2200);
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const body = payload as ChatLine;
        if (!body?.id) return;
        setChatLines((prev) => (prev.some((item) => item.id === body.id) ? prev : [...prev, body]));
      })
      .subscribe();
    reactRef.current = channel;
    return () => {
      reactRef.current = null;
      void client.removeChannel(channel);
    };
  }, [matchId]);

  const sendReaction = (emoji: string) => {
    const body = { id: `${Date.now()}_${emoji}`, emoji, name: auth.displayName };
    setBursts((prev) => [...prev.slice(-6), body]);
    setChatLines((prev) => [...prev, { id: body.id, sender: body.name, text: emoji }]);
    window.setTimeout(() => setBursts((prev) => prev.filter((item) => item.id !== body.id)), 2200);
    void reactRef.current?.send({ type: 'broadcast', event: 'emoji', payload: body });
  };

  const sendChat = () => {
    const text = chatDraft.trim();
    if (!text) return;
    const line: ChatLine = { id: `${Date.now()}_chat`, sender: auth.displayName, text };
    setChatLines((prev) => [...prev, line]);
    setChatDraft('');
    void reactRef.current?.send({ type: 'broadcast', event: 'chat', payload: line });
  };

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
    resumeBlockedAudio,
  } = game;

  useEffect(() => {
    if (phase !== 'reveal' || !currentRound) return;
    setTrackVote(loadTrackVote(currentRound.trackId));
  }, [phase, currentRound]);

  const castTrackVote = (vote: TrackVote) => {
    if (!currentRound || !reveal) return;
    setTrackVote(vote);
    saveTrackVote(currentRound.trackId, vote);
    if (vote !== 'like' || !auth.taste || typeof auth.updateTaste !== 'function') return;
    const name = reveal.artistName;
    const exists = auth.taste.favoriteArtists.some((item) => item.name.toLowerCase() === name.toLowerCase());
    if (exists) return;
    const artist: Source = {
      id: `name:${name}`,
      type: 'artist',
      name,
      image: currentRound.coverUrl,
    };
    void auth.updateTaste({
      ...auth.taste,
      favoriteArtists: [...auth.taste.favoriteArtists, artist].slice(0, 20),
    });
  };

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
      <div className="h-full flex flex-col items-center justify-center gap-3 font-sans">
        <LoadingSpinner size="large" />
        <p className="font-display text-lg font-semibold text-white text-outline">{t('loading')}</p>
      </div>
    );
  }

  const revealed = phase === 'reveal' && reveal !== null;
  const running = audioStatus === 'running';
  const ratio = limitMs > 0 ? timeLeftMs / limitMs : 0;
  const blurPx = revealed ? 0 : phase === 'question' ? Math.round(24 - 12 * (1 - ratio)) : 26;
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
    <div className="h-full relative overflow-hidden font-sans">
      <Confetti burstKey={confettiKey} amount={80} />

      {danger && !reduceMotion && (
        <div aria-hidden="true" className="vignette-danger pointer-events-none fixed inset-0 z-20" />
      )}

      <motion.div
        animate={shake}
        className="h-full w-full max-w-[72rem] mx-auto flex flex-col gap-2 px-3 sm:px-4 py-2 relative z-10"
      >
        {/* Cabecalho enxuto */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <QuitButton onClick={() => setShowQuit(true)} />
            <HudPill>{t('gameRoundShort', { n: roundIndex + 1, total: rounds.length })}</HudPill>
          </div>
          <div className="flex items-center gap-2 min-w-0">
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

        <div className="shrink-0">
          <TimerBar
            getElapsed={getElapsed}
            limitMs={limitMs}
            buffering={buffering}
            running={running || revealed}
            frozenMs={frozenMs}
          />
        </div>

        {/* Area principal sem rolagem */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2 lg:gap-6">
          <div className="relative flex-1 min-h-0 lg:flex-[1.1]">
            <CoverArt
              src={currentRound.coverUrl}
              blurPx={blurPx}
              roundKey={`online-${roundIndex}`}
              visualizerActive={running && !buffering}
            />

            <FloatingPoints
              resultId={resultSeq}
              points={revealed && lastResult?.correct ? lastResult.points : 0}
              multiplier={lastResult?.multiplier ?? 1}
            />
            {bursts.length > 0 && (
              <div className="pointer-events-none absolute left-2 top-2 z-10 flex flex-col gap-1">
                {bursts.map((burst) => (
                  <span
                    key={burst.id}
                    className="rounded-full border-[3px] border-ink bg-white px-2 py-0.5 text-sm font-bold text-ink"
                  >
                    {burst.emoji} {burst.name}
                  </span>
                ))}
              </div>
            )}
            <ReactionToast
              text={revealed && lastResult ? t(lastResult.reaction) : ''}
              correct={lastResult?.correct ?? false}
              resultId={resultSeq}
            />
          </div>

          <div className="shrink-0 lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-2">
            <div className="h-[5.25rem] flex flex-col justify-center">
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
                  trackVote={trackVote}
                  onTrackVote={castTrackVote}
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

      <MatchChatDrawer
        lines={chatLines}
        draft={chatDraft}
        onDraft={setChatDraft}
        onSend={sendChat}
        reactions={REACTIONS}
        onReact={sendReaction}
      />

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
