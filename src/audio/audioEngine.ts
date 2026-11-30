import { getAudioContext } from './context';

interface GraphNodes {
  source: MediaElementAudioSourceNode;
  gain: GainNode;
}

type ReadyResult = 'ready' | 'error' | 'timeout';

const MAX_POOL = 10;
const MAX_BLOBS = 8;
const PREPARE_TIMEOUT_MS = 5000;
const PLAY_TIMEOUT_MS = 4000;

/**
 * Motor de audio dos previews.
 *
 * - Mantem um pool de elementos <audio> pre-carregados, para a musica sair instantaneamente.
 * - `play()` so resolve quando a reproducao realmente comecou, permitindo iniciar o cronometro
 *   exatamente nesse momento (corrige o atraso entre o tempo e o som).
 * - Liga cada elemento a um AnalyserNode (quando possivel) para o visualizador de audio.
 */
class AudioEngine {
  private pool = new Map<string, HTMLAudioElement>();
  private nodes = new WeakMap<HTMLAudioElement, GraphNodes>();
  private fadeTimers = new WeakMap<HTMLAudioElement, ReturnType<typeof setTimeout>>();
  private blobs = new Map<string, string>();
  private blobOrder: string[] = [];
  private blobPending = new Set<string>();
  private analyser: AnalyserNode | null = null;
  private master: GainNode | null = null;
  private level = 1;

  setVolume(volumePercent: number, muted: boolean): void {
    this.level = muted ? 0 : Math.max(0, Math.min(1, volumePercent / 100));
    if (this.master) this.master.gain.value = this.level;
    this.pool.forEach((audio) => {
      if (!this.nodes.has(audio)) audio.volume = this.level;
    });
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  preload(url: string): HTMLAudioElement {
    const existing = this.pool.get(url);
    if (existing) {
      // Atualiza a ordem para manter o elemento recente no pool.
      this.pool.delete(url);
      this.pool.set(url, existing);
      void this.remember(url);
      return existing;
    }

    const audio = this.createElement(this.cachedSrc(url), true);
    this.pool.set(url, audio);
    this.evict();
    void this.remember(url);
    return audio;
  }

  /** Garante que o audio esteja carregado o suficiente para tocar sem engasgar. */
  async prepare(url: string): Promise<HTMLAudioElement> {
    const audio = this.preload(url);
    if (audio.readyState >= 3) return audio;

    const result = await this.waitReady(audio);
    if (result === 'error' && audio.crossOrigin) {
      // Fallback sem CORS: toca normalmente, apenas sem visualizador real.
      audio.pause();
      const fallback = this.createElement(url, false);
      this.pool.set(url, fallback);
      await this.waitReady(fallback);
      return fallback;
    }
    return audio;
  }

  /** Aquece o decoder tocando mudo por um instante (chamar apos um gesto do usuario). */
  async warm(url: string): Promise<void> {
    try {
      const audio = await this.prepare(url);
      if (!audio.paused) return;
      audio.muted = true;
      await audio.play();
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
    } catch {
      // Aquecimento e apenas uma otimizacao.
    }
  }

  /** Resolve somente quando a reproducao comecou (ou rejeita se foi bloqueada). */
  async play(audio: HTMLAudioElement, fromStart = true, offsetSeconds = 0): Promise<void> {
    this.clearFade(audio);
    this.connect(audio);
    this.resetLevel(audio);
    audio.muted = false;

    if (fromStart) {
      try {
        audio.currentTime = Math.max(0, offsetSeconds);
      } catch {
        // Alguns navegadores recusam seek antes dos metadados.
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, PLAY_TIMEOUT_MS);
    });

    try {
      await Promise.race([audio.play(), timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  stop(audio: HTMLAudioElement | null, fadeMs = 0): void {
    if (!audio) return;
    this.clearFade(audio);

    if (fadeMs <= 0 || audio.paused) {
      audio.pause();
      this.resetLevel(audio);
      return;
    }

    const entry = this.nodes.get(audio);
    const ctx = getAudioContext();

    if (entry && ctx) {
      const gain = entry.gain.gain;
      const now = ctx.currentTime;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + fadeMs / 1000);
    } else {
      const startVolume = audio.volume;
      const steps = 8;
      let step = 0;
      const interval = setInterval(() => {
        step += 1;
        audio.volume = Math.max(0, startVolume * (1 - step / steps));
        if (step >= steps) clearInterval(interval);
      }, fadeMs / steps);
    }

    this.fadeTimers.set(
      audio,
      setTimeout(() => {
        audio.pause();
        this.resetLevel(audio);
      }, fadeMs + 20)
    );
  }

  stopAll(): void {
    this.pool.forEach((audio) => this.stop(audio, 0));
  }

  private cachedSrc(url: string): string {
    return this.blobs.get(url) ?? url;
  }

  /** Baixa o preview uma vez e reaproveita até 8 blobs. Falha de rede não interrompe o jogo. */
  private async remember(url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) return;
    if (this.blobs.has(url) || this.blobPending.has(url)) return;
    if (typeof URL.createObjectURL !== 'function') return;
    this.blobPending.add(url);
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const objectUrl = URL.createObjectURL(await response.blob());
      this.blobs.set(url, objectUrl);
      this.blobOrder.push(url);
      const audio = this.pool.get(url);
      if (audio?.paused) {
        audio.src = objectUrl;
        audio.load();
      }
      while (this.blobOrder.length > MAX_BLOBS) {
        const oldest = this.blobOrder[0];
        const playing = this.pool.get(oldest);
        if (playing && !playing.paused) break;
        this.blobOrder.shift();
        const gone = this.blobs.get(oldest) ?? '';
        this.blobs.delete(oldest);
        URL.revokeObjectURL(gone);
      }
    } catch {
      // Sem cache: o elemento continua na URL original.
    } finally {
      this.blobPending.delete(url);
    }
  }

  private createElement(url: string, withCors: boolean): HTMLAudioElement {
    const audio = new Audio();
    audio.preload = 'auto';
    if (withCors) audio.crossOrigin = 'anonymous';
    audio.src = url;
    audio.volume = this.level;
    audio.load();
    return audio;
  }

  private evict(): void {
    while (this.pool.size > MAX_POOL) {
      const oldestKey = this.pool.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.pool.get(oldestKey);
      if (oldest && !oldest.paused) break;
      oldest?.pause();
      this.pool.delete(oldestKey);
    }
  }

  private waitReady(audio: HTMLAudioElement): Promise<ReadyResult> {
    return new Promise((resolve) => {
      if (audio.readyState >= 3) {
        resolve('ready');
        return;
      }
      if (audio.error) {
        resolve('error');
        return;
      }

      const cleanup = () => {
        clearTimeout(timer);
        audio.removeEventListener('canplaythrough', onReady);
        audio.removeEventListener('error', onError);
      };
      const onReady = () => {
        cleanup();
        resolve('ready');
      };
      const onError = () => {
        cleanup();
        resolve('error');
      };
      const timer = setTimeout(() => {
        cleanup();
        resolve('timeout');
      }, PREPARE_TIMEOUT_MS);

      audio.addEventListener('canplaythrough', onReady);
      audio.addEventListener('error', onError);
    });
  }

  private clearFade(audio: HTMLAudioElement): void {
    const timer = this.fadeTimers.get(audio);
    if (timer) {
      clearTimeout(timer);
      this.fadeTimers.delete(audio);
    }
  }

  private resetLevel(audio: HTMLAudioElement): void {
    const entry = this.nodes.get(audio);
    if (entry) {
      entry.gain.gain.cancelScheduledValues(0);
      entry.gain.gain.value = 1;
      audio.volume = 1;
    } else {
      audio.volume = this.level;
    }
  }

  private ensureGraph(ctx: AudioContext): void {
    if (this.analyser && this.master) return;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.8;

    const master = ctx.createGain();
    master.gain.value = this.level;

    analyser.connect(master);
    master.connect(ctx.destination);

    this.analyser = analyser;
    this.master = master;
  }

  private connect(audio: HTMLAudioElement): void {
    if (this.nodes.has(audio)) return;
    if (audio.crossOrigin !== 'anonymous') return;

    const ctx = getAudioContext();
    // So conectamos ao grafo com o contexto ativo; contexto suspenso deixaria o audio mudo.
    if (!ctx || ctx.state !== 'running') return;

    try {
      this.ensureGraph(ctx);
      const source = ctx.createMediaElementSource(audio);
      const gain = ctx.createGain();
      source.connect(gain);
      gain.connect(this.analyser as AnalyserNode);
      this.nodes.set(audio, { source, gain });
    } catch {
      // Sem visualizador real: o audio continua tocando normalmente pelo elemento.
    }
  }
}

export const audioEngine = new AudioEngine();
