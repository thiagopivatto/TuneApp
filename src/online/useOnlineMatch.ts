import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { audioEngine } from '../audio/audioEngine';
import { tracksToWarm } from '../audio/liteMode';
import { Question, SnippetStart, TrackDetails } from '../types/game';
import {
  OnlineMatch,
  OnlineMatchPlayer,
  OnlineRoundPublic,
  OnlineRoundReveal,
  RANKED_PLAYLISTS,
  RankedPlaylist,
} from '../types/online';
import {
  advanceOnlineMatchRound,
  fetchMatchBundle,
  fetchOnlineRoundReveal,
  finalizeOnlineMatch,
  submitOnlineRoundAnswer,
} from './matchmaking';
import { GameSummary } from '../game/summary';
import { LastResult, PlayerState, RoundAnswer, RoundRecord } from '../game/gameReducer';
import { reactionFor } from '../game/scoring';
import { COUNTDOWN_STEP_MS, MARATHON_MS, REVEAL_MS, snippetOffsetSeconds } from '../game/rules';
import { useAuth } from '../context/AuthContext';

export type OnlinePhase = 'loading' | 'countdown' | 'question' | 'reveal' | 'finished';

interface PendingAnswer { roundIndex: number; answer: string; clientElapsedMs: number; sending: boolean; }

export function useOnlineMatch(matchId: string, onFinish: (summary: GameSummary) => void) {
  const auth = useAuth();
  const [networkStatus, setNetworkStatus] = useState<'connecting' | 'online' | 'reconnecting' | 'offline'>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting'
  );
  const pendingAnswerRef = useRef<PendingAnswer | null>(null);
  const retryPendingRef = useRef<() => void>(() => undefined);

  const [phase, setPhase] = useState<OnlinePhase>('loading');
  const [countdown, setCountdown] = useState(3);
  const [match, setMatch] = useState<OnlineMatch | null>(null);
  const [players, setPlayers] = useState<OnlineMatchPlayer[]>([]);
  const [rounds, setRounds] = useState<OnlineRoundPublic[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);

  const [audioStatus, setAudioStatus] = useState<'loading' | 'running' | 'blocked'>('loading');
  const [buffering, setBuffering] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(10000);
  const [myPick, setMyPick] = useState<string | null>(null);
  const [answeredActors, setAnsweredActors] = useState<string[]>([]);
  const [reveal, setReveal] = useState<OnlineRoundReveal | null>(null);
  const [lastResult, setLastResult] = useState<LastResult | null>(null);
  const [resultSeq, setResultSeq] = useState(0);

  const elapsedRef = useRef(0);
  const lastTickRef = useRef(0);
  const tickingRef = useRef(false);
  const historyRef = useRef<RoundRecord[]>([]);
  const detailsMapRef = useRef<Record<string, TrackDetails>>({});
  const channelRef = useRef<RealtimeChannel | null>(null);
  const revealTriggeredRef = useRef<number>(-1);
  const finishTriggeredRef = useRef(false);
  // Espelha `myPick` de forma sincrona: o relogio da rodada (timeout) precisa saber se o jogador
  // ja respondeu sem depender do fechamento do render em que a rodada comecou.
  const myPickRef = useRef<string | null>(null);
  const marathonStartRef = useRef<number | null>(null);
  const marathonModeRef = useRef(false);
  const [marathonSongLimit, setMarathonSongLimit] = useState<number | null>(null);
  marathonModeRef.current = match?.mode === 'marathon';
  // Ajustes da sala (mesmos do solo): tempo total da maratona e onde a prévia começa a tocar.
  const marathonMsRef = useRef(MARATHON_MS);
  marathonMsRef.current = (match?.settings?.marathonSeconds ?? MARATHON_MS / 1000) * 1000;
  const snippetStartRef = useRef<SnippetStart | undefined>(undefined);
  snippetStartRef.current = match?.settings?.snippetStart ?? 'chorus';

  const currentRound = rounds[roundIndex] ?? null;
  const limitMs =
    match?.mode === 'marathon' && marathonSongLimit !== null ? marathonSongLimit : currentRound?.limitMs ?? 10000;

  const refreshPlayers = useCallback(async () => {
    const bundle = await fetchMatchBundle(matchId);
    if (bundle.players.length > 0) setPlayers(bundle.players);
    if (bundle.match) setMatch(bundle.match);
  }, [matchId]);

  /* --------------------- Carregamento inicial + Realtime ------------------ */
  useEffect(() => {
    let active = true;
    void fetchMatchBundle(matchId).then((bundle) => {
      if (!active || !bundle.match) return;
      setMatch(bundle.match);
      setPlayers(bundle.players);
      setRounds(bundle.rounds);
      setRoundIndex(bundle.match.currentRound ?? 0);
      const previews = tracksToWarm(bundle.rounds.slice(0, 3).map((r) => r.previewUrl));
      previews.forEach((url) => audioEngine.preload(url));
      if (previews[0]) void audioEngine.warm(previews[0]);
      setPhase('countdown');
    });

    if (!supabase) return;
    const channel = supabase
      .channel(`match-play:${matchId}`)
      .on('broadcast', { event: 'player_answered' }, ({ payload }) => {
        const actor = String((payload as { actorKey?: string })?.actorKey ?? '');
        if (actor) {
          setAnsweredActors((prev) => (prev.includes(actor) ? prev : [...prev, actor]));
        }
      })
      .on('broadcast', { event: 'round_reveal' }, ({ payload }) => {
        const data = payload as { roundIndex: number; reveal: OnlineRoundReveal };
        if (data && typeof data.roundIndex === 'number') {
          // Sempre a versao mais recente: o canal e registrado uma unica vez por partida.
          applyRevealRef.current(data.reveal);
        }
      })
      .on('broadcast', { event: 'round_advance' }, ({ payload }) => {
        const nextIdx = Number((payload as { nextRound?: number })?.nextRound ?? 0);
        moveToRoundRef.current(nextIdx);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setNetworkStatus('online');
          retryPendingRef.current();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setNetworkStatus(typeof navigator !== 'undefined' && navigator.onLine ? 'reconnecting' : 'offline');
        }
      });

    channelRef.current = channel;
    return () => {
      active = false;
      channelRef.current = null;
      audioEngine.stopAll();
      if (supabase) void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  useEffect(() => {
    const onOffline = () => setNetworkStatus('offline');
    const onOnline = () => {
      setNetworkStatus('reconnecting');
      retryPendingRef.current();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  /* -------------------------- Contagem inicial ---------------------------- */
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown > 0) {
      const id = setTimeout(() => setCountdown((c) => c - 1), COUNTDOWN_STEP_MS);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => setPhase('question'), COUNTDOWN_STEP_MS);
    return () => clearTimeout(id);
  }, [phase, countdown]);

  /* -------------------- Revelacao e Historico da Rodada ------------------- */
  const applyReveal = useCallback(
    (rev: OnlineRoundReveal) => {
      // Revelacao ja aplicada (ex.: broadcast do outro jogador chegando depois da nossa).
      if (revealTriggeredRef.current === rev.roundIndex && phase === 'reveal') return;
      revealTriggeredRef.current = rev.roundIndex;
      setReveal(rev);
      setPhase('reveal');
      void refreshPlayers();

      const rd = rounds[rev.roundIndex];
      if (rd) {
        detailsMapRef.current[rd.trackId] = {
          albumTitle: rev.albumTitle,
          albumCover: rd.coverUrl,
          year: rev.releaseYear ?? undefined,
        };

        const qObj: Question = {
          id: `${rd.trackId}-${rev.roundIndex}`,
          kind: rd.kind,
          options: rd.options,
          correctAnswer: rev.correctAnswer,
          track: {
            id: rd.trackId,
            title: rev.title,
            preview: rd.previewUrl,
            artist: { id: '0', name: rev.artistName },
            album: { id: '0', title: rev.albumTitle, cover: rd.coverUrl },
            rank: 0,
          },
        };

        const mappedAnswers: RoundAnswer[] = players.map((p, idx) => {
          const found = rev.answers.find((a) => a.actorKey === p.actorKey);
          return {
            playerId: idx,
            answer: found?.answer ?? null,
            correct: Boolean(found?.correct),
            timedOut: !found || found.answer === null,
            points: Number(found?.points ?? 0),
            multiplier: Number(found?.multiplier ?? 1),
            timeLeftMs: Math.max(0, rd.limitMs - Number(found?.elapsedMs ?? rd.limitMs)),
            elapsedMs: Number(found?.elapsedMs ?? rd.limitMs),
          };
        });

        const existingIdx = historyRef.current.findIndex((h) => h.question.id === qObj.id);
        if (existingIdx >= 0) {
          historyRef.current[existingIdx] = { question: qObj, answers: mappedAnswers };
        } else {
          historyRef.current.push({ question: qObj, answers: mappedAnswers });
        }

        const myEntry = rev.answers.find((a) => a.actorKey === auth.actorKey);
        const myIndex = Math.max(0, players.findIndex((p) => p.actorKey === auth.actorKey));
        const myCombo = myEntry?.correct ? (players[myIndex]?.combo ?? 0) + 1 : 0;
        const elapsed = myEntry?.elapsedMs ?? rd.limitMs;
        const left = Math.max(0, rd.limitMs - elapsed);

        setResultSeq((seq) => {
          const nextSeq = seq + 1;
          setLastResult({
            id: nextSeq,
            playerId: myIndex,
            correct: Boolean(myEntry?.correct),
            timedOut: !myEntry || myEntry.answer === null,
            points: Number(myEntry?.points ?? 0),
            multiplier: Number(myEntry?.multiplier ?? 1),
            combo: myCombo,
            reaction: reactionFor(
              Boolean(myEntry?.correct),
              !myEntry || myEntry.answer === null,
              left,
              rd.limitMs,
              myCombo
            ),
          });
          return nextSeq;
        });
      }
    },
    [phase, refreshPlayers, rounds, players, auth.actorKey]
  );
  const applyRevealRef = useRef(applyReveal);
  applyRevealRef.current = applyReveal;

  const triggerReveal = useCallback(
    async (idx: number) => {
      try {
        const rev = await fetchOnlineRoundReveal(matchId, idx);
        applyReveal(rev);
        await channelRef.current?.send({
          type: 'broadcast',
          event: 'round_reveal',
          payload: { roundIndex: idx, reveal: rev },
        });
      } catch {
        // Outra instancia ja revelou ou rede oscilou.
      }
    },
    [matchId, applyReveal]
  );

  /* --------------------- Reproducao de Audio + Relogio -------------------- */
  useEffect(() => {
    if (phase !== 'question' || !currentRound) return;

    if (marathonModeRef.current && marathonStartRef.current === null) {
      marathonStartRef.current = performance.now();
    }
    const songLimit = marathonModeRef.current
      ? Math.max(0, marathonMsRef.current - (performance.now() - marathonStartRef.current!))
      : currentRound.limitMs;
    if (marathonModeRef.current) setMarathonSongLimit(songLimit);

    elapsedRef.current = 0;
    setTimeLeftMs(songLimit);
    setMyPick(null);
    myPickRef.current = null;
    setAnsweredActors([]);
    setReveal(null);
    setAudioStatus('loading');
    setBuffering(false);
    pendingAnswerRef.current = null;

    tracksToWarm(rounds.slice(roundIndex + 1, roundIndex + 3).map((r) => r.previewUrl)).forEach((url) =>
      audioEngine.preload(url)
    );

    let cancelled = false;
    let clockId: ReturnType<typeof setInterval> | null = null;
    let lastTick = performance.now();
    let isBuffering = false;
    let currentAudio: HTMLAudioElement | null = null;

    const onWaiting = () => {
      isBuffering = true;
      if (!cancelled) setBuffering(true);
    };
    const onPlaying = () => {
      isBuffering = false;
      if (!cancelled) setBuffering(false);
    };

    audioEngine.stopAll();
    void audioEngine
      .prepare(currentRound.previewUrl)
      .then(async (audio) => {
        if (cancelled) return;
        currentAudio = audio;
        audio.addEventListener('waiting', onWaiting);
        audio.addEventListener('playing', onPlaying);
        const start = snippetStartRef.current;
        if (start && start !== 'start') {
          try {
            audio.currentTime = snippetOffsetSeconds(start, audio.duration, currentRound.limitMs);
          } catch {
            // Sem seek disponível: a prévia toca desde o início.
          }
        }
        await audioEngine.play(audio);
        if (cancelled) return;
        setAudioStatus('running');
        lastTick = performance.now();
        lastTickRef.current = lastTick;
        tickingRef.current = true;
        elapsedRef.current = 0;
        clockId = setInterval(() => {
          const now = performance.now();
          const dt = now - lastTick;
          lastTick = now;
          const counting = !isBuffering;
          if (counting) elapsedRef.current = Math.min(songLimit, elapsedRef.current + dt);
          tickingRef.current = counting;
          lastTickRef.current = now;
          const remaining = Math.max(0, songLimit - elapsedRef.current);
          setTimeLeftMs(remaining);
          if (songLimit <= 0 || remaining <= 0) {
            if (clockId) clearInterval(clockId);
            void handleTimeout(roundIndex, songLimit);
          }
        }, 16);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const blocked = err instanceof DOMException && err.name === 'NotAllowedError';
        setAudioStatus(blocked ? 'blocked' : 'running');
      });

    return () => {
      cancelled = true;
      tickingRef.current = false;
      if (clockId) clearInterval(clockId);
      if (currentAudio) {
        currentAudio.removeEventListener('waiting', onWaiting);
        currentAudio.removeEventListener('playing', onPlaying);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundIndex, currentRound?.trackId]);

  const handleTimeout = async (idx: number, maxMs: number) => {
    if (myPickRef.current === null) {
      try {
        await submitOnlineRoundAnswer({
          matchId,
          roundIndex: idx,
          actorKey: auth.actorKey,
          answer: null,
          clientElapsedMs: maxMs,
        });
      } catch {
        // Ignora se ja submeteu.
      }
    }
    await triggerReveal(idx);
  };

  const retryPendingAnswer = useCallback(async () => {
    const pending = pendingAnswerRef.current;
    if (!pending || pending.sending || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    pending.sending = true;
    try {
      let response: Awaited<ReturnType<typeof submitOnlineRoundAnswer>> | null = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          response = await submitOnlineRoundAnswer({
            matchId,
            roundIndex: pending.roundIndex,
            actorKey: auth.actorKey,
            answer: pending.answer,
            clientElapsedMs: pending.clientElapsedMs,
          });
          break;
        } catch (error) {
          if (attempt === 2) throw error;
          await new Promise<void>((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)));
        }
      }
      if (!response) return;
      if (pendingAnswerRef.current === pending) pendingAnswerRef.current = null;
      setNetworkStatus('online');
      if (response.allAnswered) await triggerReveal(pending.roundIndex);
    } catch {
      setNetworkStatus(typeof navigator !== 'undefined' && navigator.onLine ? 'reconnecting' : 'offline');
    } finally {
      pending.sending = false;
    }
  }, [matchId, auth.actorKey, triggerReveal]);
  retryPendingRef.current = () => void retryPendingAnswer();

  const selectOption = useCallback(
    async (option: string) => {
      if (phase !== 'question' || !currentRound || myPickRef.current !== null || myPick !== null) return;
      const now = performance.now();
      const extra = tickingRef.current && lastTickRef.current > 0 ? Math.max(0, now - lastTickRef.current) : 0;
      const snapMs = Math.round(Math.min(currentRound.limitMs, elapsedRef.current + extra));
      myPickRef.current = option;
      setMyPick(option);
      setTimeLeftMs(Math.max(0, currentRound.limitMs - snapMs));
      setAnsweredActors((prev) => (prev.includes(auth.actorKey) ? prev : [...prev, auth.actorKey]));

      void channelRef.current?.send({
        type: 'broadcast',
        event: 'player_answered',
        payload: { actorKey: auth.actorKey },
      });

      pendingAnswerRef.current = { roundIndex, answer: option, clientElapsedMs: snapMs, sending: false };
      void retryPendingAnswer();
    },
    [phase, currentRound, myPick, auth.actorKey, matchId, roundIndex, retryPendingAnswer]
  );

  /* ---------------------- Avanco de Rodada e Finalizacao ------------------ */
  const moveToRound = useCallback(
    (nextIdx: number) => {
      if (nextIdx >= rounds.length) {
        if (finishTriggeredRef.current) return;
        finishTriggeredRef.current = true;
        setPhase('finished');
        audioEngine.stopAll();

        void (async () => {
          // Se a partida já foi reaberta (revanche) ou a rede falhou, o resumo usa os jogadores que já temos.
          const finalPlayers = await finalizeOnlineMatch(matchId).catch(() => [] as OnlineMatchPlayer[]);
          await auth.refreshProfile();
          auth.setPresenceActivity('online');

          const effectivePlayers = finalPlayers.length > 0 ? finalPlayers : players;
          // Durante a partida o indice do jogador segue a ordem de entrada; no fim a lista vem por colocacao.
          // Refaz o indice de cada resposta pelo actorKey para nao trocar quem acertou com quem errou.
          const finalHistory = historyRef.current.map((entry) => ({
            ...entry,
            answers: entry.answers
              .map((answer) => {
                const actorKey = players[answer.playerId]?.actorKey;
                const finalIdx = effectivePlayers.findIndex((p) => p.actorKey === actorKey);
                return finalIdx >= 0 ? { ...answer, playerId: finalIdx } : answer;
              })
              .sort((a, b) => a.playerId - b.playerId),
          }));
          const playerStates: PlayerState[] = effectivePlayers.map((p, idx) => ({
            id: idx,
            name: p.displayName,
            score: p.score,
            combo: p.combo,
            bestCombo: p.bestCombo,
            correct: p.correct,
            wrong: Math.max(0, rounds.length - p.correct),
            answered: rounds.length,
            lives: 0,
            powerUps: { fifty: 0, skip: 0, time: 0, double: 0 },
            doubleNext: false,
            fastestMs: p.fastestMs,
          }));

          const plKey = match?.playlist;
          const prevMatches =
            plKey && RANKED_PLAYLISTS.includes(plKey as RankedPlaylist)
              ? auth.ratings[plKey as RankedPlaylist].matchesPlayed
              : 0;

          const src = match?.selectedSource ?? { id: '0', type: 'chart', name: 'Online Match' };
          const summary: GameSummary = {
            session: {
              source: src,
              label: src.name,
              image: src.image,
              settings: {
                mode: match?.mode ?? 'classic',
                difficulty: match?.difficulty ?? 'medium',
                questionsCount: rounds.length,
                multiplayer: 'duel',
                playerNames: effectivePlayers.map((p) => p.displayName),
              },
              questions: finalHistory.map((h) => h.question),
              spares: [],
            },
            players: playerStates,
            history: finalHistory,
            perfect: false,
            perfectBonus: 0,
            winnerId: effectivePlayers.findIndex((p) => p.placement === 1),
            totalQuestions: rounds.length,
            details: detailsMapRef.current,
            online: {
              matchId,
              code: match?.code ?? '',
              playlist: match?.playlist ?? 'casual',
              isRanked: Boolean(match?.isRanked),
              selfActorKey: auth.actorKey,
              hostActorKey: match?.hostActorKey,
              players: effectivePlayers,
              matchesPlayedAfter: prevMatches + 1,
            },
          };

          onFinish(summary);
        })();
        return;
      }

      setRoundIndex((cur) => (cur < nextIdx ? nextIdx : cur));
      setPhase('question');
    },
    [rounds.length, matchId, auth, players, match, onFinish]
  );
  const moveToRoundRef = useRef(moveToRound);
  moveToRoundRef.current = moveToRound;

  const requestNextRound = useCallback(async () => {
    const clockOver =
      match?.mode === 'marathon' &&
      marathonStartRef.current !== null &&
      performance.now() - marathonStartRef.current >= marathonMsRef.current;
    const nextIdx = clockOver ? rounds.length : roundIndex + 1;
    if (nextIdx < rounds.length) {
      await advanceOnlineMatchRound(matchId, nextIdx);
    }
    await channelRef.current?.send({
      type: 'broadcast',
      event: 'round_advance',
      payload: { nextRound: nextIdx },
    });
    moveToRound(nextIdx);
  }, [roundIndex, rounds.length, matchId, match, moveToRound]);

  useEffect(() => {
    if (phase !== 'reveal') return;
    const id = setTimeout(() => {
      if (!match || match.hostActorKey === auth.actorKey || roundIndex + 1 >= rounds.length) {
        void requestNextRound();
      }
    }, REVEAL_MS);
    return () => clearTimeout(id);
  }, [phase, match, auth.actorKey, roundIndex, rounds.length, requestNextRound]);

  const resumeBlockedAudio = useCallback(async () => {
    if (!currentRound) return;
    const audio = await audioEngine.prepare(currentRound.previewUrl);
    await audioEngine.play(audio);
    setAudioStatus('running');
  }, [currentRound]);

  return {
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
    getElapsed: () => {
      const now = performance.now();
      const extra = tickingRef.current && lastTickRef.current > 0 ? Math.max(0, now - lastTickRef.current) : 0;
      return Math.min(limitMs, elapsedRef.current + extra);
    },
    selectOption,
    requestNextRound,
    resumeBlockedAudio,
  };
}
