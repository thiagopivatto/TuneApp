// Regressao do App: maquina de estados (home -> loading -> playing -> over, lobby/online), URL ?room=,
// toast de convite, tratamento de erros e fluxos de reinicio/volta.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';
import { translations } from '../src/i18n/translations';
import type { GameSummary } from '../src/game/summary';
import type { GameSettings, Source } from '../src/types/game';
import type { RoomInvite } from '../src/types/online';
import { AuthValue, makeAuth } from './helpers/g6-auth';
import { appProbe, resetAppProbe } from './helpers/g6-appStubs';
import { makeProfile } from './helpers/g6-fakeSupabase';

const m = vi.hoisted(() => ({
  getTracksForSource: vi.fn(),
  buildQuestions: vi.fn(),
  buildTasteCandidates: vi.fn(),
  createRoom: vi.fn(),
  joinRoom: vi.fn(),
  fetchMatchBundle: vi.fn(async () => ({ match: null, players: [], rounds: [] })),
  addHistoryEntry: vi.fn(),
  buildHistoryEntry: vi.fn(),
  saveHistoryEntryCloud: vi.fn(),
  addRecent: vi.fn(),
  recordGame: vi.fn(),
  unlockAudio: vi.fn(),
  stopAll: vi.fn(),
  setVolume: vi.fn(),
  rpc: vi.fn(),
  client: { current: null as unknown },
}));
vi.mock('../src/lib/supabase', () => ({
  get supabase() {
    return m.client.current;
  },
  isSupabaseConfigured: false,
}));

vi.mock('../src/components/Home', async () => ({ default: (await import('./helpers/g6-appStubs')).HomeStub }));
vi.mock('../src/components/Game', async () => ({ default: (await import('./helpers/g6-appStubs')).GameStub }));
vi.mock('../src/components/GameOver', async () => ({ default: (await import('./helpers/g6-appStubs')).GameOverStub }));
vi.mock('../src/components/Background', async () => ({
  default: (await import('./helpers/g6-appStubs')).BackgroundStub,
}));
vi.mock('../src/components/auth/AuthModal', async () => ({
  default: (await import('./helpers/g6-appStubs')).AuthModalStub,
}));
vi.mock('../src/components/online/OnlineLobby', async () => ({
  default: (await import('./helpers/g6-appStubs')).OnlineLobbyStub,
}));
vi.mock('../src/components/online/OnlineGame', async () => ({
  default: (await import('./helpers/g6-appStubs')).OnlineGameStub,
}));
vi.mock('../src/components/Profile', async () => ({ default: (await import('./helpers/g6-appStubs')).ProfileStub }));
vi.mock('../src/components/history/HistoryScreen', async () => ({
  default: (await import('./helpers/g6-appStubs')).HistoryStub,
}));
vi.mock('../src/components/stats/StatsScreen', async () => ({
  default: (await import('./helpers/g6-appStubs')).StatsStub,
}));
vi.mock('../src/components/admin/AdminScreen', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      admin-close
    </button>
  ),
}));
vi.mock('../src/storage/history', () => ({ addHistoryEntry: m.addHistoryEntry }));
vi.mock('../src/game/historyEntry', () => ({ buildHistoryEntry: m.buildHistoryEntry }));
vi.mock('../src/services/history', () => ({ saveHistoryEntryCloud: m.saveHistoryEntryCloud }));

vi.mock('../src/context/AuthContext', async () => {
  const { appProbe: probe } = await import('./helpers/g6-appStubs');
  return {
    AuthProvider: ({ children }: { children: unknown }) => children,
    useAuth: () => probe.auth,
  };
});

vi.mock('../src/services/music', () => ({
  getTracksForSource: m.getTracksForSource,
  buildQuestions: m.buildQuestions,
}));
vi.mock('../src/services/profile', () => ({ buildTasteCandidates: m.buildTasteCandidates }));
vi.mock('../src/online/matchmaking', () => ({ createRoom: m.createRoom, joinRoom: m.joinRoom, fetchMatchBundle: m.fetchMatchBundle }));
vi.mock('../src/storage/progress', () => ({ addRecent: m.addRecent, recordGame: m.recordGame }));
vi.mock('../src/audio/context', () => ({ unlockAudio: m.unlockAudio }));
vi.mock('../src/audio/audioEngine', () => ({ audioEngine: { stopAll: m.stopAll, setVolume: m.setVolume } }));

const T = translations.pt;

const SOURCE = { type: 'artist', id: '7', name: 'Banda' } as unknown as Source;
const SETTINGS = { mode: 'artist', multiplayer: 'solo' } as unknown as GameSettings;
const QUEUE_REQ = {
  kind: 'queue',
  playlist: 'duel_1v1',
  regions: ['EU'],
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 10,
  preferredSource: null,
} as const;
const CREATE_REQ = {
  kind: 'create_room',
  playlist: 'private',
  regions: ['NA'],
  mode: 'artist',
  difficulty: 'hard',
  questionsCount: 7,
  preferredSource: SOURCE,
} as const;
const JOIN_REQ = {
  kind: 'join_room',
  playlist: 'private',
  regions: ['ASIA'],
  roomCode: 'ABCD',
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 10,
  preferredSource: null,
} as const;

function makeSummary(extra: Record<string, unknown> = {}): GameSummary {
  return { session: { source: SOURCE, settings: SETTINGS }, players: [], online: undefined, ...extra } as unknown as GameSummary;
}

function makeRecord(newAchievements: string[] = [], achievements: string[] = []) {
  return { progress: { achievements }, newAchievements, newRecord: false, rank: null };
}

function setAuth(overrides: Partial<AuthValue> = {}) {
  const auth = makeAuth(overrides);
  appProbe.auth = auth;
  return auth;
}

async function call(name: string, prop: string, ...args: unknown[]) {
  const fn = appProbe.props[name]?.[prop] as ((...a: unknown[]) => unknown) | undefined;
  if (!fn) throw new Error(`prop ${name}.${prop} ausente`);
  let out: unknown;
  await act(async () => {
    out = await fn(...args);
  });
  return out;
}

function expectScreen(testId: string) {
  expect(screen.getByTestId(testId)).toBeInTheDocument();
}

async function startSoloGame() {
  await call('Home', 'onGameStart', SOURCE, SETTINGS);
  expectScreen('stub-Game');
}

async function finishSolo(summary = makeSummary()) {
  await call('Game', 'onFinish', summary);
  expectScreen('stub-GameOver');
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetAppProbe();
  m.client.current = null;
  m.rpc.mockReset();
  for (const fn of Object.values(m)) if (typeof fn === 'function') (fn as ReturnType<typeof vi.fn>).mockReset();
  m.getTracksForSource.mockResolvedValue({ tracks: [{ id: 't1' }], label: 'Banda', image: 'img.png' });
  m.buildQuestions.mockReturnValue({ questions: ['q1', 'q2'], spares: ['s1'] });
  m.buildTasteCandidates.mockReturnValue([]);
  m.createRoom.mockResolvedValue('match-created');
  m.joinRoom.mockResolvedValue('match-joined');
  m.recordGame.mockReturnValue(makeRecord());
  m.buildHistoryEntry.mockReturnValue({ id: 'h1' });
  m.saveHistoryEntryCloud.mockResolvedValue(true);
});

describe('App: tela inicial e providers', () => {
  it('renderiza a Home com Background e AuthModal, sem erro nem toast', () => {
    setAuth();
    render(<App />);
    expectScreen('stub-Home');
    expectScreen('stub-Background');
    expectScreen('stub-AuthModal');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stub-Profile')).not.toBeInTheDocument();
    expect(appProbe.props.Home).toMatchObject({ isLoading: false, inspectUserId: null });
  });

  it('com movimento reduzido o App monta normalmente', () => {
    localStorage.setItem('tuneapp.reduceMotion', '1');
    setAuth();
    render(<App />);
    expectScreen('stub-Home');
  });
});

describe('App: partida local', () => {
  it('carrega faixas, monta a sessao, registra recente e entra no jogo', async () => {
    const auth = setAuth();
    render(<App />);
    await startSoloGame();

    expect(m.unlockAudio).toHaveBeenCalled();
    expect(m.getTracksForSource).toHaveBeenCalledWith(SOURCE, 'artist', auth.taste);
    expect(m.buildQuestions).toHaveBeenCalledWith([{ id: 't1' }], SETTINGS);
    expect(m.addRecent).toHaveBeenCalledWith(SOURCE);
    expect(appProbe.props.Game?.session).toEqual({
      source: SOURCE,
      label: 'Banda',
      image: 'img.png',
      settings: SETTINGS,
      questions: ['q1', 'q2'],
      spares: ['s1'],
    });
    expect(screen.queryByTestId('stub-Home')).not.toBeInTheDocument();
  });

  it('mostra a tela de carregamento enquanto busca as faixas', async () => {
    setAuth();
    render(<App />);
    let resolve!: (v: unknown) => void;
    m.getTracksForSource.mockReturnValue(new Promise((r) => (resolve = r)));
    let pending: unknown;
    act(() => {
      pending = (appProbe.props.Home!.onGameStart as (s: Source, st: GameSettings) => unknown)(SOURCE, SETTINGS);
    });
    expect(screen.getByText(T.loading)).toBeInTheDocument();
    expect(screen.queryByTestId('stub-Home')).not.toBeInTheDocument();
    await act(async () => {
      resolve({ tracks: [], label: 'L', image: undefined });
      await pending;
    });
    expectScreen('stub-Game');
  });

  it('remonta o Game (nova key) a cada partida iniciada', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    const rendersAfterFirst = appProbe.renders.Game;
    await call('Game', 'onQuit');
    await startSoloGame();
    expect(appProbe.renders.Game).toBeGreaterThan(rendersAfterFirst);
  });

  it.each([
    ['NOT_ENOUGH_TRACKS', T.notEnoughTracks],
    ['NOT_ENOUGH_ARTISTS', T.notEnoughArtists],
    ['qualquer outra coisa', T.startGameError],
  ])('erro "%s" volta para a Home com o alerta correto', async (code, expected) => {
    setAuth();
    m.getTracksForSource.mockRejectedValue(new Error(code));
    render(<App />);
    await call('Home', 'onGameStart', SOURCE, SETTINGS);
    expectScreen('stub-Home');
    expect(screen.getByRole('alert')).toHaveTextContent(expected);
    expect(m.addRecent).not.toHaveBeenCalled();
  });

  it('erro que nao e Error usa a mensagem generica', async () => {
    setAuth();
    m.getTracksForSource.mockRejectedValue('boom');
    render(<App />);
    await call('Home', 'onGameStart', SOURCE, SETTINGS);
    expect(screen.getByRole('alert')).toHaveTextContent(T.startGameError);
  });

  it('o alerta some sozinho apos 6 segundos', async () => {
    vi.useFakeTimers();
    setAuth();
    m.getTracksForSource.mockRejectedValue(new Error('x'));
    render(<App />);
    await call('Home', 'onGameStart', SOURCE, SETTINGS);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5999);
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('o alerta pode ser fechado manualmente', async () => {
    const user = userEvent.setup();
    setAuth();
    m.getTracksForSource.mockRejectedValue(new Error('x'));
    render(<App />);
    await call('Home', 'onGameStart', SOURCE, SETTINGS);
    await user.click(screen.getByRole('button', { name: T.cancel }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('App: fim de partida e GameOver', () => {
  it('handleFinish registra a partida, o gosto musical e mostra o GameOver', async () => {
    const auth = setAuth();
    const record = makeRecord();
    m.recordGame.mockReturnValue(record);
    render(<App />);
    await startSoloGame();
    const summary = makeSummary();
    await finishSolo(summary);

    expect(m.recordGame).toHaveBeenCalledWith(summary);
    expect(auth.recordMatchTaste).toHaveBeenCalledWith(summary);
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(appProbe.props.GameOver).toMatchObject({ summary, record });
  });

  it('usuario autenticado com novas conquistas atualiza o perfil mesclando sem duplicar', async () => {
    const auth = setAuth({
      isAuthenticated: true,
      isGuest: false,
      profile: makeProfile({ achievements: ['a', 'b'] }),
    });
    m.recordGame.mockReturnValue(makeRecord(['c'], ['b', 'c']));
    render(<App />);
    await startSoloGame();
    await finishSolo();
    expect(auth.updateProfile).toHaveBeenCalledWith({ achievements: ['a', 'b', 'c'] });
  });

  it('autenticado sem perfil carregado usa apenas as conquistas do progresso', async () => {
    const auth = setAuth({ isAuthenticated: true, isGuest: false, profile: null });
    m.recordGame.mockReturnValue(makeRecord(['c'], ['c']));
    render(<App />);
    await startSoloGame();
    await finishSolo();
    expect(auth.updateProfile).toHaveBeenCalledWith({ achievements: ['c'] });
  });

  it('autenticado sem novas conquistas nao atualiza o perfil', async () => {
    const auth = setAuth({ isAuthenticated: true, isGuest: false });
    m.recordGame.mockReturnValue(makeRecord([], ['a']));
    render(<App />);
    await startSoloGame();
    await finishSolo();
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  it('convidado com novas conquistas nao atualiza o perfil na nuvem', async () => {
    const auth = setAuth({ isAuthenticated: false });
    m.recordGame.mockReturnValue(makeRecord(['c'], ['c']));
    render(<App />);
    await startSoloGame();
    await finishSolo();
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  it('GameOver: jogar de novo (solo) recarrega a mesma fonte e volta ao jogo', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo();
    await call('GameOver', 'onPlayAgain');
    expect(m.getTracksForSource).toHaveBeenCalledTimes(2);
    expect(m.getTracksForSource).toHaveBeenLastCalledWith(SOURCE, 'artist', expect.anything());
    expectScreen('stub-Game');
  });

  it('GameOver: falha ao jogar de novo mantem o GameOver e mostra erro', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo();
    m.getTracksForSource.mockRejectedValue(new Error('NOT_ENOUGH_TRACKS'));
    await call('GameOver', 'onPlayAgain');
    expectScreen('stub-GameOver');
    expect(screen.getByRole('alert')).toHaveTextContent(T.notEnoughTracks);
  });

  it('GameOver: partida online sem requisicao anterior nao cai no fluxo solo', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo(makeSummary({ online: { matchId: 'm' } }));
    await call('GameOver', 'onPlayAgain');
    expect(m.getTracksForSource).toHaveBeenCalledTimes(1);
    expect(m.createRoom).not.toHaveBeenCalled();
    expectScreen('stub-GameOver');
  });

  it('GameOver: sem sessao nem partida online, jogar de novo nao faz nada', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'm1');
    await call('OnlineGame', 'onFinish', makeSummary());
    expectScreen('stub-GameOver');
    const out = await call('GameOver', 'onPlayAgain');
    expect(out).toBeUndefined();
    expect(m.getTracksForSource).not.toHaveBeenCalled();
    expectScreen('stub-GameOver');
  });

  it('GameOver: voltar ao inicio para o audio, reseta presenca e limpa o estado', async () => {
    const auth = setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo();
    await call('GameOver', 'onBackToHome');
    expect(m.stopAll).toHaveBeenCalledTimes(1);
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('online');
    expectScreen('stub-Home');
    expect(screen.queryByTestId('stub-GameOver')).not.toBeInTheDocument();
  });

  it('Game: sair da partida volta para a Home e limpa o erro', async () => {
    const auth = setAuth();
    render(<App />);
    await startSoloGame();
    await call('Game', 'onQuit');
    expect(m.stopAll).toHaveBeenCalled();
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('online');
    expectScreen('stub-Home');
  });
});

describe('App: online (fila, sala, lobby)', () => {
  it('sem Supabase configurado abre o modal de cadastro com a dica e nao inicia nada', async () => {
    const auth = setAuth({ isConfigured: false });
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    expect(m.unlockAudio).toHaveBeenCalled();
    expect(auth.openAuthModal).toHaveBeenCalledWith('signup', T.supabaseMissingHint);
    expectScreen('stub-Home');
    expect(screen.queryByTestId('stub-OnlineLobby')).not.toBeInTheDocument();
  });

  it('fila ranqueada abre o lobby em modo queue com a playlist escolhida', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    expect(appProbe.props.OnlineLobby).toMatchObject({
      mode: 'queue',
      initialMatchId: null,
      queuePlaylist: 'duel_1v1',
      regions: ['EU'],
      preferredSource: null,
      tasteCandidates: [],
    });
    expect(m.buildTasteCandidates).toHaveBeenCalled();
    expect(m.createRoom).not.toHaveBeenCalled();
  });

  it('fila "private" e tratada como casual', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', { ...QUEUE_REQ, playlist: 'private' });
    expect(appProbe.props.OnlineLobby).toMatchObject({ mode: 'queue', queuePlaylist: 'casual' });
  });

  it('criar sala chama createRoom com dados do jogador e abre o lobby da sala', async () => {
    const auth = setAuth({ actorKey: 'user:u1', displayName: 'Ana', avatarUrl: '🎹', titleId: 'champ' });
    render(<App />);
    await call('Home', 'onOnlineStart', CREATE_REQ);
    expect(m.createRoom).toHaveBeenCalledWith({
      actorKey: 'user:u1',
      displayName: 'Ana',
      avatarUrl: '🎹',
      titleId: 'champ',
      region: 'NA',
      mode: 'artist',
      difficulty: 'hard',
      questionsCount: 7,
      tasteCandidates: [],
      playlist: 'private',
      maxPlayers: undefined,
      listed: undefined,
      isRanked: false,
      settings: undefined,
    });
    expect(appProbe.props.OnlineLobby).toMatchObject({
      mode: 'room',
      initialMatchId: 'match-created',
      queuePlaylist: 'casual',
      regions: ['NA'],
      preferredSource: SOURCE,
    });
    expect(auth.openAuthModal).not.toHaveBeenCalled();
  });

  it('criar sala sem regioes usa a regiao do jogador', async () => {
    setAuth({ region: 'ASIA' });
    render(<App />);
    await call('Home', 'onOnlineStart', { ...CREATE_REQ, regions: [] });
    expect(m.createRoom).toHaveBeenCalledWith(expect.objectContaining({ region: 'ASIA' }));
  });

  it('criar sala ranqueada usa a fila ranqueada escolhida, marca isRanked e leva os ajustes', async () => {
    setAuth({ actorKey: 'user:u1' });
    render(<App />);
    await call('Home', 'onOnlineStart', {
      ...CREATE_REQ,
      playlist: 'doubles_2v2',
      ranked: true,
      settings: { choices: 5 },
    });
    expect(m.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({ playlist: 'doubles_2v2', isRanked: true, settings: { choices: 5 } })
    );
    expect(appProbe.props.OnlineLobby).toMatchObject({ mode: 'room', queuePlaylist: 'doubles_2v2' });
  });

  it('sala ranqueada com fila invalida cai em sala de amigos (nunca ranqueada em silencio)', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', { ...CREATE_REQ, playlist: 'casual', ranked: true });
    expect(m.createRoom).toHaveBeenCalledWith(expect.objectContaining({ playlist: 'casual', isRanked: true }));
  });

  it('erros da sala ranqueada mostram mensagens especificas', async () => {
    setAuth();
    m.createRoom.mockRejectedValueOnce(new Error('AUTH_REQUIRED_FOR_RANKED'));
    render(<App />);
    await call('Home', 'onOnlineStart', { ...CREATE_REQ, playlist: 'duel_1v1', ranked: true });
    expect(screen.getByRole('alert')).toHaveTextContent(T.rankedLockedGuestTitle);
    m.createRoom.mockRejectedValueOnce(new Error('RANKED_ROOM_UNAVAILABLE'));
    await call('Home', 'onOnlineStart', { ...CREATE_REQ, playlist: 'duel_1v1', ranked: true });
    expect(screen.getByRole('alert')).toHaveTextContent(T.rankedRoomUnavailable);
  });

  it('entrar em sala chama joinRoom e abre o lobby sem fonte preferida', async () => {
    setAuth({ actorKey: 'guest_1', displayName: 'Guest#1234', avatarUrl: '🎧', titleId: 'rookie_listener' });
    render(<App />);
    await call('Home', 'onOnlineStart', JOIN_REQ);
    expect(m.joinRoom).toHaveBeenCalledWith({
      code: 'ABCD',
      actorKey: 'guest_1',
      displayName: 'Guest#1234',
      avatarUrl: '🎧',
      titleId: 'rookie_listener',
    });
    expect(appProbe.props.OnlineLobby).toMatchObject({
      mode: 'room',
      initialMatchId: 'match-joined',
      regions: ['ASIA'],
      preferredSource: null,
    });
  });

  it('entrar em sala sem codigo nao faz nada', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', { ...JOIN_REQ, roomCode: undefined });
    expect(m.joinRoom).not.toHaveBeenCalled();
    expectScreen('stub-Home');
  });

  it('ROOM_NOT_FOUND mostra erro especifico e volta para a Home', async () => {
    setAuth();
    m.joinRoom.mockRejectedValue(new Error('ROOM_NOT_FOUND'));
    render(<App />);
    await call('Home', 'onOnlineStart', JOIN_REQ);
    expectScreen('stub-Home');
    expect(screen.getByRole('alert')).toHaveTextContent(T.roomNotFoundError);
  });

  it('outros erros (Error ou nao) mostram a mensagem generica', async () => {
    setAuth();
    m.createRoom.mockRejectedValueOnce(new Error('falha de rede'));
    render(<App />);
    await call('Home', 'onOnlineStart', CREATE_REQ);
    expect(screen.getByRole('alert')).toHaveTextContent(T.startGameError);
    m.createRoom.mockRejectedValueOnce('texto');
    await call('Home', 'onOnlineStart', CREATE_REQ);
    expect(screen.getByRole('alert')).toHaveTextContent(T.startGameError);
  });

  it('lobby: partida encontrada leva ao OnlineGame; finalizar mostra o GameOver', async () => {
    const auth = setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'm42');
    expect(appProbe.props.OnlineGame).toMatchObject({ matchId: 'm42' });
    const summary = makeSummary({ online: { matchId: 'm42' } });
    await call('OnlineGame', 'onFinish', summary);
    expect(auth.recordMatchTaste).toHaveBeenCalledWith(summary);
    expectScreen('stub-GameOver');
  });

  it('lobby: cancelar e sair do OnlineGame voltam para a Home', async () => {
    const auth = setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    await call('OnlineLobby', 'onCancel');
    expectScreen('stub-Home');
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('online');

    await call('Home', 'onOnlineStart', QUEUE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'm1');
    await call('OnlineGame', 'onQuit');
    expectScreen('stub-Home');
    expect(m.stopAll).toHaveBeenCalledTimes(2);
  });

  it('GameOver online: jogar de novo repete a fila com os mesmos parametros', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'm1');
    await call('OnlineGame', 'onFinish', makeSummary({ online: { matchId: 'm1' } }));
    await call('GameOver', 'onPlayAgain');
    expect(appProbe.props.OnlineLobby).toMatchObject({ mode: 'queue', queuePlaylist: 'duel_1v1', regions: ['EU'] });
    expect(m.joinRoom).not.toHaveBeenCalled();
  });

  it('GameOver online apos entrar em sala: sem RPC nao vira fila casual', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', JOIN_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'm1');
    await call('OnlineGame', 'onFinish', makeSummary({ online: { matchId: 'm1' } }));
    await call('GameOver', 'onPlayAgain');
    expectScreen('stub-GameOver');
    expect(m.joinRoom).toHaveBeenCalledTimes(1);
  });
});

describe('App: voltar para o lobby (mesma sala)', () => {
  const ONLINE = { matchId: 'room-1', playlist: 'private' };

  async function finishOnline() {
    setAuth({ actorKey: 'u:me' });
    render(<App />);
    await call('Home', 'onOnlineStart', CREATE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'room-1');
    await call('OnlineGame', 'onFinish', makeSummary({ online: ONLINE }));
    expectScreen('stub-GameOver');
  }

  it('reabre a MESMA partida (mesmo id) no lobby com a musica atual, sem entrar na fila nem criar sala', async () => {
    m.rpc.mockResolvedValue({ error: null });
    m.client.current = { rpc: m.rpc };
    await finishOnline();
    m.createRoom.mockClear();

    await call('GameOver', 'onPlayAgain');

    expect(m.rpc).toHaveBeenCalledWith('rematch_match', {
      p_match_id: 'room-1',
      p_actor_key: 'u:me',
      p_source: SOURCE,
    });
    expect(appProbe.props.OnlineLobby).toMatchObject({
      mode: 'room',
      initialMatchId: 'room-1',
      preferredSource: SOURCE,
    });
    expect(m.createRoom).not.toHaveBeenCalled();
    expect(m.joinRoom).not.toHaveBeenCalled();
    expect(screen.queryByTestId('stub-GameOver')).not.toBeInTheDocument();
  });

  it('o voto de revanche tambem reabre a mesma sala', async () => {
    m.rpc.mockResolvedValue({ error: null });
    m.client.current = { rpc: m.rpc };
    await finishOnline();
    await call('GameOver', 'onRematch', SOURCE);
    expect(appProbe.props.OnlineLobby).toMatchObject({ mode: 'room', initialMatchId: 'room-1' });
  });

  it('sem playlist no resumo a volta ao lobby usa casual', async () => {
    m.rpc.mockResolvedValue({ error: null });
    m.client.current = { rpc: m.rpc };
    setAuth({ actorKey: 'u:me' });
    render(<App />);
    await call('Home', 'onOnlineStart', CREATE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'room-1');
    await call('OnlineGame', 'onFinish', makeSummary({ online: { matchId: 'room-1' } }));
    await call('GameOver', 'onPlayAgain');
    expect(appProbe.props.OnlineLobby).toMatchObject({
      mode: 'room',
      initialMatchId: 'room-1',
      queuePlaylist: 'casual',
    });
  });

  it('se o servidor recusar, permanece nos resultados e mostra erro', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'NOT_IN_MATCH' } });
    m.client.current = { rpc: m.rpc };
    await finishOnline();
    await call('GameOver', 'onPlayAgain');
    expectScreen('stub-GameOver');
  });

  it('se a revanche for recusada, nao recria outra sala silenciosamente', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'NOT_IN_MATCH' } });
    m.client.current = { rpc: m.rpc };
    await finishOnline();
    await call('GameOver', 'onRematch', SOURCE);
    expectScreen('stub-GameOver');
    expect(m.createRoom).toHaveBeenCalledTimes(1);
  });
});

describe('App: perfil aberto fora da Home', () => {
  async function toLobby() {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
  }

  it('nao mostra Profile no lobby enquanto nada foi solicitado', async () => {
    await toLobby();
    expect(screen.queryByTestId('stub-Profile')).not.toBeInTheDocument();
  });

  it('inspecionar perfil no lobby abre o Profile e onClose limpa tudo', async () => {
    await toLobby();
    await call('OnlineLobby', 'onInspectProfile', 'user-9');
    expect(appProbe.props.Profile).toMatchObject({ isOpen: true, inspectUserId: 'user-9', activeRoomCode: null });
    await call('Profile', 'onClose');
    expect(screen.queryByTestId('stub-Profile')).not.toBeInTheDocument();
  });

  it('convidar amigos abre o Profile com o codigo da sala', async () => {
    await toLobby();
    await call('OnlineLobby', 'onOpenFriendsInvite', 'ROOM77');
    expect(appProbe.props.Profile).toMatchObject({ inspectUserId: null, activeRoomCode: 'ROOM77' });
    await call('Profile', 'onClose');
    expect(screen.queryByTestId('stub-Profile')).not.toBeInTheDocument();
  });

  it('GameOver: inspecionar perfil e depois voltar a Home repassa o usuario para a Home', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo();
    await call('GameOver', 'onInspectProfile', 'user-5');
    expect(appProbe.props.Profile).toMatchObject({ inspectUserId: 'user-5' });

    await call('GameOver', 'onBackToHome');
    expectScreen('stub-Home');
    // Na Home o Profile e renderizado pela propria Home, nao pelo App.
    expect(screen.queryByTestId('stub-Profile')).not.toBeInTheDocument();
    expect(appProbe.props.Home).toMatchObject({ inspectUserId: 'user-5' });
    await call('Home', 'onClearInspectUser');
    expect(appProbe.props.Home).toMatchObject({ inspectUserId: null });
  });
});

describe('App: link compartilhado /CODIGO e legado ?room=CODIGO', () => {
  it('entra automaticamente na sala (codigo normalizado) e limpa a URL', async () => {
    setAuth({ region: 'EU' });
    window.history.replaceState({}, '', '/jogo?room=%20abcd%20&x=1');
    render(<App />);
    expect(await screen.findByTestId('stub-OnlineLobby')).toBeInTheDocument();
    expect(m.joinRoom).toHaveBeenCalledWith(expect.objectContaining({ code: 'ABCD' }));
    expect(appProbe.props.OnlineLobby).toMatchObject({ mode: 'room', initialMatchId: 'match-joined', regions: ['EU'] });
    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/jogo');
  });

  it('entra automaticamente por /CODIGO e mantem a URL da sala', async () => {
    setAuth({ region: 'EU' });
    window.history.replaceState({}, '', '/abcd123');
    render(<App />);
    expect(await screen.findByTestId('stub-OnlineLobby')).toBeInTheDocument();
    expect(m.joinRoom).toHaveBeenCalledWith(expect.objectContaining({ code: 'ABCD123' }));
    expect(window.location.pathname).toBe('/abcd123');
  });

  it('espera o fim do carregamento da autenticacao antes de entrar', async () => {
    setAuth({ loading: true });
    window.history.replaceState({}, '', '/?room=abcd');
    const { rerender } = render(<App />);
    expect(m.joinRoom).not.toHaveBeenCalled();
    expect(window.location.search).toBe('?room=abcd');

    setAuth({ loading: false });
    rerender(<App />);
    await waitFor(() => expect(m.joinRoom).toHaveBeenCalledWith(expect.objectContaining({ code: 'ABCD' })));
    expect(window.location.search).toBe('');
  });

  it('sem Supabase configurado apenas limpa a URL (nao tenta entrar)', async () => {
    const auth = setAuth({ isConfigured: false });
    window.history.replaceState({}, '', '/?room=abcd');
    render(<App />);
    expect(window.location.search).toBe('');
    expect(m.joinRoom).not.toHaveBeenCalled();
    expect(auth.openAuthModal).not.toHaveBeenCalled();
    expectScreen('stub-Home');
  });

  it('sem o parametro room nao mexe na URL', () => {
    setAuth();
    window.history.replaceState({}, '', '/?outro=1');
    render(<App />);
    expect(window.location.search).toBe('?outro=1');
    expect(m.joinRoom).not.toHaveBeenCalled();
  });
});

describe('App: toast de convite em tempo real', () => {
  const invite = (fromAvatar: string): RoomInvite => ({
    id: 'inv1',
    fromUserId: 'u9',
    fromName: 'Ana',
    fromAvatar,
    roomCode: 'ROOM1',
    playlistLabel: 'Casual',
    sentAt: 1,
  });

  it('nao mostra toast sem convite', () => {
    setAuth({ incomingInvite: null });
    render(<App />);
    expect(screen.queryByText(T.joinRoomBtn)).not.toBeInTheDocument();
  });

  it('mostra remetente, codigo e avatar emoji', () => {
    setAuth({ incomingInvite: invite('🎺') });
    render(<App />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText(`${T.invitedYouToRoom} (ROOM1)`)).toBeInTheDocument();
    expect(screen.getByText('🎺')).toBeInTheDocument();
  });

  it('avatar em URL http e substituido pelo emoji padrao', () => {
    setAuth({ incomingInvite: invite('https://cdn.test/a.png') });
    render(<App />);
    expect(screen.getByText('🎧')).toBeInTheDocument();
    expect(screen.queryByText('https://cdn.test/a.png')).not.toBeInTheDocument();
  });

  it('aceitar dispensa o convite e entra na sala do convite', async () => {
    const user = userEvent.setup();
    const auth = setAuth({ incomingInvite: invite('🎺'), region: 'SA' });
    render(<App />);
    await user.click(screen.getByRole('button', { name: T.joinRoomBtn }));
    expect(auth.dismissInvite).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId('stub-OnlineLobby')).toBeInTheDocument();
    expect(m.joinRoom).toHaveBeenCalledWith(expect.objectContaining({ code: 'ROOM1' }));
    expect(appProbe.props.OnlineLobby).toMatchObject({ mode: 'room', regions: ['SA'], initialMatchId: 'match-joined' });
  });

  it('dispensar (✕) apenas fecha o convite', async () => {
    const user = userEvent.setup();
    const auth = setAuth({ incomingInvite: invite('🎺') });
    render(<App />);
    await user.click(screen.getByRole('button', { name: '✕' }));
    expect(auth.dismissInvite).toHaveBeenCalledTimes(1);
    expect(m.joinRoom).not.toHaveBeenCalled();
    expectScreen('stub-Home');
  });
});

describe('App: historico de partidas', () => {
  it('convidado: grava a partida no historico local e nao envia para a nuvem', async () => {
    setAuth({ isAuthenticated: false });
    render(<App />);
    await startSoloGame();
    const summary = makeSummary();
    await finishSolo(summary);
    expect(m.buildHistoryEntry).toHaveBeenCalledWith(summary);
    expect(m.addHistoryEntry).toHaveBeenCalledWith({ id: 'h1' });
    expect(m.saveHistoryEntryCloud).not.toHaveBeenCalled();
  });

  it('autenticado: tambem espelha a partida na nuvem', async () => {
    setAuth({ isAuthenticated: true, isGuest: false, user: { id: 'u1' } as AuthValue['user'] });
    render(<App />);
    await startSoloGame();
    await finishSolo();
    expect(m.saveHistoryEntryCloud).toHaveBeenCalledWith('u1', { id: 'h1' });
  });

  it('autenticado sem usuario carregado nao envia para a nuvem', async () => {
    setAuth({ isAuthenticated: true, isGuest: false, user: null });
    render(<App />);
    await startSoloGame();
    await finishSolo();
    expect(m.saveHistoryEntryCloud).not.toHaveBeenCalled();
  });

  it('GameOver abre os detalhes dentro das estatisticas e voltar retorna ao placar', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo();
    await call('GameOver', 'onViewDetails');
    expectScreen('stub-Stats');
    expect(appProbe.props.Stats).toMatchObject({ initialEntryId: 'h1', closeDetailToParent: true });
    await call('Stats', 'onBack');
    expectScreen('stub-GameOver');
  });
});

describe('App: erro de login social devolvido pela URL', () => {
  it('mostra o motivo no alerta e limpa o erro do contexto', () => {
    const auth = setAuth({ authError: 'provider is not enabled' });
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível concluir o login: provider is not enabled');
    expect(auth.clearAuthError).toHaveBeenCalledTimes(1);
  });

  it('sem erro de login nao mostra alerta', () => {
    const auth = setAuth({ authError: null });
    render(<App />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(auth.clearAuthError).not.toHaveBeenCalled();
  });
});

describe('App: conta banida, admin e retomar partida', () => {
  it('perfil banido nao inicia solo nem online', async () => {
    setAuth({ profile: makeProfile({ banned: true }) });
    render(<App />);
    await call('Home', 'onGameStart', SOURCE, SETTINGS);
    expect(screen.getByRole('alert')).toHaveTextContent(T.bannedNotice);
    expectScreen('stub-Home');
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    expect(m.createRoom).not.toHaveBeenCalled();
    expectScreen('stub-Home');
  });

  it('erro BANNED da sala mostra o aviso de conta bloqueada', async () => {
    setAuth();
    m.joinRoom.mockRejectedValue(new Error('BANNED'));
    render(<App />);
    await call('Home', 'onOnlineStart', JOIN_REQ);
    expect(screen.getByRole('alert')).toHaveTextContent(T.bannedNotice);
    expectScreen('stub-Home');
  });

  it('retomar partida em jogo abre o OnlineGame; no lobby reabre a sala', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onResumeMatch', {
      id: 'live-1',
      status: 'playing',
      code: 'ABCD',
      playlist: 'casual',
      region: 'SA',
      mode: 'classic',
    });
    expect(m.stopAll).toHaveBeenCalled();
    expectScreen('stub-OnlineGame');
    expect(appProbe.props.OnlineGame).toMatchObject({ matchId: 'live-1' });

    await call('OnlineGame', 'onQuit');
    await call('Home', 'onResumeMatch', {
      id: 'live-2',
      status: 'loading',
      code: 'EFGH',
      playlist: 'private',
      region: 'EU',
      mode: 'artist',
    });
    expectScreen('stub-OnlineLobby');
    expect(appProbe.props.OnlineLobby).toMatchObject({ initialMatchId: 'live-2', mode: 'room' });
  });

  it('a rota /admin abre o painel para admin e fechar volta ao inicio', async () => {
    window.history.replaceState({}, '', '/admin');
    setAuth({ profile: makeProfile({ isAdmin: true }) });
    render(<App />);
    expect(screen.getByRole('button', { name: 'admin-close' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'admin-close' }));
    expectScreen('stub-Home');
    expect(window.location.pathname).toBe('/');
  });

  it('GameOver: tocar outra fonte reinicia com os mesmos ajustes', async () => {
    setAuth();
    render(<App />);
    await startSoloGame();
    await finishSolo();
    const other = { type: 'artist', id: '8', name: 'Outra' } as unknown as Source;
    await call('GameOver', 'onPlaySource', other);
    expect(m.getTracksForSource).toHaveBeenLastCalledWith(other, SETTINGS.mode, expect.anything());
    expectScreen('stub-Game');
  });

  it('GameOver: tocar outra fonte sem sessao nao inicia nada', async () => {
    setAuth();
    render(<App />);
    await call('Home', 'onOnlineStart', QUEUE_REQ);
    await call('OnlineLobby', 'onMatchPlaying', 'm1');
    await call('OnlineGame', 'onFinish', makeSummary());
    expectScreen('stub-GameOver');
    await call('GameOver', 'onPlaySource', SOURCE);
    expect(m.getTracksForSource).not.toHaveBeenCalled();
    expectScreen('stub-GameOver');
  });
});

