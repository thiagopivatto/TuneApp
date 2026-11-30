// Camada falsa de Web Audio / HTMLAudioElement para os testes do grupo g2.
import { vi } from 'vitest';

/* -------------------------------------------------------------------------- */
/* <audio> falso                                                              */
/* -------------------------------------------------------------------------- */

export class FakeAudioElement extends EventTarget {
  src = '';
  preload = '';
  crossOrigin: string | null = null;
  volume = 1;
  muted = false;
  paused = true;
  ended = false;
  readyState = 0;
  error: unknown = null;
  /** Duração do preview em segundos (NaN até o navegador saber). */
  duration = Number.NaN;
  private _currentTime = 0;
  /** Quando true, atribuir `currentTime` lanca (simula navegador sem metadados). */
  throwOnSeek = false;
  /** Historico de valores atribuidos a currentTime. */
  seeks: number[] = [];

  load = vi.fn();
  pause = vi.fn(() => {
    this.paused = true;
  });
  play = vi.fn(async () => {
    this.paused = false;
  });

  get currentTime(): number {
    return this._currentTime;
  }

  set currentTime(value: number) {
    if (this.throwOnSeek) throw new Error('InvalidStateError');
    this._currentTime = value;
    this.seeks.push(value);
  }

  emit(type: string): void {
    this.dispatchEvent(new Event(type));
  }

  asElement(): HTMLAudioElement {
    return this as unknown as HTMLAudioElement;
  }
}

export interface FakeAudioController {
  /** Todos os elementos criados via `new Audio()`, em ordem. */
  instances: FakeAudioElement[];
  /** Gancho chamado logo apos a criacao de cada elemento (para configurar readyState, error, etc.). */
  onCreate: ((el: FakeAudioElement, index: number) => void) | null;
}

/** Substitui `Audio` global por FakeAudioElement. */
export function installFakeAudioElement(): FakeAudioController {
  const controller: FakeAudioController = { instances: [], onCreate: null };
  class TrackedAudio extends FakeAudioElement {
    constructor() {
      super();
      controller.instances.push(this);
      controller.onCreate?.(this, controller.instances.length - 1);
    }
  }
  vi.stubGlobal('Audio', TrackedAudio);
  return controller;
}

/** Cria um elemento falso avulso, ja com a interface HTMLAudioElement. */
export function makeAudio(overrides: Partial<FakeAudioElement> = {}): FakeAudioElement {
  const el = new FakeAudioElement();
  Object.assign(el, overrides);
  return el;
}

/* -------------------------------------------------------------------------- */
/* AudioContext falso                                                         */
/* -------------------------------------------------------------------------- */

export class FakeAudioParam {
  value = 1;
  cancelScheduledValues = vi.fn();
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
}

export class FakeGainNode {
  gain = new FakeAudioParam();
  connect = vi.fn();
}

export class FakeAnalyserNode {
  fftSize = 2048;
  smoothingTimeConstant = 0;
  connect = vi.fn();
}

export class FakeMediaSourceNode {
  connect = vi.fn();
  constructor(public element: unknown) {}
}

export class FakeAudioContext {
  state: 'running' | 'suspended' | 'closed' = 'running';
  currentTime = 12;
  destination = { kind: 'destination' };
  gains: FakeGainNode[] = [];
  analysers: FakeAnalyserNode[] = [];
  sources: FakeMediaSourceNode[] = [];
  throwOnSource = false;
  resumeRejects = false;

  resume = vi.fn(async () => {
    if (this.resumeRejects) throw new Error('resume bloqueado');
    this.state = 'running';
  });

  createGain(): GainNode {
    const node = new FakeGainNode();
    this.gains.push(node);
    return node as unknown as GainNode;
  }

  createAnalyser(): AnalyserNode {
    const node = new FakeAnalyserNode();
    this.analysers.push(node);
    return node as unknown as AnalyserNode;
  }

  createMediaElementSource(element: unknown): MediaElementAudioSourceNode {
    if (this.throwOnSource) throw new Error('InvalidStateError');
    const node = new FakeMediaSourceNode(element);
    this.sources.push(node);
    return node as unknown as MediaElementAudioSourceNode;
  }
}

export interface FakeContextOptions {
  /** Estado inicial do contexto. */
  state?: FakeAudioContext['state'];
  /** Construtor lanca (ex.: limite de contextos atingido). */
  throwOnConstruct?: boolean;
  /** Qual global expoe o construtor. */
  via?: 'AudioContext' | 'webkitAudioContext';
}

export interface FakeContextController {
  contexts: FakeAudioContext[];
  Ctor: new () => FakeAudioContext;
}

/** Instala um AudioContext falso (ou webkitAudioContext). */
export function installFakeAudioContext(options: FakeContextOptions = {}): FakeContextController {
  const { state = 'running', throwOnConstruct = false, via = 'AudioContext' } = options;
  const contexts: FakeAudioContext[] = [];
  class TrackedContext extends FakeAudioContext {
    constructor() {
      super();
      if (throwOnConstruct) throw new Error('AudioContext indisponivel');
      this.state = state;
      contexts.push(this);
    }
  }
  if (via === 'webkitAudioContext') {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', TrackedContext);
  } else {
    vi.stubGlobal('webkitAudioContext', undefined);
    vi.stubGlobal('AudioContext', TrackedContext);
  }
  return { contexts, Ctor: TrackedContext };
}

/** Remove qualquer AudioContext (nem padrao nem webkit). */
export function removeAudioContext(): void {
  vi.stubGlobal('AudioContext', undefined);
  vi.stubGlobal('webkitAudioContext', undefined);
}

/** Recarrega os modulos de audio (estado interno limpo) e devolve as APIs. */
export async function loadAudioModules() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, blob: async () => new Blob() }))
  );
  vi.resetModules();
  const engine = await import('../../src/audio/audioEngine');
  const context = await import('../../src/audio/context');
  return { audioEngine: engine.audioEngine, ...context };
}
