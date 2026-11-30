import { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { tracksToWarm } from '../audio/liteMode';
import { GameMode, Question, SnippetStart } from '../types/game';
import { GamePhase } from './gameReducer';
import { getSnippetStageIndex, isSnippetAudible, snippetOffsetSeconds } from './rules';

export type RoundStatus = 'idle' | 'preparing' | 'running' | 'blocked' | 'failed';

interface RoundArgs {
  phase: GamePhase;
  roundKey: string;
  question: Question | undefined;
  nextUrls: string[];
  mode: GameMode;
  baseLimitMs: number;
  bonusMs: number;
  paused: boolean;
  /** Onde a prévia começa (padrão: no início). */
  snippetStart?: SnippetStart;
  onTimeout: () => void;
}

export interface RoundSnapshot {
  timeLeftMs: number;
  elapsedMs: number;
  stageIndex: number;
}

/** O relogio interno anda a ~60 Hz (precisao de ms); a UI React so atualiza a ~11 Hz. */
const TICK_MS = 16;
const RENDER_EVERY_MS = 90;

/**
 * Controla audio + cronometro de uma rodada.
 *
 * A ordem e fundamental para evitar o atraso entre o tempo e o som:
 *   1. o audio e preparado (pre-carregado e decodificavel);
 *   2. `play()` so resolve quando o som realmente comecou;
 *   3. so entao o cronometro comeca a contar.
 * Se o audio engasgar (evento `waiting`), o cronometro pausa ate voltar a tocar.
 */
export function useRound(args: RoundArgs) {
  const argsRef = useRef(args);
  argsRef.current = args;

  const [status, setStatus] = useState<RoundStatus>('idle');
  const [buffering, setBuffering] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(args.baseLimitMs);
  const [stageIndex, setStageIndex] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runIdRef = useRef(0);
  const startedKeyRef = useRef<string | null>(null);
  const clockRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const detachRef = useRef<(() => void) | null>(null);
  const elapsedRef = useRef(0);
  const lastTickRef = useRef(0);
  const tickingRef = useRef(false);
  const timeLeftRef = useRef(args.baseLimitMs);
  const stageRef = useRef(0);
  const bufferingRef = useRef(false);
  const lastRenderRef = useRef(0);
  const offsetRef = useRef(0);

  /** `play` com o segundo inicial só quando ele existe, para o caminho padrão ficar idêntico. */
  const playFrom = useCallback((audio: HTMLAudioElement) => {
    const offset = offsetRef.current;
    return offset > 0 ? audioEngine.play(audio, true, offset) : audioEngine.play(audio, true);
  }, []);

  const stopClock = useCallback(() => {
    tickingRef.current = false;
    if (clockRef.current) {
      clearInterval(clockRef.current);
      clockRef.current = null;
    }
  }, []);

  const detachListeners = useCallback(() => {
    detachRef.current?.();
    detachRef.current = null;
  }, []);

  const setBufferingFlag = useCallback((value: boolean) => {
    if (bufferingRef.current === value) return;
    bufferingRef.current = value;
    setBuffering(value);
  }, []);

  const attachListeners = useCallback(
    (audio: HTMLAudioElement) => {
      detachListeners();
      const onWaiting = () => setBufferingFlag(true);
      const onResume = () => setBufferingFlag(false);

      audio.addEventListener('waiting', onWaiting);
      audio.addEventListener('playing', onResume);
      audio.addEventListener('canplay', onResume);
      audio.addEventListener('pause', onResume);
      audio.addEventListener('ended', onResume);

      detachRef.current = () => {
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('playing', onResume);
        audio.removeEventListener('canplay', onResume);
        audio.removeEventListener('pause', onResume);
        audio.removeEventListener('ended', onResume);
      };
    },
    [detachListeners, setBufferingFlag]
  );

  const startClock = useCallback(
    (runId: number) => {
      stopClock();
      let last = performance.now();
      lastTickRef.current = last;
      tickingRef.current = true;

      clockRef.current = setInterval(() => {
        // Defensivo: toda troca de runId (nova rodada/desmontagem) ja chama stopClock() antes,
        // entao um intervalo obsoleto nunca chega a disparar.
        /* v8 ignore start -- @preserve */
        if (runIdRef.current !== runId) {
          stopClock();
          return;
        }
        /* v8 ignore stop -- @preserve */

        const current = argsRef.current;
        if (current.phase !== 'question') {
          stopClock();
          return;
        }

        const now = performance.now();
        const delta = now - last;
        last = now;

        const counting = !current.paused && !bufferingRef.current;
        if (counting) elapsedRef.current += delta;
        tickingRef.current = counting;
        lastTickRef.current = now;

        const limit = current.baseLimitMs + current.bonusMs;
        const left = Math.max(0, limit - elapsedRef.current);
        timeLeftRef.current = left;
        if (left <= 0 || now - lastRenderRef.current >= RENDER_EVERY_MS) {
          lastRenderRef.current = now;
          setTimeLeftMs(left);
        }

        const audio = audioRef.current;
        if (audio) {
          const snippets = current.mode === 'snippets';
          if (snippets) {
            const idx = getSnippetStageIndex(elapsedRef.current);
            if (idx !== stageRef.current) {
              stageRef.current = idx;
              setStageIndex(idx);
              try {
                audio.currentTime = offsetRef.current;
              } catch {
                // sem seek disponivel
              }
            }
          }

          const audible = snippets ? isSnippetAudible(elapsedRef.current) : true;
          const shouldPlay = !current.paused && audible;
          if (shouldPlay && audio.paused && !audio.ended) {
            void audio.play().catch(() => undefined);
          } else if (!shouldPlay && !audio.paused) {
            audio.pause();
          }
        }

        if (left <= 0) {
          stopClock();
          current.onTimeout();
        }
      }, TICK_MS);
    },
    [stopClock]
  );

  // Inicio de rodada: preparar audio -> tocar -> so entao iniciar o cronometro.
  useEffect(() => {
    if (args.phase !== 'question' || !args.question) return;
    if (startedKeyRef.current === args.roundKey) return;
    startedKeyRef.current = args.roundKey;

    const runId = ++runIdRef.current;
    const question = args.question;
    const baseLimit = args.baseLimitMs;

    stopClock();
    const previous = audioRef.current;
    if (previous) audioEngine.stop(previous, 250);
    audioRef.current = null;

    elapsedRef.current = 0;
    timeLeftRef.current = baseLimit;
    stageRef.current = 0;
    bufferingRef.current = false;
    setBuffering(false);
    setStageIndex(0);
    setTimeLeftMs(baseLimit);
    setStatus('preparing');
    const upcoming = tracksToWarm(argsRef.current.nextUrls);
    upcoming.forEach((url) => audioEngine.preload(url));
    if (upcoming[0]) void audioEngine.warm(upcoming[0]);

    void (async () => {
      const audio = await audioEngine.prepare(question.track.preview);
      if (runIdRef.current !== runId) return;

      audioRef.current = audio;
      attachListeners(audio);

      offsetRef.current = snippetOffsetSeconds(
        argsRef.current.snippetStart,
        audio.duration,
        argsRef.current.baseLimitMs
      );
      try {
        await playFrom(audio);
      } catch (error) {
        if (runIdRef.current !== runId) return;
        const blocked = error instanceof DOMException && error.name === 'NotAllowedError';
        setStatus(blocked ? 'blocked' : 'failed');
        return;
      }
      if (runIdRef.current !== runId) return;

      setStatus('running');
      startClock(runId);
    })();
  }, [args.phase, args.roundKey, args.question, args.baseLimitMs, attachListeners, playFrom, startClock, stopClock]);

  // Revelacao: a musica continua tocando enquanto o jogador ve a resposta.
  useEffect(() => {
    if (args.phase !== 'reveal') return;
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused && !audio.ended) {
      if (argsRef.current.mode === 'snippets') {
        try {
          audio.currentTime = offsetRef.current;
        } catch {
          // sem seek disponivel
        }
      }
      void audio.play().catch(() => undefined);
    }
  }, [args.phase]);

  // Limpeza ao desmontar.
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      stopClock();
      detachListeners();
      audioEngine.stop(audioRef.current, 0);
      audioRef.current = null;
      startedKeyRef.current = null;
    };
  }, [stopClock, detachListeners]);

  const resumePlayback = useCallback(async () => {
    const audio = audioRef.current;
    const runId = runIdRef.current;
    if (!audio) return;

    try {
      await playFrom(audio);
    } catch {
      return;
    }
    if (runIdRef.current !== runId) return;

    elapsedRef.current = 0;
    setStatus('running');
    startClock(runId);
  }, [playFrom, startClock]);

  const getSnapshot = useCallback((): RoundSnapshot => {
    const now = performance.now();
    const current = argsRef.current;
    const limit = current.baseLimitMs + current.bonusMs;
    const extra = tickingRef.current && lastTickRef.current > 0 ? Math.max(0, now - lastTickRef.current) : 0;
    const elapsedMs = Math.min(limit, elapsedRef.current + extra);
    const timeLeftMs = Math.max(0, limit - elapsedMs);
    timeLeftRef.current = timeLeftMs;
    return { timeLeftMs, elapsedMs, stageIndex: stageRef.current };
  }, []);

  const stopAudio = useCallback((fadeMs = 0) => {
    audioEngine.stop(audioRef.current, fadeMs);
  }, []);

  return { status, buffering, timeLeftMs, stageIndex, getSnapshot, resumePlayback, stopAudio };
}
