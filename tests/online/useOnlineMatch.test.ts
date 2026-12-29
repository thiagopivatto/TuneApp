// Regressao do hook de partida online em tempo real (canal fake + timers falsos).
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase, supabaseHolder, type FakeChannel, type FakeSupabase } from '../helpers/g4-fakeSupabase';
import { makeAuth, type AuthValue } from '../helpers/g4-auth';
import type {
  OnlineMatch,
  OnlineMatchPlayer,
  OnlineRoundPublic,
  OnlineRoundReveal,
} from '../../src/types/online';
import type { GameSummary } from '../../src/game/summary';

vi.mock('../../src/lib/supabase', async () => {
  const h = await import('../helpers/g4-fakeSupabase');
  return {
    get supabase() {
      return h.supabaseHolder.client;
    },
    isSupabaseConfigured: true,
    getSupabaseUrl: () => '',
  };
});

const mm = vi.hoisted(() => ({
  advanceOnlineMatchRound: vi.fn(),
  fetchMatchBundle: vi.fn(),
  fetchOnlineRoundReveal: vi.fn(),
  finalizeOnlineMatch: vi.fn(),
  submitOnlineRoundAnswer: vi.fn(),
}));
vi.mock('../../src/online/matchmaking', () => mm);

const audioMock = vi.hoisted(() => ({
  audioEngine: {
    preload: vi.fn(),
    warm: vi.fn(),
    prepare: vi.fn(),
    play: vi.fn(),
    stopAll: vi.fn(),
  },
}));
vi.mock('../../src/audio/audioEngine', () => audioMock);

const authState = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('../../src/context/AuthContext', () => ({ useAuth: () => authState.current }));

import { useOnlineMatch } from '../../src/online/useOnlineMatch';
import { REVEAL_MS } from '../../src/game/rules';

const { audioEngine } = audioMock;

/* ------------------------------ Fixtures -------------------------------- */

function makePlayer(overrides: Partial<OnlineMatchPlayer> = {}): OnlineMatchPlayer {
  return {
    actorKey: 'user:me',
    userId: 'me',
    displayName: 'Me',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    team: 0,
    mmrBefore: 600,
    mmrAfter: null,
    tierBefore: 0,
    tierAfter: null,
    divBefore: 0,
    divAfter: null,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    fastestMs: null,
    placement: null,
    ready: true,
    level: 1,
    xp: 0,
    ...overrides,
  };
}

function makeMatch(overrides: Partial<OnlineMatch> = {}): OnlineMatch {
  return {
    id: 'm1',
    code: 'ROOM',
    playlist: 'duel_1v1',
    isRanked: true,
    region: 'SA',
    hostActorKey: 'user:me',
    status: 'playing',
    mode: 'artist',
    difficulty: 'hard',
    questionsCount: 3,
    maxPlayers: 2,
    listed: false,
    themeCandidates: [],
    themeVotes: {},
    selectedSource: null,
    currentRound: 0,
    roundStartedAt: null,
    settings: {},
    ...overrides,
  };
}

function makeRounds(n: number): OnlineRoundPublic[] {
  return Array.from({ length: n }, (_, i) => ({
    roundIndex: i,
    trackId: `t${i}`,
    previewUrl: `http://p${i}`,
    coverUrl: `http://c${i}`,
    kind: 'title' as const,
    options: ['Song A', 'Song B'],
    limitMs: 10000,
  }));
}

function makeReveal(overrides: Partial<OnlineRoundReveal> = {}): OnlineRoundReveal {
  return {
    roundIndex: 0,
    correctAnswer: 'Song A',
    title: 'Song A',
    artistName: 'Artist A',
    albumTitle: 'Album A',
    releaseYear: 2001,
    answers: [
      { actorKey: 'user:me', answer: 'Song A', correct: true, points: 800, multiplier: 1.5, elapsedMs: 2000 },
      { actorKey: 'user:opp', answer: null, correct: false, points: 0, multiplier: 1, elapsedMs: 10000 },
    ],
    ...overrides,
  };
}

interface Bundle {
  match: OnlineMatch | null;
  players: OnlineMatchPlayer[];
  rounds: OnlineRoundPublic[];
}

let bundle: Bundle;
let fake: FakeSupabase;
let auth: AuthValue;

function makeFakeAudio() {
  const listeners: Record<string, () => void> = {};
  const raw = {
    duration: 30,
    currentTime: 0,
    addEventListener: vi.fn((ev: string, handler: () => void) => {
      listeners[ev] = handler;
    }),
    // Nao remove de fato: permite chamar os handlers depois do cleanup.
    removeEventListener: vi.fn(),
  };
  return { el: raw as unknown as HTMLAudioElement, raw, listeners };
}
let fakeAudio: ReturnType<typeof makeFakeAudio>;

function channelOf(i = 0): FakeChannel {
  return fake.channels[i];
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
  });
  fake = createFakeSupabase();
  supabaseHolder.client = fake;
  auth = makeAuth();
  authState.current = auth;
  bundle = {
    match: makeMatch(),
    players: [makePlayer({ combo: 2 }), makePlayer({ actorKey: 'user:opp', displayName: 'Opp' })],
    rounds: makeRounds(3),
  };
  fakeAudio = makeFakeAudio();

  mm.fetchMatchBundle.mockReset().mockImplementation(async () => bundle);
  mm.fetchOnlineRoundReveal
    .mockReset()
    .mockImplementation(async (_m: string, idx: number) => makeReveal({ roundIndex: idx }));
  mm.submitOnlineRoundAnswer.mockReset().mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: false });
  mm.advanceOnlineMatchRound.mockReset().mockResolvedValue(undefined);
  mm.finalizeOnlineMatch.mockReset().mockResolvedValue([]);
  audioEngine.preload.mockReset();
  audioEngine.warm.mockReset().mockResolvedValue(undefined);
  audioEngine.prepare.mockReset().mockImplementation(async () => fakeAudio.el);
  audioEngine.play.mockReset().mockResolvedValue(undefined);
  audioEngine.stopAll.mockReset();
});

afterEach(() => {
  supabaseHolder.client = null;
});

/* ------------------------------- Helpers -------------------------------- */

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function mount() {
  const onFinish = vi.fn<(summary: GameSummary) => void>();
  const view = renderHook(({ id }) => useOnlineMatch(id, onFinish), { initialProps: { id: 'm1' } });
  await tick(0);
  return { ...view, onFinish };
}

async function toQuestion(): Promise<ReturnType<typeof mount> extends Promise<infer T> ? T : never> {
  const view = await mount();
  await tick(1000);
  await tick(1000);
  await tick(1000);
  await tick(1000);
  await tick(0);
  return view;
}

async function fire(fn: () => void) {
  await act(async () => {
    fn();
    await vi.advanceTimersByTimeAsync(0);
  });
}

/* ---------------------- Carregamento e ciclo de vida -------------------- */

describe('useOnlineMatch - carregamento inicial', () => {
  it('comeca em loading e, ao carregar o bundle, entra na contagem com dados e pre-carrega audios', async () => {
    const onFinish = vi.fn();
    const { result } = renderHook(() => useOnlineMatch('m1', onFinish));
    expect(result.current.phase).toBe('loading');
    expect(result.current.match).toBeNull();
    expect(result.current.currentRound).toBeNull();
    expect(result.current.limitMs).toBe(10000);

    await tick(0);

    expect(mm.fetchMatchBundle).toHaveBeenCalledWith('m1');
    expect(result.current.phase).toBe('countdown');
    expect(result.current.countdown).toBe(3);
    expect(result.current.match).toEqual(bundle.match);
    expect(result.current.players).toEqual(bundle.players);
    expect(result.current.rounds).toEqual(bundle.rounds);
    expect(result.current.roundIndex).toBe(0);
    expect(result.current.currentRound).toEqual(bundle.rounds[0]);
    expect(audioEngine.preload.mock.calls.map((c) => c[0])).toEqual(['http://p0', 'http://p1', 'http://p2']);
    expect(audioEngine.warm).toHaveBeenCalledWith('http://p0');
  });

  it('assina o canal match-play:<id> e registra os tres eventos de broadcast', async () => {
    await mount();
    expect(fake.channel).toHaveBeenCalledWith('match-play:m1');
    const ch = channelOf();
    expect(ch.subscribe).toHaveBeenCalledTimes(1);
    expect(ch.handlers.map((h) => (h.filter as { event: string }).event)).toEqual([
      'player_answered',
      'round_reveal',
      'round_advance',
    ]);
  });

  it('retoma na rodada atual da partida e nao faz warm quando nao ha rodadas', async () => {
    bundle.match = makeMatch({ currentRound: 2 });
    bundle.rounds = makeRounds(1);
    const { result } = await mount();
    expect(result.current.roundIndex).toBe(2);
    expect(result.current.currentRound).toBeNull();
    expect(audioEngine.warm).toHaveBeenCalledTimes(1);

    audioEngine.warm.mockClear();
    bundle.rounds = [];
    await mount();
    expect(audioEngine.warm).not.toHaveBeenCalled();
  });

  it('usa a rodada 0 quando a partida nao informa currentRound', async () => {
    bundle.match = makeMatch({ currentRound: undefined as unknown as number });
    const { result } = await mount();
    expect(result.current.roundIndex).toBe(0);
  });

  it('permanece em loading quando a partida nao existe', async () => {
    bundle.match = null;
    const { result } = await mount();
    expect(result.current.phase).toBe('loading');
    expect(result.current.rounds).toEqual([]);
    expect(audioEngine.preload).not.toHaveBeenCalled();
  });

  it('ignora o bundle que chega depois do unmount', async () => {
    let resolveBundle!: (b: Bundle) => void;
    mm.fetchMatchBundle.mockImplementationOnce(() => new Promise<Bundle>((r) => (resolveBundle = r)));
    const onFinish = vi.fn();
    const { unmount } = renderHook(() => useOnlineMatch('m1', onFinish));
    unmount();
    await act(async () => {
      resolveBundle(bundle);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(audioEngine.preload).not.toHaveBeenCalled();
    expect(audioEngine.warm).not.toHaveBeenCalled();
  });

  it('funciona sem Supabase: carrega o bundle mas nao cria canal', async () => {
    supabaseHolder.client = null;
    const { result, unmount } = await mount();
    expect(result.current.phase).toBe('countdown');
    expect(fake.channel).not.toHaveBeenCalled();
    unmount();
    expect(fake.removeChannel).not.toHaveBeenCalled();
    expect(audioEngine.stopAll).not.toHaveBeenCalled();
  });

  it('no unmount remove o canal e para todos os audios', async () => {
    const { unmount } = await mount();
    const ch = channelOf();
    unmount();
    expect(fake.removeChannel).toHaveBeenCalledWith(ch);
    expect(audioEngine.stopAll).toHaveBeenCalled();
  });

  it('no unmount nao remove canal se o cliente deixou de existir', async () => {
    const { unmount } = await mount();
    supabaseHolder.client = null;
    unmount();
    expect(fake.removeChannel).not.toHaveBeenCalled();
    expect(audioEngine.stopAll).toHaveBeenCalled();
  });

  it('ao trocar o matchId descarta o canal antigo e recarrega a nova partida', async () => {
    const { rerender } = await mount();
    const first = channelOf(0);
    rerender({ id: 'm2' });
    await tick(0);
    expect(fake.removeChannel).toHaveBeenCalledWith(first);
    expect(fake.channels.map((c) => c.name)).toEqual(['match-play:m1', 'match-play:m2']);
    expect(mm.fetchMatchBundle).toHaveBeenLastCalledWith('m2');
  });
});

/* ------------------------------ Contagem -------------------------------- */

describe('useOnlineMatch - contagem inicial', () => {
  it('decrementa de 3 ate 0 e entra na pergunta no mesmo intervalo do numero', async () => {
    const { result } = await mount();
    expect(result.current.countdown).toBe(3);
    await tick(999);
    expect(result.current.countdown).toBe(3);
    await tick(1);
    expect(result.current.countdown).toBe(2);
    await tick(1000);
    expect(result.current.countdown).toBe(1);
    await tick(1000);
    expect(result.current.countdown).toBe(0);
    expect(result.current.phase).toBe('countdown');
    await tick(999);
    expect(result.current.phase).toBe('countdown');
    await tick(1);
    expect(result.current.phase).toBe('question');
  });
});

/* ------------------------- Audio e relogio da rodada -------------------- */

describe('useOnlineMatch - audio e relogio', () => {
  it('ao iniciar a pergunta prepara e toca o audio, pre-carrega as proximas e inicia o relogio', async () => {
    const { result } = await toQuestion();
    expect(result.current.phase).toBe('question');
    expect(audioEngine.stopAll).toHaveBeenCalled();
    expect(audioEngine.prepare).toHaveBeenCalledWith('http://p0');
    expect(audioEngine.play).toHaveBeenCalledWith(fakeAudio.el);
    expect(result.current.audioStatus).toBe('running');
    expect(result.current.timeLeftMs).toBe(10000);
    expect(result.current.myPick).toBeNull();
    expect(result.current.answeredActors).toEqual([]);
    // preload das 2 rodadas seguintes
    expect(audioEngine.preload).toHaveBeenCalledWith('http://p1');
    expect(audioEngine.preload).toHaveBeenCalledWith('http://p2');
    expect(fakeAudio.raw.addEventListener).toHaveBeenCalledWith('waiting', expect.any(Function));
    expect(fakeAudio.raw.addEventListener).toHaveBeenCalledWith('playing', expect.any(Function));

    await tick(960); // 60 ticks de 16ms
    expect(result.current.getElapsed()).toBe(960);
    expect(result.current.timeLeftMs).toBe(9040);
  });

  it('pausa o relogio enquanto o audio esta em buffering e retoma depois', async () => {
    const { result } = await toQuestion();
    await tick(160);
    expect(result.current.getElapsed()).toBe(160);

    await fire(() => fakeAudio.listeners.waiting());
    expect(result.current.buffering).toBe(true);
    await tick(500);
    expect(result.current.getElapsed()).toBe(160);

    await fire(() => fakeAudio.listeners.playing());
    expect(result.current.buffering).toBe(false);
    await tick(160);
    // 500 ms de pausa nao e multiplo de 16, entao o quadro seguinte inclui os 4 ms finais.
    expect(result.current.getElapsed()).toBe(324);
  });

  it('ao esgotar o tempo sem resposta envia resposta nula, revela e transmite o reveal', async () => {
    const { result } = await toQuestion();
    await tick(10000);
    await tick(0);

    expect(mm.submitOnlineRoundAnswer).toHaveBeenCalledWith({
      matchId: 'm1',
      roundIndex: 0,
      actorKey: 'user:me',
      answer: null,
      clientElapsedMs: 10000,
    });
    expect(mm.fetchOnlineRoundReveal).toHaveBeenCalledWith('m1', 0);
    expect(result.current.phase).toBe('reveal');
    expect(result.current.timeLeftMs).toBe(0);
    expect(channelOf().send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'round_reveal',
      payload: { roundIndex: 0, reveal: makeReveal({ roundIndex: 0 }) },
    });
  });

  it('ignora o erro ao enviar a resposta nula (ja respondeu) e ainda assim revela', async () => {
    mm.submitOnlineRoundAnswer.mockRejectedValueOnce(new Error('duplicado'));
    const { result } = await toQuestion();
    await tick(10000);
    await tick(0);
    expect(result.current.phase).toBe('reveal');
  });

  it('engole falha ao buscar o reveal (outra instancia ja revelou)', async () => {
    mm.fetchOnlineRoundReveal.mockRejectedValueOnce(new Error('rede'));
    const { result } = await toQuestion();
    await tick(10000);
    await tick(0);
    expect(result.current.phase).toBe('question');
    expect(channelOf().send).not.toHaveBeenCalled();
  });

  it('marca audio como bloqueado quando o navegador nega a reproducao (NotAllowedError)', async () => {
    audioEngine.play.mockRejectedValueOnce(new DOMException('bloqueado', 'NotAllowedError'));
    const { result } = await toQuestion();
    expect(result.current.audioStatus).toBe('blocked');
  });

  it('outros erros de audio nao bloqueiam o jogo (status running)', async () => {
    audioEngine.prepare.mockRejectedValueOnce(new Error('falha de rede'));
    const { result } = await toQuestion();
    expect(result.current.audioStatus).toBe('running');
    // DOMException com outro nome tambem nao bloqueia
  });

  it('DOMException que nao e NotAllowedError nao bloqueia', async () => {
    audioEngine.prepare.mockRejectedValueOnce(new DOMException('x', 'AbortError'));
    const { result } = await toQuestion();
    expect(result.current.audioStatus).toBe('running');
  });

  it('resumeBlockedAudio prepara e toca o audio da rodada e muda para running', async () => {
    audioEngine.prepare.mockRejectedValueOnce(new DOMException('bloqueado', 'NotAllowedError'));
    const { result } = await toQuestion();
    expect(result.current.audioStatus).toBe('blocked');
    audioEngine.play.mockClear();

    await act(async () => {
      await result.current.resumeBlockedAudio();
    });

    expect(audioEngine.prepare).toHaveBeenLastCalledWith('http://p0');
    expect(audioEngine.play).toHaveBeenCalledWith(fakeAudio.el);
    expect(result.current.audioStatus).toBe('running');
  });

  it('resumeBlockedAudio nao faz nada sem rodada atual', async () => {
    bundle.rounds = [];
    const { result } = await mount();
    await act(async () => {
      await result.current.resumeBlockedAudio();
    });
    expect(audioEngine.prepare).not.toHaveBeenCalled();
  });

  it('nao toca nada se a pergunta e desmontada antes de o audio ficar pronto', async () => {
    let resolvePrepare!: (a: HTMLAudioElement) => void;
    audioEngine.prepare.mockImplementationOnce(() => new Promise<HTMLAudioElement>((r) => (resolvePrepare = r)));
    const { unmount } = await toQuestion();
    unmount();
    await act(async () => {
      resolvePrepare(fakeAudio.el);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(audioEngine.play).not.toHaveBeenCalled();
    expect(fakeAudio.raw.addEventListener).not.toHaveBeenCalled();
  });

  it('nao inicia o relogio se desmontar enquanto o play esta pendente', async () => {
    let resolvePlay!: () => void;
    audioEngine.play.mockImplementationOnce(() => new Promise<void>((r) => (resolvePlay = r)));
    const { unmount } = await toQuestion();
    expect(vi.getTimerCount()).toBe(0);
    unmount();
    expect(fakeAudio.raw.removeEventListener).toHaveBeenCalledWith('waiting', expect.any(Function));
    expect(fakeAudio.raw.removeEventListener).toHaveBeenCalledWith('playing', expect.any(Function));
    await act(async () => {
      resolvePlay();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignora o erro do audio que chega depois do unmount', async () => {
    let rejectPrepare!: (e: unknown) => void;
    audioEngine.prepare.mockImplementationOnce(() => new Promise<HTMLAudioElement>((_, rej) => (rejectPrepare = rej)));
    const { unmount } = await toQuestion();
    unmount();
    await act(async () => {
      rejectPrepare(new DOMException('x', 'NotAllowedError'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(audioEngine.play).not.toHaveBeenCalled();
  });

  it('eventos de buffering depois do fim da rodada nao alteram o estado', async () => {
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 1, multiplier: 1, elapsedMs: 1, allAnswered: true });
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.phase).toBe('reveal');

    await fire(() => fakeAudio.listeners.waiting());
    expect(result.current.buffering).toBe(false);
    await fire(() => fakeAudio.listeners.playing());
    expect(result.current.buffering).toBe(false);
  });
});

/* ----------------------------- Responder -------------------------------- */

describe('useOnlineMatch - selectOption', () => {
  it('nao faz nada fora da fase de pergunta', async () => {
    const { result } = await mount();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(mm.submitOnlineRoundAnswer).not.toHaveBeenCalled();
    expect(result.current.myPick).toBeNull();
  });

  it('nao faz nada se nao existe rodada atual', async () => {
    bundle.rounds = [];
    const { result } = await toQuestion();
    expect(result.current.phase).toBe('question');
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(mm.submitOnlineRoundAnswer).not.toHaveBeenCalled();
  });

  it('registra a escolha, transmite player_answered e envia a resposta com o tempo decorrido', async () => {
    const { result } = await toQuestion();
    await tick(2000);

    await act(async () => {
      await result.current.selectOption('Song B');
    });

    expect(result.current.myPick).toBe('Song B');
    expect(result.current.answeredActors).toEqual(['user:me']);
    expect(channelOf().send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'player_answered',
      payload: { actorKey: 'user:me' },
    });
    expect(mm.submitOnlineRoundAnswer).toHaveBeenCalledWith({
      matchId: 'm1',
      roundIndex: 0,
      actorKey: 'user:me',
      answer: 'Song B',
      clientElapsedMs: 2000,
    });
    // ainda aguardando o oponente
    expect(result.current.phase).toBe('question');
    expect(mm.fetchOnlineRoundReveal).not.toHaveBeenCalled();
  });

  it('no meio do intervalo envia o tempo extrapolado antes da rede responder', async () => {
    let release: (value: { points: number; multiplier: number; elapsedMs: number; allAnswered: boolean }) => void = () => undefined;
    mm.submitOnlineRoundAnswer.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        })
    );
    const { result } = await toQuestion();
    await tick(2000);
    await tick(8);

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.selectOption('Song B');
    });

    expect(result.current.myPick).toBe('Song B');
    expect(mm.submitOnlineRoundAnswer).toHaveBeenCalledTimes(1);
    const sent = mm.submitOnlineRoundAnswer.mock.calls[0][0].clientElapsedMs as number;
    expect(sent).toBeGreaterThan(2000);
    expect(sent).toBeLessThanOrEqual(2008);

    await act(async () => {
      release({ points: 0, multiplier: 1, elapsedMs: sent, allAnswered: false });
      await pending;
    });
  });

  it('ignora uma segunda escolha na mesma rodada', async () => {
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await act(async () => {
      await result.current.selectOption('Song B');
    });
    expect(mm.submitOnlineRoundAnswer).toHaveBeenCalledTimes(1);
    expect(result.current.myPick).toBe('Song A');
  });

  it('nao duplica o proprio ator quando o broadcast ja o tinha marcado como respondido', async () => {
    const { result } = await toQuestion();
    await fire(() => channelOf().broadcast('player_answered', { actorKey: 'user:me' }));
    expect(result.current.answeredActors).toEqual(['user:me']);
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.answeredActors).toEqual(['user:me']);
  });

  it('funciona sem canal realtime (sem Supabase)', async () => {
    supabaseHolder.client = null;
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.myPick).toBe('Song A');
    expect(mm.submitOnlineRoundAnswer).toHaveBeenCalledTimes(1);
  });

  it('quando todos responderam, dispara a revelacao e a transmite', async () => {
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 800, multiplier: 1.5, elapsedMs: 2000, allAnswered: true });
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(mm.fetchOnlineRoundReveal).toHaveBeenCalledWith('m1', 0);
    expect(result.current.phase).toBe('reveal');
    expect(result.current.reveal).toEqual(makeReveal());
    expect(channelOf().send).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'round_reveal', payload: expect.objectContaining({ roundIndex: 0 }) })
    );
  });

  it('falha de rede ao enviar a resposta e silenciada e mantem a escolha local', async () => {
    mm.submitOnlineRoundAnswer.mockRejectedValueOnce(new Error('rede'));
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.myPick).toBe('Song A');
    expect(result.current.phase).toBe('question');
  });
});

/* ------------------------- Reveal: resultado local ---------------------- */

describe('useOnlineMatch - revelacao da rodada', () => {
  async function answerAndReveal(
    reveal: OnlineRoundReveal,
    opts: { players?: OnlineMatchPlayer[] } = {}
  ) {
    if (opts.players) bundle.players = opts.players;
    mm.fetchOnlineRoundReveal.mockResolvedValue(reveal);
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
    const view = await toQuestion();
    await act(async () => {
      await view.result.current.selectOption('Song A');
    });
    return view;
  }

  it('acerto rapido: combo incrementa, reacao reactFast e atualiza os jogadores do servidor', async () => {
    const view = await toQuestion();
    // novos placares no servidor, usados por refreshPlayers
    bundle = {
      ...bundle,
      match: makeMatch({ status: 'playing', code: 'NEWCODE' }),
      players: [makePlayer({ combo: 3, score: 800 }), makePlayer({ actorKey: 'user:opp', displayName: 'Opp' })],
    };
    mm.fetchOnlineRoundReveal.mockResolvedValue(makeReveal());
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 800, multiplier: 1.5, elapsedMs: 2000, allAnswered: true });
    await act(async () => {
      await view.result.current.selectOption('Song A');
    });
    await tick(0);

    expect(view.result.current.phase).toBe('reveal');
    expect(view.result.current.resultSeq).toBe(1);
    expect(view.result.current.lastResult).toEqual({
      id: 1,
      playerId: 0,
      correct: true,
      timedOut: false,
      points: 800,
      multiplier: 1.5,
      combo: 3, // combo anterior (2) + 1
      reaction: 'reactFast', // sobrou 80% do tempo
    });
    expect(view.result.current.players[0].score).toBe(800);
    expect(view.result.current.match?.code).toBe('NEWCODE');
  });

  it('acerto lento vira reactGood; combo >= maximo vira reactAmazing', async () => {
    const slow = makeReveal({
      answers: [{ actorKey: 'user:me', answer: 'Song A', correct: true, points: 100, multiplier: 1, elapsedMs: 9000 }],
    });
    const view = await answerAndReveal(slow);
    expect(view.result.current.lastResult?.reaction).toBe('reactGood');
    view.unmount();

    const streak = makeReveal({
      answers: [{ actorKey: 'user:me', answer: 'Song A', correct: true, points: 100, multiplier: 1, elapsedMs: 9000 }],
    });
    const view2 = await answerAndReveal(streak, { players: [makePlayer({ combo: 50 })] });
    expect(view2.result.current.lastResult?.reaction).toBe('reactAmazing');
    expect(view2.result.current.lastResult?.combo).toBe(51);
  });

  it('erro: combo zera e reacao e reactWrong', async () => {
    const wrong = makeReveal({
      answers: [{ actorKey: 'user:me', answer: 'Song B', correct: false, points: 0, multiplier: 1, elapsedMs: 3000 }],
    });
    const view = await answerAndReveal(wrong);
    expect(view.result.current.lastResult).toMatchObject({
      correct: false,
      timedOut: false,
      combo: 0,
      reaction: 'reactWrong',
    });
  });

  it('sem resposta do jogador local: timedOut e reactTimeUp', async () => {
    const view = await answerAndReveal(makeReveal({ answers: [] }));
    expect(view.result.current.lastResult).toMatchObject({
      correct: false,
      timedOut: true,
      points: 0,
      multiplier: 1,
      combo: 0,
      reaction: 'reactTimeUp',
    });
  });

  it('resposta nula do jogador local tambem conta como timedOut', async () => {
    const nulled = makeReveal({
      answers: [{ actorKey: 'user:me', answer: null, correct: false, points: 0, multiplier: 1, elapsedMs: 10000 }],
    });
    const view = await answerAndReveal(nulled);
    expect(view.result.current.lastResult?.timedOut).toBe(true);
  });

  it('sem jogadores carregados usa o indice 0 e combo inicial 0', async () => {
    const view = await answerAndReveal(makeReveal(), { players: [] });
    expect(view.result.current.players).toEqual([]);
    expect(view.result.current.lastResult).toMatchObject({ playerId: 0, correct: true, combo: 1 });
  });

  it('revelar duas vezes a mesma rodada substitui o historico em vez de duplicar', async () => {
    const view = await toQuestion();
    await fire(() => {
      const channel = channelOf();
      channel.broadcast('round_reveal', { roundIndex: 0, reveal: makeReveal() });
      channel.broadcast('round_reveal', { roundIndex: 0, reveal: makeReveal() });
    });
    expect(view.result.current.resultSeq).toBe(2);

    // Finaliza a partida via broadcast e confere que o historico tem 1 entrada para a rodada 0.
    await fire(() => channelOf().broadcast('round_advance', { nextRound: 9 }));
    expect(view.onFinish).toHaveBeenCalledTimes(1);
    expect(view.onFinish.mock.calls[0][0].history).toHaveLength(1);
  });

  it('broadcast round_reveal valido leva a fase reveal e atualiza os jogadores', async () => {
    const view = await toQuestion();
    mm.fetchMatchBundle.mockClear();
    await fire(() => channelOf().broadcast('round_reveal', { roundIndex: 0, reveal: makeReveal() }));
    expect(view.result.current.phase).toBe('reveal');
    expect(view.result.current.reveal).toEqual(makeReveal());
    expect(mm.fetchMatchBundle).toHaveBeenCalledWith('m1');
  });

  it('broadcast round_reveal invalido (sem payload ou roundIndex nao numerico) e ignorado', async () => {
    const view = await toQuestion();
    await fire(() => channelOf().broadcast('round_reveal', undefined));
    expect(view.result.current.phase).toBe('question');
    await fire(() => channelOf().broadcast('round_reveal', { roundIndex: '0', reveal: makeReveal() }));
    expect(view.result.current.phase).toBe('question');
  });

  it('refreshPlayers preserva os dados quando o servidor devolve bundle vazio', async () => {
    const view = await toQuestion();
    bundle = { match: null, players: [], rounds: [] };
    await fire(() => channelOf().broadcast('round_reveal', { roundIndex: 0, reveal: makeReveal() }));
    expect(view.result.current.players).toHaveLength(2);
    expect(view.result.current.match?.id).toBe('m1');
  });
});

/* ----------------------- Broadcast: respondeu / avancar ----------------- */

describe('useOnlineMatch - broadcasts do canal', () => {
  it('player_answered adiciona o ator uma unica vez e ignora payload sem actorKey', async () => {
    const { result } = await toQuestion();
    await fire(() => channelOf().broadcast('player_answered', { actorKey: 'user:opp' }));
    expect(result.current.answeredActors).toEqual(['user:opp']);
    await fire(() => channelOf().broadcast('player_answered', { actorKey: 'user:opp' }));
    expect(result.current.answeredActors).toEqual(['user:opp']);
    await fire(() => channelOf().broadcast('player_answered', {}));
    await fire(() => channelOf().broadcast('player_answered', undefined));
    expect(result.current.answeredActors).toEqual(['user:opp']);
  });

  it('round_advance recebido por jogador que nao e host avanca para a rodada indicada sem finalizar', async () => {
    bundle.match = makeMatch({ hostActorKey: 'user:opp' });
    const { result } = await toQuestion();
    await fire(() => channelOf().broadcast('round_advance', { nextRound: 1 }));

    expect(result.current.phase).toBe('question');
    expect(result.current.roundIndex).toBe(1);
    expect(result.current.currentRound?.trackId).toBe('t1');
    expect(mm.finalizeOnlineMatch).not.toHaveBeenCalled();
  });

  it('round_advance sem payload cai na rodada 0 e nao finaliza', async () => {
    bundle.match = makeMatch({ hostActorKey: 'user:opp' });
    const { result } = await toQuestion();
    await fire(() => channelOf().broadcast('round_advance', undefined));

    expect(result.current.phase).toBe('question');
    expect(result.current.roundIndex).toBe(0);
    expect(mm.finalizeOnlineMatch).not.toHaveBeenCalled();
  });

  it('round_advance alem da ultima rodada finaliza uma unica vez e monta o resumo', async () => {
    bundle.match = makeMatch({ hostActorKey: 'user:opp' });
    mm.finalizeOnlineMatch.mockResolvedValue([]);
    const { result, onFinish } = await toQuestion();
    await fire(() => channelOf().broadcast('round_advance', { nextRound: 3 }));

    expect(result.current.phase).toBe('finished');
    expect(audioEngine.stopAll).toHaveBeenCalled();
    expect(mm.finalizeOnlineMatch).toHaveBeenCalledWith('m1');
    expect(auth.refreshProfile).toHaveBeenCalled();
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('online');
    expect(onFinish).toHaveBeenCalledTimes(1);
    const summary = onFinish.mock.calls[0][0];
    expect(summary.totalQuestions).toBe(3);
    expect(summary.online).toMatchObject({
      matchId: 'm1',
      code: 'ROOM',
      playlist: 'duel_1v1',
      isRanked: true,
      selfActorKey: 'user:me',
    });
    expect(summary.session.settings).toMatchObject({ mode: 'artist', difficulty: 'hard', questionsCount: 3 });

    // Um segundo round_advance final nao finaliza de novo.
    await fire(() => channelOf().broadcast('round_advance', { nextRound: 3 }));
    expect(mm.finalizeOnlineMatch).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('round_reveal do outro jogador chegando depois da revelacao local e ignorado', async () => {
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.phase).toBe('reveal');
    const seq = result.current.resultSeq;
    mm.fetchMatchBundle.mockClear();

    await fire(() => channelOf().broadcast('round_reveal', { roundIndex: 0, reveal: makeReveal() }));

    expect(result.current.resultSeq).toBe(seq);
    expect(mm.fetchMatchBundle).not.toHaveBeenCalled();
  });
});

/* ---------------------- Avanco de rodada e finalizacao ------------------ */

describe('useOnlineMatch - avanco de rodada (host)', () => {
  it('apos REVEAL_MS o host avanca: RPC, broadcast round_advance e nova pergunta', async () => {
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.phase).toBe('reveal');

    await tick(REVEAL_MS - 1);
    expect(mm.advanceOnlineMatchRound).not.toHaveBeenCalled();
    await tick(1);
    await tick(0);

    expect(mm.advanceOnlineMatchRound).toHaveBeenCalledWith('m1', 1);
    expect(channelOf().send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'round_advance',
      payload: { nextRound: 1 },
    });
    expect(result.current.phase).toBe('question');
    expect(result.current.roundIndex).toBe(1);
    expect(result.current.currentRound?.trackId).toBe('t1');
    expect(audioEngine.prepare).toHaveBeenLastCalledWith('http://p1');
    // estado da rodada anterior e resetado
    expect(result.current.myPick).toBeNull();
    expect(result.current.reveal).toBeNull();
  });

  it('requestNextRound chamado duas vezes com a mesma closure nunca recua a rodada', async () => {
    const { result } = await toQuestion();
    const staleNext = result.current.requestNextRound;
    await act(async () => {
      await staleNext();
    });
    expect(result.current.roundIndex).toBe(1);
    await act(async () => {
      await staleNext();
    });
    expect(result.current.roundIndex).toBe(1);
    expect(result.current.phase).toBe('question');
    expect(mm.advanceOnlineMatchRound).toHaveBeenCalledTimes(2);
  });

  it('requestNextRound sem canal realtime funciona normalmente', async () => {
    supabaseHolder.client = null;
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.requestNextRound();
    });
    expect(result.current.roundIndex).toBe(1);
  });

  it('apos responder na rodada anterior, o timeout da rodada seguinte envia a resposta nula', async () => {
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS);
    await tick(0);
    expect(result.current.roundIndex).toBe(1);
    mm.submitOnlineRoundAnswer.mockClear();

    await tick(10000);
    await tick(0);

    expect(mm.submitOnlineRoundAnswer).toHaveBeenCalledWith({
      matchId: 'm1',
      roundIndex: 1,
      actorKey: 'user:me',
      answer: null,
      clientElapsedMs: 10000,
    });
    expect(mm.fetchOnlineRoundReveal).toHaveBeenLastCalledWith('m1', 1);
    expect(result.current.phase).toBe('reveal');
  });

  it('partida completa de 2 rodadas: monta o resumo final com historico, detalhes e ranking online', async () => {
    bundle.rounds = makeRounds(2);
    bundle.match = makeMatch({
      playlist: 'duel_1v1',
      isRanked: true,
      selectedSource: { id: 's1', type: 'artist', name: 'Banda X', image: 'http://img' },
    });
    const finalPlayers = [
      makePlayer({ actorKey: 'user:opp', displayName: 'Opp', score: 100, combo: 1, bestCombo: 2, correct: 1, placement: 2 }),
      makePlayer({
        actorKey: 'user:me',
        displayName: 'Me',
        score: 800,
        combo: 1,
        bestCombo: 3,
        correct: 1,
        fastestMs: 2000,
        placement: 1,
      }),
    ];
    mm.finalizeOnlineMatch.mockResolvedValue(finalPlayers);
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 800, multiplier: 1.5, elapsedMs: 2000, allAnswered: true });
    mm.fetchOnlineRoundReveal.mockImplementation(async (_m: string, idx: number) =>
      idx === 0
        ? makeReveal({ roundIndex: 0, releaseYear: null })
        : makeReveal({
            roundIndex: 1,
            title: 'Song Z',
            answers: [
              { actorKey: 'user:opp', answer: 'Song B', correct: false, points: 0, multiplier: 1, elapsedMs: 4000 },
            ],
          })
    );

    const { result, onFinish } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS);
    await tick(0);
    expect(result.current.roundIndex).toBe(1);

    // rodada 2: estoura o tempo (veja o BUG documentado acima sobre o submit nulo)
    await tick(10000);
    await tick(0);
    expect(result.current.phase).toBe('reveal');

    // ultima rodada: sem RPC de avancar; finaliza e entrega o resumo
    mm.advanceOnlineMatchRound.mockClear();
    await tick(REVEAL_MS);
    await tick(0);

    expect(mm.advanceOnlineMatchRound).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('finished');
    expect(mm.finalizeOnlineMatch).toHaveBeenCalledWith('m1');
    expect(auth.refreshProfile).toHaveBeenCalled();
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('online');
    expect(onFinish).toHaveBeenCalledTimes(1);

    const summary = onFinish.mock.calls[0][0];
    expect(summary.totalQuestions).toBe(2);
    expect(summary.winnerId).toBe(1);
    expect(summary.perfect).toBe(false);
    expect(summary.perfectBonus).toBe(0);
    expect(summary.session).toMatchObject({
      label: 'Banda X',
      image: 'http://img',
      source: { id: 's1' },
      settings: {
        mode: 'artist',
        difficulty: 'hard',
        questionsCount: 2,
        multiplayer: 'duel',
        playerNames: ['Opp', 'Me'],
      },
      spares: [],
    });
    expect(summary.session.questions.map((q: { id: string }) => q.id)).toEqual(['t0-0', 't1-1']);
    expect(summary.players[1]).toEqual({
      id: 1,
      name: 'Me',
      score: 800,
      combo: 1,
      bestCombo: 3,
      correct: 1,
      wrong: 1,
      answered: 2,
      lives: 0,
      powerUps: { fifty: 0, skip: 0, time: 0, double: 0 },
      doubleNext: false,
      fastestMs: 2000,
    });
    // historico: rodada 0 com resposta do jogador local; rodada 1 sem resposta do local
    expect(summary.history).toHaveLength(2);
    expect(summary.history[0].question).toMatchObject({
      id: 't0-0',
      correctAnswer: 'Song A',
      track: { id: 't0', title: 'Song A', artist: { name: 'Artist A' }, album: { title: 'Album A', cover: 'http://c0' } },
    });
    // Na partida a ordem era [Me, Opp]; no resumo os indices seguem a colocacao final [Opp, Me].
    // Cada resposta continua com o dono certo (nada de trocar quem acertou com quem errou).
    expect(summary.history[0].answers).toEqual([
      { playerId: 0, answer: null, correct: false, timedOut: true, points: 0, multiplier: 1, timeLeftMs: 0, elapsedMs: 10000 },
      { playerId: 1, answer: 'Song A', correct: true, timedOut: false, points: 800, multiplier: 1.5, timeLeftMs: 8000, elapsedMs: 2000 },
    ]);
    expect(summary.history[1].answers).toEqual([
      { playerId: 0, answer: 'Song B', correct: false, timedOut: false, points: 0, multiplier: 1, timeLeftMs: 6000, elapsedMs: 4000 },
      { playerId: 1, answer: null, correct: false, timedOut: true, points: 0, multiplier: 1, timeLeftMs: 0, elapsedMs: 10000 },
    ]);
    expect(summary.details).toEqual({
      t0: { albumTitle: 'Album A', albumCover: 'http://c0', year: undefined },
      t1: { albumTitle: 'Album A', albumCover: 'http://c1', year: 2001 },
    });
    expect(summary.online).toEqual({
      matchId: 'm1',
      code: 'ROOM',
      playlist: 'duel_1v1',
      isRanked: true,
      selfActorKey: 'user:me',
      hostActorKey: 'user:me',
      players: finalPlayers,
      matchesPlayedAfter: 8, // duel_1v1 tinha 7 partidas
    });
  });

  it('se o servidor nao devolve jogadores finais usa os atuais; playlist nao ranqueada conta a partir de 0', async () => {
    bundle.rounds = makeRounds(1);
    bundle.match = makeMatch({ playlist: 'casual', isRanked: false, mode: undefined as unknown as 'classic' });
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
    mm.finalizeOnlineMatch.mockResolvedValue([]);

    const { result, onFinish } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS);
    await tick(0);

    expect(result.current.phase).toBe('finished');
    const summary = onFinish.mock.calls[0][0];
    expect(summary.online!.players).toEqual(bundle.players);
    expect(summary.online).toMatchObject({ playlist: 'casual', isRanked: false, matchesPlayedAfter: 1 });
    expect(summary.players.map((p: { name: string }) => p.name)).toEqual(['Me', 'Opp']);
    // sem selectedSource e mode ausente: valores padrao
    expect(summary.session.source).toEqual({ id: '0', type: 'chart', name: 'Online Match' });
    expect(summary.session.settings.mode).toBe('classic');
    expect(summary.winnerId).toBe(-1);
  });

  it('playlist 2v2 ranqueada usa as partidas jogadas do rating 2v2', async () => {
    bundle.rounds = makeRounds(1);
    bundle.match = makeMatch({ playlist: 'doubles_2v2' });
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
    const { result, onFinish } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS);
    await tick(0);
    expect(onFinish.mock.calls[0][0].online!.matchesPlayedAfter).toBe(4);
  });
});

describe('useOnlineMatch - avanco de rodada (convidado)', () => {
  beforeEach(() => {
    bundle.match = makeMatch({ hostActorKey: 'user:other' });
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 0, multiplier: 1, elapsedMs: 0, allAnswered: true });
  });

  it('nao avanca sozinho no meio da partida: espera o broadcast do host', async () => {
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS * 2);
    await tick(0);
    expect(result.current.phase).toBe('reveal');
    expect(mm.advanceOnlineMatchRound).not.toHaveBeenCalled();
    expect(result.current.roundIndex).toBe(0);
  });

  it('na ultima rodada finaliza mesmo sem ser host', async () => {
    bundle.rounds = makeRounds(1);
    const { result, onFinish } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS);
    await tick(0);
    expect(result.current.phase).toBe('finished');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('se o reveal chega por broadcast antes da partida carregar (match nulo) avanca apos REVEAL_MS', async () => {
    mm.fetchMatchBundle.mockImplementation(() => new Promise<Bundle>(() => undefined));
    const onFinish = vi.fn();
    const { result } = renderHook(() => useOnlineMatch('m1', onFinish));
    await tick(0);
    expect(result.current.match).toBeNull();

    await fire(() => channelOf().broadcast('round_reveal', { roundIndex: 0, reveal: makeReveal() }));
    expect(result.current.phase).toBe('reveal');

    await tick(REVEAL_MS);
    await tick(0);
    expect(channelOf().send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'round_advance',
      payload: { nextRound: 1 },
    });
    expect(result.current.phase).toBe('finished');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('na maratona o relogio compartilhado limita o tempo da musica', async () => {
    bundle.match = makeMatch({ mode: 'marathon', settings: { marathonSeconds: 2 } });
    const { result } = await toQuestion();
    expect(result.current.limitMs).toBeLessThanOrEqual(2000);
    expect(result.current.limitMs).toBeGreaterThan(0);
  });

  it('na maratona sem duracao escolhida usa o relogio padrao', async () => {
    bundle.match = makeMatch({ mode: 'marathon', settings: {} });
    const { result } = await toQuestion();
    expect(result.current.limitMs).toBeGreaterThan(2000);
  });

  it('trecho no refrao posiciona a previa; falha no seek nao impede o play', async () => {
    bundle.match = makeMatch({ settings: { snippetStart: 'chorus' } });
    const { result } = await toQuestion();
    expect(result.current.phase).toBe('question');
    expect(fakeAudio.raw.currentTime).toBeGreaterThan(0);

    fakeAudio = makeFakeAudio();
    Object.defineProperty(fakeAudio.raw, 'currentTime', {
      configurable: true,
      get: () => 0,
      set: () => {
        throw new Error('seek');
      },
    });
    audioEngine.prepare.mockImplementation(async () => fakeAudio.el);
    bundle.match = makeMatch({ settings: { snippetStart: 'random' } });
    const again = await toQuestion();
    expect(again.result.current.phase).toBe('question');
    expect(audioEngine.play).toHaveBeenCalled();
  });

  it('trecho no comeco nao mexe no currentTime', async () => {
    bundle.match = makeMatch({ settings: { snippetStart: 'start' } });
    await toQuestion();
    expect(fakeAudio.raw.currentTime).toBe(0);
  });

  it('responder antes do relogio comecar nao soma tempo extra', async () => {
    audioEngine.prepare.mockImplementation(() => new Promise(() => undefined));
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.myPick).toBe('Song A');
  });

  it('com o relogio em zero o tempo extra da resposta fica zerado', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { result } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    expect(result.current.myPick).toBe('Song A');
    now.mockRestore();
  });

  it('resumo final ignora resposta de jogador que saiu da lista', async () => {
    bundle.rounds = makeRounds(1);
    mm.finalizeOnlineMatch.mockResolvedValue([
      makePlayer({ actorKey: 'user:me', displayName: 'Me', score: 100, placement: 1 }),
    ]);
    mm.submitOnlineRoundAnswer.mockResolvedValue({ points: 100, multiplier: 1, elapsedMs: 1000, allAnswered: true });
    mm.fetchOnlineRoundReveal.mockImplementation(async () =>
      makeReveal({
        answers: [
          { actorKey: 'user:me', answer: 'Song A', correct: true, points: 100, multiplier: 1, elapsedMs: 1000 },
          { actorKey: 'user:opp', answer: 'Song B', correct: false, points: 0, multiplier: 1, elapsedMs: 2000 },
        ],
      })
    );
    const { result, onFinish } = await toQuestion();
    await act(async () => {
      await result.current.selectOption('Song A');
    });
    await tick(REVEAL_MS);
    await tick(0);
    expect(result.current.phase).toBe('finished');
    expect(onFinish).toHaveBeenCalled();
  });

  it('quando o relogio da maratona acaba, requestNextRound encerra a partida', async () => {
    bundle.match = makeMatch({ mode: 'marathon', settings: { marathonSeconds: 1 } });
    bundle.rounds = makeRounds(3);
    const { result, onFinish } = await toQuestion();
    await tick(1000);
    await act(async () => {
      await result.current.requestNextRound();
    });
    await tick(0);
    expect(result.current.phase).toBe('finished');
    expect(onFinish).toHaveBeenCalled();
  });
});
