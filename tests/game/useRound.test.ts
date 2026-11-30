import { act, renderHook } from '@testing-library/react';
import type { Question, Track } from '../../src/types/game';
import { useRound } from '../../src/game/useRound';
import { FakeAudioElement } from '../helpers/g2-audio';

const engine = vi.hoisted(() => ({
  prepare: vi.fn(),
  play: vi.fn(),
  stop: vi.fn(),
  preload: vi.fn(),
  warm: vi.fn(),
}));

vi.mock('../../src/audio/audioEngine', () => ({ audioEngine: engine }));

type RoundArgs = Parameters<typeof useRound>[0];

const BASE = 20000;

function makeTrack(id: string): Track {
  return {
    id,
    title: `Faixa ${id}`,
    preview: `http://cdn/${id}.mp3`,
    artist: { id: 'a', name: 'Artista' },
    album: { id: 'b', title: 'Album', cover: '' },
    rank: 1,
  };
}

function makeQuestion(id: string): Question {
  return {
    id,
    track: makeTrack(id),
    kind: 'title',
    options: ['a', 'b', 'c', 'd'],
    correctAnswer: `Faixa ${id}`,
  };
}

function makeArgs(overrides: Partial<RoundArgs> = {}): RoundArgs {
  return {
    phase: 'question',
    roundKey: 'r1',
    question: makeQuestion('1'),
    nextUrls: ['http://cdn/next1.mp3', 'http://cdn/next2.mp3'],
    mode: 'classic',
    baseLimitMs: BASE,
    bonusMs: 0,
    paused: false,
    onTimeout: vi.fn(),
    ...overrides,
  };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Deixa as microtarefas da cadeia prepare -> play -> running terminarem. */
async function flush(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function notAllowed(): DOMException {
  return new DOMException('bloqueado', 'NotAllowedError');
}

let audio: FakeAudioElement;

/** Renderiza o hook e permite trocar props mantendo as demais. */
function mount(initial: Partial<RoundArgs> = {}) {
  let props = makeArgs(initial);
  const hook = renderHook((p: RoundArgs) => useRound(p), { initialProps: props });
  return {
    ...hook,
    update(overrides: Partial<RoundArgs>) {
      props = { ...props, ...overrides };
      hook.rerender(props);
    },
    get props() {
      return props;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now());

  audio = new FakeAudioElement();
  engine.prepare.mockReset();
  engine.play.mockReset();
  engine.stop.mockReset();
  engine.preload.mockReset();
  engine.warm.mockReset();
  engine.warm.mockResolvedValue(undefined);
  engine.prepare.mockImplementation(async () => audio.asElement());
  engine.play.mockImplementation(async (el: FakeAudioElement) => {
    el.paused = false;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useRound: inicio da rodada', () => {
  it('fora da fase question fica ocioso e nao toca nada', async () => {
    const { result } = mount({ phase: 'reveal' });
    await flush();

    expect(result.current.status).toBe('idle');
    expect(result.current.timeLeftMs).toBe(BASE);
    expect(result.current.buffering).toBe(false);
    expect(result.current.stageIndex).toBe(0);
    expect(engine.prepare).not.toHaveBeenCalled();
  });

  it('na fase question sem pergunta fica ocioso', async () => {
    const { result } = mount({ question: undefined });
    await flush();

    expect(result.current.status).toBe('idle');
    expect(engine.prepare).not.toHaveBeenCalled();
  });

  it('prepara o audio, toca e so entao entra em running, pre-carregando as proximas faixas', async () => {
    const prepare = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(prepare.promise);
    const { result } = mount();

    expect(result.current.status).toBe('preparing');
    expect(engine.prepare).toHaveBeenCalledWith('http://cdn/1.mp3');
    expect(engine.play).not.toHaveBeenCalled();
    expect(engine.preload.mock.calls.map(([url]) => url)).toEqual([
      'http://cdn/next1.mp3',
      'http://cdn/next2.mp3',
    ]);
    expect(engine.warm).toHaveBeenCalledWith('http://cdn/next1.mp3');
    expect(vi.getTimerCount()).toBe(0); // cronometro ainda nao comecou

    prepare.resolve(audio.asElement());
    await flush();

    expect(engine.play).toHaveBeenCalledWith(audio, true);
    expect(result.current.status).toBe('running');
    expect(vi.getTimerCount()).toBe(1);
    expect(engine.preload.mock.calls.map(([url]) => url)).toEqual([
      'http://cdn/next1.mp3',
      'http://cdn/next2.mp3',
    ]);
  });

  it('sem ajuste toca do inicio, exatamente como sempre (play so com 2 argumentos)', async () => {
    mount();
    await flush();
    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(engine.play.mock.calls[0]).toEqual([audio, true]);
  });

  it('com "refrao" a previa comeca depois do inicio, deixando audio para a rodada', async () => {
    audio.duration = 30;
    mount({ snippetStart: 'chorus', baseLimitMs: 10_000 });
    await flush();
    const [, fromStart, offset] = engine.play.mock.calls[0];
    expect(fromStart).toBe(true);
    expect(offset).toBeCloseTo(10.5);
  });

  it('com "meio" e rodada longa o deslocamento encolhe para o audio nao acabar antes do relogio', async () => {
    audio.duration = 30;
    mount({ snippetStart: 'chorus', baseLimitMs: 22_000 });
    await flush();
    const offset = (engine.play.mock.calls[0][2] as number | undefined) ?? 0;
    expect(offset + 22 + 5 + 1).toBeLessThanOrEqual(30);
  });

  it('nao reinicia a rodada ao re-renderizar com a mesma roundKey', async () => {
    const m = mount();
    await flush();

    m.update({ question: makeQuestion('1'), baseLimitMs: BASE + 1 });
    await flush();

    expect(engine.prepare).toHaveBeenCalledTimes(1);
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('play bloqueado (NotAllowedError) vira status blocked, sem cronometro', async () => {
    engine.play.mockRejectedValueOnce(notAllowed());
    const { result } = mount();
    await flush();

    expect(result.current.status).toBe('blocked');
    expect(vi.getTimerCount()).toBe(0);
    // A proxima previa ja foi aquecida no inicio da rodada, antes do play falhar.
    expect(engine.warm).toHaveBeenCalledWith('http://cdn/next1.mp3');
  });

  it.each([
    ['outro DOMException', new DOMException('x', 'AbortError')],
    ['Error comum', new Error('falhou')],
  ])('%s vira status failed', async (_name, error) => {
    engine.play.mockRejectedValueOnce(error);
    const { result } = mount();
    await flush();

    expect(result.current.status).toBe('failed');
  });
});

describe('useRound: cronometro', () => {
  it('desconta o tempo (precisao de ms) e a UI atualiza no maximo a cada ~90ms', async () => {
    const { result } = mount();
    await flush();

    advance(16);
    expect(result.current.getSnapshot()).toEqual({
      timeLeftMs: BASE - 16,
      elapsedMs: 16,
      stageIndex: 0,
    });
    expect(result.current.timeLeftMs).toBe(BASE - 16); // primeiro tick renderiza

    advance(16);
    expect(result.current.getSnapshot().timeLeftMs).toBe(BASE - 32);
    expect(result.current.timeLeftMs).toBe(BASE - 16); // ainda sem re-render

    advance(80); // chega a 112ms: passou de 90ms desde o ultimo render
    expect(result.current.timeLeftMs).toBe(BASE - 112);
  });

  it('getSnapshot no meio do intervalo de 16ms devolve o milissegundo extrapolado', async () => {
    const { result } = mount();
    await flush();

    advance(16);
    advance(8);
    expect(result.current.getSnapshot().elapsedMs).toBe(24);
    expect(result.current.getSnapshot().timeLeftMs).toBe(BASE - 24);
  });

  it('chama onTimeout uma unica vez ao zerar e para o relogio', async () => {
    const onTimeout = vi.fn();
    const { result } = mount({ baseLimitMs: 1000, onTimeout });
    await flush();

    advance(992);
    expect(onTimeout).not.toHaveBeenCalled();
    advance(16);

    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(result.current.timeLeftMs).toBe(0);
    expect(result.current.getSnapshot().timeLeftMs).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    advance(500);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('usa sempre o onTimeout e o bonus de tempo mais recentes', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const m = mount({ baseLimitMs: 1000, onTimeout: first });
    await flush();

    advance(800);
    m.update({ onTimeout: second, bonusMs: 500 });
    advance(496); // 1296ms < 1500: ainda nao zerou

    expect(second).not.toHaveBeenCalled();
    expect(m.result.current.getSnapshot().timeLeftMs).toBe(204);

    advance(208);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('pausado nao desconta tempo e pausa o audio; ao retomar volta a tocar', async () => {
    const m = mount();
    await flush();
    advance(32);
    expect(m.result.current.getSnapshot().elapsedMs).toBe(32);

    m.update({ paused: true });
    advance(160);

    expect(m.result.current.getSnapshot().elapsedMs).toBe(32);
    expect(audio.pause).toHaveBeenCalledTimes(1); // so pausa quando estava tocando
    expect(audio.paused).toBe(true);

    m.update({ paused: false });
    advance(16);

    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.paused).toBe(false);
    expect(m.result.current.getSnapshot().elapsedMs).toBe(48);
  });

  it('ao retomar, ignora falha do play() do elemento', async () => {
    const m = mount();
    await flush();
    audio.play.mockRejectedValue(notAllowed());

    m.update({ paused: true });
    advance(16);
    m.update({ paused: false });

    expect(() => advance(16)).not.toThrow();
    expect(audio.play).toHaveBeenCalled();
  });

  it('nao tenta tocar de novo um audio que terminou (ended)', async () => {
    const m = mount();
    await flush();
    audio.paused = true;
    audio.ended = true;

    advance(48);

    expect(audio.play).not.toHaveBeenCalled();
    expect(m.result.current.getSnapshot().elapsedMs).toBe(48);
  });

  it('para o relogio quando a fase deixa de ser question', async () => {
    const onTimeout = vi.fn();
    const m = mount({ onTimeout });
    await flush();
    expect(vi.getTimerCount()).toBe(1);

    m.update({ phase: 'reveal' });
    advance(16);

    expect(vi.getTimerCount()).toBe(0);
    expect(onTimeout).not.toHaveBeenCalled();
  });
});

describe('useRound: buffering', () => {
  it('waiting congela o tempo e playing/canplay/pause/ended liberam', async () => {
    const { result } = mount();
    await flush();
    advance(16);

    act(() => audio.emit('waiting'));
    expect(result.current.buffering).toBe(true);
    advance(160);
    expect(result.current.getSnapshot().elapsedMs).toBe(16);

    for (const event of ['playing', 'canplay', 'pause', 'ended']) {
      act(() => audio.emit('waiting'));
      expect(result.current.buffering).toBe(true);
      act(() => audio.emit(event));
      expect(result.current.buffering).toBe(false);
    }

    advance(16);
    expect(result.current.getSnapshot().elapsedMs).toBe(32);
  });

  it('eventos repetidos nao alteram o estado (flag idempotente)', async () => {
    const { result } = mount();
    await flush();

    act(() => audio.emit('playing')); // ja estava false
    expect(result.current.buffering).toBe(false);
    act(() => audio.emit('waiting'));
    act(() => audio.emit('waiting'));
    expect(result.current.buffering).toBe(true);
  });
});

describe('useRound: modo snippets', () => {
  it('pausa fora da janela audivel, avanca de estagio, reposiciona e volta a tocar', async () => {
    const { result } = mount({ mode: 'snippets' });
    await flush();

    advance(992); // 0..1000 audivel
    expect(audio.pause).not.toHaveBeenCalled();
    advance(16); // 1008ms: fora da janela do estagio 0
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(result.current.stageIndex).toBe(0);

    advance(1488); // 2496ms
    expect(audio.pause).toHaveBeenCalledTimes(1);
    advance(16); // 2512ms: estagio 1 comeca
    expect(result.current.stageIndex).toBe(1);
    expect(result.current.getSnapshot().stageIndex).toBe(1);
    expect(audio.seeks).toEqual([0]);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.paused).toBe(false);
  });

  it('ignora falha de seek ao trocar de estagio', async () => {
    const { result } = mount({ mode: 'snippets' });
    await flush();
    audio.throwOnSeek = true;

    expect(() => advance(2512)).not.toThrow();

    expect(result.current.stageIndex).toBe(1);
  });

  it('em outros modos o estagio nunca muda e o audio nao e pausado', async () => {
    const { result } = mount({ mode: 'classic' });
    await flush();

    advance(3008);

    expect(result.current.stageIndex).toBe(0);
    expect(audio.pause).not.toHaveBeenCalled();
    expect(audio.seeks).toEqual([]);
  });
});

describe('useRound: troca de rodada e corridas', () => {
  it('nova roundKey para o audio anterior com fade, reinicia estado e prepara o novo', async () => {
    const audioB = new FakeAudioElement();
    engine.prepare.mockResolvedValueOnce(audio.asElement()).mockResolvedValueOnce(audioB.asElement());
    const m = mount({ mode: 'snippets' });
    await flush();
    advance(2512);
    act(() => audio.emit('waiting'));
    expect(m.result.current.stageIndex).toBe(1);
    expect(m.result.current.buffering).toBe(true);

    m.update({ roundKey: 'r2', question: makeQuestion('2'), nextUrls: ['http://cdn/n3.mp3'] });

    expect(engine.stop).toHaveBeenCalledWith(audio.asElement(), 250);
    expect(m.result.current.status).toBe('preparing');
    expect(m.result.current.buffering).toBe(false);
    expect(m.result.current.stageIndex).toBe(0);
    expect(m.result.current.timeLeftMs).toBe(BASE);
    expect(m.result.current.getSnapshot()).toEqual({ timeLeftMs: BASE, elapsedMs: 0, stageIndex: 0 });
    expect(vi.getTimerCount()).toBe(0);

    await flush();

    expect(engine.prepare).toHaveBeenLastCalledWith('http://cdn/2.mp3');
    expect(engine.play).toHaveBeenLastCalledWith(audioB, true);
    expect(m.result.current.status).toBe('running');
    expect(engine.preload).toHaveBeenLastCalledWith('http://cdn/n3.mp3');
    // Listeners do audio antigo foram removidos: ele nao afeta mais o buffering.
    act(() => audio.emit('waiting'));
    expect(m.result.current.buffering).toBe(false);
    act(() => audioB.emit('waiting'));
    expect(m.result.current.buffering).toBe(true);
  });

  it('descarta o resultado de prepare() de uma rodada que ja foi substituida', async () => {
    const stale = deferred<HTMLAudioElement>();
    const audioB = new FakeAudioElement();
    engine.prepare.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(audioB.asElement());
    const m = mount();

    m.update({ roundKey: 'r2', question: makeQuestion('2') });
    await flush();
    stale.resolve(audio.asElement());
    await flush();

    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(engine.play).toHaveBeenCalledWith(audioB, true);
    expect(m.result.current.status).toBe('running');
  });

  it('descarta o fim de play() de uma rodada substituida (sem relogio nem preload antigos)', async () => {
    const stalePlay = deferred();
    engine.play.mockReturnValueOnce(stalePlay.promise);
    const never = deferred<HTMLAudioElement>();
    const m = mount({ nextUrls: ['http://cdn/antiga.mp3'] });
    await flush();

    engine.prepare.mockReturnValueOnce(never.promise);
    m.update({ roundKey: 'r2', question: makeQuestion('2'), nextUrls: [] });
    stalePlay.resolve();
    await flush();

    expect(m.result.current.status).toBe('preparing');
    expect(vi.getTimerCount()).toBe(0);
    // O preload da rodada antiga aconteceu no inicio dela, nao quando o play atrasado termina.
    expect(engine.preload).toHaveBeenCalledTimes(1);
    expect(engine.preload).toHaveBeenCalledWith('http://cdn/antiga.mp3');
  });

  it('descarta o erro de play() de uma rodada substituida', async () => {
    const stalePlay = deferred();
    engine.play.mockReturnValueOnce(stalePlay.promise);
    const never = deferred<HTMLAudioElement>();
    const m = mount();
    await flush();

    engine.prepare.mockReturnValueOnce(never.promise);
    m.update({ roundKey: 'r2', question: makeQuestion('2') });
    stalePlay.reject(notAllowed());
    await flush();

    expect(m.result.current.status).toBe('preparing');
  });

  it('desmontar antes de prepare() terminar impede que o audio toque', async () => {
    const prepare = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(prepare.promise);
    const { unmount } = mount();

    unmount();
    prepare.resolve(audio.asElement());
    await flush();

    expect(engine.play).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useRound: revelacao', () => {
  it('mantem a musica tocando: nao faz nada se ja esta tocando', async () => {
    const m = mount();
    await flush();

    m.update({ phase: 'reveal' });

    expect(audio.play).not.toHaveBeenCalled();
    expect(audio.seeks).toEqual([]);
  });

  it('se o audio estava pausado, volta a tocar (sem reposicionar fora do modo snippets)', async () => {
    const m = mount({ mode: 'classic' });
    await flush();
    audio.paused = true;

    m.update({ phase: 'reveal' });

    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.seeks).toEqual([]);
  });

  it('em snippets reposiciona no inicio antes de tocar', async () => {
    const m = mount({ mode: 'snippets' });
    await flush();
    audio.paused = true;

    m.update({ phase: 'reveal' });

    expect(audio.seeks).toEqual([0]);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('em snippets tolera falha de seek e de play', async () => {
    const m = mount({ mode: 'snippets' });
    await flush();
    audio.paused = true;
    audio.throwOnSeek = true;
    audio.play.mockRejectedValue(notAllowed());

    expect(() => m.update({ phase: 'reveal' })).not.toThrow();
    await flush();

    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('nao toca de novo se o audio terminou', async () => {
    const m = mount();
    await flush();
    audio.paused = true;
    audio.ended = true;

    m.update({ phase: 'reveal' });

    expect(audio.play).not.toHaveBeenCalled();
  });

  it('sem audio carregado (ainda preparando) nao faz nada', async () => {
    const never = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(never.promise);
    const m = mount();

    m.update({ phase: 'reveal' });

    expect(audio.play).not.toHaveBeenCalled();
  });
});

describe('useRound: resumePlayback', () => {
  it('sem audio nao faz nada', async () => {
    const never = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(never.promise);
    const { result } = mount();

    await act(async () => {
      await result.current.resumePlayback();
    });

    expect(engine.play).not.toHaveBeenCalled();
    expect(result.current.status).toBe('preparing');
  });

  it('apos bloqueio, tocar de novo zera o tempo, vira running e reinicia o relogio', async () => {
    engine.play.mockRejectedValueOnce(notAllowed());
    const { result } = mount();
    await flush();
    expect(result.current.status).toBe('blocked');

    await act(async () => {
      await result.current.resumePlayback();
    });

    expect(engine.play).toHaveBeenCalledTimes(2);
    expect(engine.play).toHaveBeenLastCalledWith(audio, true);
    expect(result.current.status).toBe('running');
    expect(vi.getTimerCount()).toBe(1);
    advance(16);
    expect(result.current.getSnapshot().elapsedMs).toBe(16);
  });

  it('zera o tempo ja decorrido ao retomar', async () => {
    const { result } = mount();
    await flush();
    advance(160);
    expect(result.current.getSnapshot().elapsedMs).toBe(160);

    await act(async () => {
      await result.current.resumePlayback();
    });

    expect(result.current.getSnapshot().elapsedMs).toBe(0);
    expect(result.current.status).toBe('running');
  });

  it('se play() falhar de novo, mantem o estado atual', async () => {
    engine.play.mockRejectedValueOnce(notAllowed());
    const { result } = mount();
    await flush();
    engine.play.mockRejectedValueOnce(notAllowed());

    await act(async () => {
      await result.current.resumePlayback();
    });

    expect(result.current.status).toBe('blocked');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('descarta o resultado se a rodada mudou enquanto aguardava o play()', async () => {
    engine.play.mockRejectedValueOnce(notAllowed());
    const m = mount();
    await flush();
    const resumePlay = deferred();
    engine.play.mockReturnValueOnce(resumePlay.promise);

    let pendingResume!: Promise<void>;
    act(() => {
      pendingResume = m.result.current.resumePlayback();
    });
    const never = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(never.promise);
    m.update({ roundKey: 'r2', question: makeQuestion('2') });
    resumePlay.resolve();
    await act(async () => {
      await pendingResume;
    });

    expect(m.result.current.status).toBe('preparing');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useRound: stopAudio e snapshot', () => {
  it('stopAudio repassa o fade (padrao 0) ao motor de audio', async () => {
    const { result } = mount();
    await flush();

    result.current.stopAudio();
    expect(engine.stop).toHaveBeenLastCalledWith(audio, 0);
    result.current.stopAudio(300);
    expect(engine.stop).toHaveBeenLastCalledWith(audio, 300);
  });

  it('stopAudio antes de haver audio passa null', () => {
    const never = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(never.promise);
    const { result } = mount();

    result.current.stopAudio(100);

    expect(engine.stop).toHaveBeenCalledWith(null, 100);
  });

  it('getSnapshot inicial reflete o limite base', () => {
    const { result } = mount({ phase: 'reveal' });

    expect(result.current.getSnapshot()).toEqual({ timeLeftMs: BASE, elapsedMs: 0, stageIndex: 0 });
  });
});

describe('useRound: desmontagem', () => {
  it('para o relogio, remove listeners e silencia o audio', async () => {
    const onTimeout = vi.fn();
    const removeSpy = vi.spyOn(audio, 'removeEventListener');
    const { unmount } = mount({ baseLimitMs: 100, onTimeout });
    await flush();
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(engine.stop).toHaveBeenCalledWith(audio, 0);
    expect(removeSpy.mock.calls.map(([type]) => type).sort()).toEqual([
      'canplay',
      'ended',
      'pause',
      'playing',
      'waiting',
    ]);
    expect(vi.getTimerCount()).toBe(0);
    advance(500);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('sem audio carregado, para com null', () => {
    const never = deferred<HTMLAudioElement>();
    engine.prepare.mockReturnValueOnce(never.promise);
    const { unmount } = mount();

    unmount();

    expect(engine.stop).toHaveBeenCalledWith(null, 0);
  });
});
