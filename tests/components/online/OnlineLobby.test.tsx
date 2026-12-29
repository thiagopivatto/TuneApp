import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { VolumeProvider } from '../../../src/context/VolumeContext';
import OnlineLobby from '../../../src/components/online/OnlineLobby';
import {
  enqueueOrFindMatch,
  fetchMatchBundle,
  leaveQueue,
  leaveRoom,
  pickWinningTheme,
  seedOnlineMatchRounds,
  setPlayerReady,
  submitThemeVote,
  updateLobbyMatch,
} from '../../../src/online/matchmaking';
import {
  type AuthValue,
  makeAuth,
  makeFakeSupabase,
  makeMatch,
  makePlayer,
  makeRound,
  makeSource,
} from '../../helpers/g5-fixtures';

const h = vi.hoisted(() => ({
  auth: null as unknown,
  supabase: null as unknown,
  lastOnChange: null as null | ((patch: Record<string, unknown>) => void),
}));

vi.mock('../../../src/lib/supabase', () => ({
  get supabase() {
    return h.supabase;
  },
  isSupabaseConfigured: true,
}));
vi.mock('../../../src/context/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('../../../src/online/matchmaking', () => ({
  enqueueOrFindMatch: vi.fn(),
  fetchMatchBundle: vi.fn(),
  leaveQueue: vi.fn(),
  leaveRoom: vi.fn(),
  pickWinningTheme: vi.fn(),
  seedOnlineMatchRounds: vi.fn(),
  setPlayerReady: vi.fn(),
  submitThemeVote: vi.fn(),
  updateLobbyMatch: vi.fn(),
}));
vi.mock('../../../src/components/home/SetupWizard', () => ({
  default: (props: {
    room?: boolean;
    lobbyEdit?: boolean;
    onChange: (patch: Record<string, unknown>) => void;
    onStart: (source: unknown) => void;
    onOpenProfile?: () => void;
  }) => {
    h.lastOnChange = props.onChange;
    return (
    <div data-testid="wizard" data-room={String(!!props.room)} data-lobby-edit={String(!!props.lobbyEdit)}>
      <button onClick={() => props.onChange({ mode: 'artist' })}>set-artist-mode</button>
      <button onClick={() => props.onChange({ mode: 'complete' })}>set-complete-mode</button>
      <button onClick={() => props.onChange({ choices: 5 })}>set-five</button>
      <button onClick={() => props.onStart({ id: 'edit-src', type: 'artist', name: 'Edit Src' })}>apply-edit</button>
      <button onClick={() => props.onOpenProfile?.()}>open-profile</button>
    </div>
    );
  },
}));
vi.mock('../../../src/components/rank/RankEmblem', async () => ({
  default: (await import('../../helpers/g5-childMocks')).RankEmblemStub,
}));

type Props = ComponentProps<typeof OnlineLobby>;

const REGIONS: Props['regions'] = ['SA', 'NA'];
const TASTE: Props['tasteCandidates'] = [makeSource({ id: 'taste' })];

let auth: AuthValue;
let fake: ReturnType<typeof makeFakeSupabase>;

const mEnqueue = vi.mocked(enqueueOrFindMatch);
const mFetch = vi.mocked(fetchMatchBundle);
const mLeave = vi.mocked(leaveQueue);
const mLeaveRoom = vi.mocked(leaveRoom);
const mReady = vi.mocked(setPlayerReady);
const mPick = vi.mocked(pickWinningTheme);
const mSeed = vi.mocked(seedOnlineMatchRounds);
const mVote = vi.mocked(submitThemeVote);
const mUpdate = vi.mocked(updateLobbyMatch);

function makeProps(overrides: Partial<Props> = {}): Props {
  return {
    mode: 'room',
    initialMatchId: 'm1',
    queuePlaylist: 'casual',
    regions: REGIONS,
    tasteCandidates: TASTE,
    preferredSource: null,
    onMatchPlaying: vi.fn(),
    onCancel: vi.fn(),
    onOpenFriendsInvite: vi.fn(),
    onInspectProfile: vi.fn(),
    ...overrides,
  };
}

function ui(props: Props) {
  return (
    <LanguageProvider>
      <VolumeProvider>
        <OnlineLobby {...props} />
      </VolumeProvider>
    </LanguageProvider>
  );
}

function renderLobby(overrides: Partial<Props> = {}) {
  const props = makeProps(overrides);
  const utils = render(ui(props));
  return {
    props,
    ...utils,
    rerenderWith: (next: Partial<Props>) => {
      const merged = { ...props, ...next };
      utils.rerender(ui(merged));
      return merged;
    },
  };
}

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
// Avanca o relogio em passos de 500ms, cada um dentro do seu proprio act, para que os
// timers encadeados (setTimeout agendado apos cada re-render) sejam realmente disparados.
const advance = async (ms: number) => {
  for (let left = ms; left > 0; left -= 500) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(500, left));
    });
  }
};

function setBundle(
  match: ReturnType<typeof makeMatch> | null,
  players = [makePlayer(), makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', team: 1 })],
  rounds: ReturnType<typeof makeRound>[] = [],
) {
  mFetch.mockResolvedValue({ match, players, rounds });
}

function stubClipboard() {
  const writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  return writeText;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem('language', 'en');
  auth = makeAuth();
  h.auth = auth;
  fake = makeFakeSupabase();
  h.supabase = fake.client;
  mEnqueue.mockReset().mockResolvedValue(null);
  mFetch.mockReset().mockResolvedValue({ match: null, players: [], rounds: [] });
  mLeave.mockReset().mockResolvedValue(undefined);
  mLeaveRoom.mockReset().mockResolvedValue(undefined);
  mReady.mockReset().mockResolvedValue(undefined);
  mPick.mockReset().mockReturnValue(makeSource({ id: 'winner', name: 'Winner' }));
  mSeed.mockReset().mockResolvedValue(undefined);
  mVote.mockReset().mockResolvedValue(undefined);
  mUpdate.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('OnlineLobby - busca na fila regional', () => {
  const queueProps = (o: Partial<Props> = {}) =>
    makeProps({ mode: 'queue', initialMatchId: null, queuePlaylist: 'duel_1v1', ...o });

  it('exibe o radar de busca, marca presenca "queue" e consulta o matchmaking com os dados do jogador', async () => {
    renderLobby(queueProps());
    await flush();

    expect(screen.getByText('Searching for Opponents...')).toBeInTheDocument();
    expect(screen.getByText('1v1 Solo Duel')).toBeInTheDocument();
    expect(screen.getByText('0s · Classic')).toBeInTheDocument();
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('queue');
    expect(mEnqueue).toHaveBeenCalledTimes(1);
    expect(mEnqueue).toHaveBeenCalledWith({
      actorKey: 'u:me',
      displayName: 'Eu',
      avatarUrl: '🎧',
      titleId: 'rookie_listener',
      playlist: 'duel_1v1',
      mode: 'classic',
      regions: REGIONS,
      tasteCandidates: TASTE,
    });
  });

  it('expande a janela de MMR com o tempo e reconsulta a fila a cada 2,5s', async () => {
    renderLobby(queueProps());
    await flush();

    await advance(4000);
    expect(screen.getByText('4s · Classic')).toBeInTheDocument();
    expect(mEnqueue).toHaveBeenCalledTimes(2);

    await advance(1000);
    expect(mEnqueue).toHaveBeenCalledTimes(3);
  });

  it('limita a janela de MMR em ±600', async () => {
    renderLobby(queueProps());
    await flush();
    await advance(40000);
    expect(screen.getByText('40s · Classic')).toBeInTheDocument();
  });

  it('na fila casual mostra a descricao casual em vez do MMR', async () => {
    renderLobby(queueProps({ queuePlaylist: 'casual' }));
    await flush();
    expect(screen.getByText('0s · Unranked matches, open to everyone.')).toBeInTheDocument();
    expect(screen.queryByText(/MMR/)).not.toBeInTheDocument();
  });

  it('em modo sala sem partida nao entra na fila e mostra a busca', async () => {
    renderLobby(makeProps({ mode: 'room', initialMatchId: null }));
    await flush();
    expect(mEnqueue).not.toHaveBeenCalled();
    expect(auth.setPresenceActivity).not.toHaveBeenCalled();
    expect(screen.getByText('Searching for Opponents...')).toBeInTheDocument();
  });

  it('ao encontrar partida troca para a sala e carrega o bundle', async () => {
    mEnqueue.mockResolvedValueOnce('m1');
    setBundle(makeMatch());
    renderLobby(queueProps());
    await flush();

    expect(mFetch).toHaveBeenCalledWith('m1');
    expect(fake.client.channel).toHaveBeenCalledWith('match-lobby:m1');
    expect(screen.getByText('Players in Lobby (2/6)')).toBeInTheDocument();
    expect(screen.queryByText('Searching for Opponents...')).not.toBeInTheDocument();
    // parou de consultar a fila
    await advance(10000);
    expect(mEnqueue).toHaveBeenCalledTimes(1);
  });

  it('exibe a mensagem de erro de uma Error lancada pela fila', async () => {
    mEnqueue.mockRejectedValue(new Error('fila indisponivel'));
    renderLobby(queueProps());
    await flush();
    expect(screen.getByText('fila indisponivel')).toBeInTheDocument();
  });

  it('usa a mensagem padrao quando o erro nao e uma Error', async () => {
    mEnqueue.mockRejectedValue('quebrou');
    renderLobby(queueProps());
    await flush();
    expect(
      screen.getByText('Could not load songs for this selection. Please try again.'),
    ).toBeInTheDocument();
  });

  it('ignora resultado ou erro que chegam depois do desmonte', async () => {
    let resolve!: (v: string | null) => void;
    mEnqueue.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const first = renderLobby(queueProps());
    await flush();
    first.unmount();
    await act(async () => resolve('m9'));
    expect(mFetch).not.toHaveBeenCalled();

    let reject!: (e: unknown) => void;
    mEnqueue.mockImplementationOnce(() => new Promise((_, r) => (reject = r)));
    const second = renderLobby(queueProps());
    await flush();
    second.unmount();
    await act(async () => reject(new Error('tarde demais')));
    expect(screen.queryByText('tarde demais')).not.toBeInTheDocument();
  });

  it('cancelar a busca sai da fila, volta a presenca "online" e chama onCancel', async () => {
    const { props } = renderLobby(queueProps());
    await flush();
    fireEvent.click(screen.getByText('Cancel Search'));
    await flush();

    expect(mLeave).toHaveBeenCalledWith('u:me');
    expect(auth.setPresenceActivity).toHaveBeenLastCalledWith('online');
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('OnlineLobby - sala (bundle, realtime e sincronia)', () => {
  it('sem Supabase configurado permanece na tela de busca sem abrir canal', async () => {
    h.supabase = null;
    renderLobby();
    await flush();
    expect(mFetch).not.toHaveBeenCalled();
    expect(screen.getByText('Searching for Opponents...')).toBeInTheDocument();
  });

  it('mantem a tela de busca enquanto o bundle nao traz a partida', async () => {
    renderLobby();
    await flush();
    expect(mFetch).toHaveBeenCalledWith('m1');
    expect(screen.getByText('Searching for Opponents...')).toBeInTheDocument();
    expect(auth.setPresenceActivity).not.toHaveBeenCalled();
  });

  it('assina o canal, recarrega o bundle em "refresh" e a cada 2s, e remove o canal ao desmontar', async () => {
    setBundle(makeMatch());
    const { unmount } = renderLobby();
    await flush();
    expect(fake.channel.subscribe).toHaveBeenCalledTimes(1);
    expect(mFetch).toHaveBeenCalledTimes(1);

    await act(async () => fake.handlers.refresh({ payload: {} }));
    expect(mFetch).toHaveBeenCalledTimes(2);

    await advance(2000);
    expect(mFetch).toHaveBeenCalledTimes(3);

    unmount();
    expect(fake.client.removeChannel).toHaveBeenCalledWith(fake.channel);
    await advance(6000);
    expect(mFetch).toHaveBeenCalledTimes(3);
  });

  it('nao tenta remover o canal se o Supabase sumiu antes do desmonte', async () => {
    setBundle(makeMatch());
    const { unmount } = renderLobby();
    await flush();
    h.supabase = null;
    unmount();
    expect(fake.client.removeChannel).not.toHaveBeenCalled();
  });

  it('inicia a partida quando o bundle esta "playing" e ha rodadas', async () => {
    setBundle(makeMatch({ status: 'playing' }), undefined, [makeRound()]);
    const { props } = renderLobby();
    await flush();
    expect(props.onMatchPlaying).toHaveBeenCalledWith('m1');
  });

  it('nao inicia se "playing" ainda nao tem rodadas semeadas', async () => {
    setBundle(makeMatch({ status: 'playing' }), undefined, []);
    const { props } = renderLobby();
    await flush();
    expect(props.onMatchPlaying).not.toHaveBeenCalled();
    expect(screen.getByText('Players in Lobby (2/6)')).toBeInTheDocument();
  });

  it('marca a presenca "playing" sem codigo em salas publicas e com codigo em salas privadas', async () => {
    setBundle(makeMatch({ playlist: 'casual' }));
    const pub = renderLobby();
    await flush();
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('playing', undefined);
    pub.unmount();

    (auth.setPresenceActivity as ReturnType<typeof vi.fn>).mockClear();
    setBundle(makeMatch({ playlist: 'private' }));
    renderLobby();
    await flush();
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('playing', 'ABC123');
  });

  it('cabecalho mostra playlist, regiao e o botao Sair chama onCancel sem sair da fila', async () => {
    setBundle(makeMatch({ playlist: 'duel_1v1', region: 'EU' }));
    const { props } = renderLobby();
    await flush();
    expect(screen.getByText('1v1 Solo Duel')).toBeInTheDocument();

    fireEvent.click(screen.getByText('← Leave'));
    await flush();
    expect(mLeave).not.toHaveBeenCalled();
    expect(mLeaveRoom).toHaveBeenCalledWith('m1', 'u:me');
    expect(auth.setPresenceActivity).toHaveBeenLastCalledWith('online');
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('OnlineLobby - codigo da sala, link e convite', () => {
  it('mostra o codigo da sala em destaque, acessivel pelo rotulo', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    expect(screen.getByText('CODE')).toBeInTheDocument();
    const code = screen.getByText('ABC123');
    expect(code).toHaveAttribute('aria-label', 'CODE: ABC123');
    expect(code.className).toContain('text-3xl');
  });

  it('copia o codigo, mostra feedback e volta ao normal apos 1,5s', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    const writeText = stubClipboard();

    fireEvent.click(screen.getByText('Copy code'));
    expect(writeText).toHaveBeenCalledWith('ABC123');
    expect(screen.getByText('✓ Copied!')).toBeInTheDocument();

    await advance(1500);
    expect(screen.queryByText('✓ Copied!')).not.toBeInTheDocument();
    expect(screen.getByText('Copy code')).toBeInTheDocument();
  });

  it('copia o link ?room= e mostra o feedback so no botao do link', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    const writeText = stubClipboard();

    fireEvent.click(screen.getByText('🔗 Share'));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}?room=ABC123`);
    expect(screen.getByText('✓ Copied!')).toBeInTheDocument();
    expect(screen.getByText('Copy code')).toBeInTheDocument();

    await advance(1500);
    expect(screen.getByText('🔗 Share')).toBeInTheDocument();
  });

  it('nao quebra quando a Clipboard API nao existe', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    expect(navigator.clipboard).toBeUndefined();

    fireEvent.click(screen.getByText('Copy code'));
    expect(screen.getByText('✓ Copied!')).toBeInTheDocument();
    fireEvent.click(screen.getByText('🔗 Share'));
    expect(screen.getByText('✓ Copied!')).toBeInTheDocument();
  });

  it('usuario autenticado ve o botao Convidar e ele envia o codigo da sala', async () => {
    setBundle(makeMatch());
    const { props } = renderLobby();
    await flush();
    fireEvent.click(screen.getByText('+ Invite'));
    expect(props.onOpenFriendsInvite).toHaveBeenCalledWith('ABC123');
  });

  it('convidado (nao autenticado) nao ve o botao Convidar', async () => {
    auth = makeAuth({ isAuthenticated: false, isGuest: true });
    h.auth = auth;
    setBundle(makeMatch());
    renderLobby();
    await flush();
    expect(screen.queryByText('+ Invite')).not.toBeInTheDocument();
  });
});

describe('OnlineLobby - lista de jogadores', () => {
  it('partida casual: mostra avatar emoji, imagem para avatar http e nome sem MMR', async () => {
    setBundle(makeMatch({ playlist: 'casual', isRanked: false }), [
      makePlayer({ avatarUrl: '🦊' }),
      makePlayer({ actorKey: 'u:b', userId: null, displayName: 'Visitante', avatarUrl: 'http://x/y.png' }),
    ]);
    const { container } = renderLobby();
    await flush();

    expect(screen.getByText('🦊')).toBeInTheDocument();
    expect(container.querySelector('img[src="http://x/y.png"]')).not.toBeNull();
    expect(screen.getAllByTestId('rank-emblem')).toHaveLength(2);
    expect(screen.getAllByText('Lv. 1')).toHaveLength(2);
    expect(screen.getAllByText('0 XP')).toHaveLength(2);
    expect(screen.queryByText(/MMR/)).not.toBeInTheDocument();
    expect(screen.queryByText('Blue vs Orange')).not.toBeInTheDocument();
  });

  it('jogador com conta e clicavel (inspeciona perfil) e anonimo e texto simples', async () => {
    setBundle(makeMatch(), [
      makePlayer({ userId: 'user-42', displayName: 'Logado' }),
      makePlayer({ actorKey: 'u:b', userId: null, displayName: 'Anonimo' }),
    ]);
    const { props } = renderLobby();
    await flush();

    fireEvent.click(screen.getByRole('button', { name: 'Logado' }));
    expect(props.onInspectProfile).toHaveBeenCalledWith('user-42');
    expect(screen.queryByRole('button', { name: 'Anonimo' })).not.toBeInTheDocument();
    expect(screen.getByText('Anonimo')).toBeInTheDocument();
  });

  it('partida ranqueada: mostra o emblema do tier, o titulo e o MMR', async () => {
    setBundle(makeMatch({ playlist: 'duel_1v1', isRanked: true }), [
      makePlayer({ tierBefore: 7, mmrBefore: 1234, titleId: 'speed_demon' }),
    ]);
    renderLobby();
    await flush();

    expect(screen.getByTestId('rank-emblem')).toHaveTextContent('tier:7');
    expect(screen.getByText('Speed Demon · 1234 MMR')).toBeInTheDocument();
  });

  it('2v2 agrupa os jogadores em Time Azul e Time Laranja e colore cada linha', async () => {
    setBundle(makeMatch({ playlist: 'doubles_2v2', isRanked: true }), [
      makePlayer({ displayName: 'Azul', team: 0 }),
      makePlayer({ actorKey: 'u:b', userId: 'b', displayName: 'Laranja', team: 1 }),
    ]);
    renderLobby();
    await flush();

    expect(screen.getByText('Blue vs Orange')).toBeInTheDocument();
    expect(screen.getByText('Blue Team')).toBeInTheDocument();
    expect(screen.getByText('Orange Team')).toBeInTheDocument();
    const blueRow = screen.getByText('Azul').closest('li') as HTMLElement;
    const orangeRow = screen.getByText('Laranja').closest('li') as HTMLElement;
    expect(blueRow).toHaveClass('bg-candy-blue/25');
    expect(orangeRow).toHaveClass('bg-candy-orange/25');
    // Cada equipe fica na sua propria lista.
    expect(blueRow.parentElement).not.toBe(orangeRow.parentElement);
  });

  it('fora do 2v2 nao ha equipes e todos usam o cartao neutro', async () => {
    setBundle(makeMatch({ playlist: 'arena_ffa', isRanked: true }), [makePlayer({ displayName: 'Solo' })]);
    renderLobby();
    await flush();
    expect(screen.getByText('Solo').closest('li')).toHaveClass('bg-white');
    expect(screen.queryByText('Blue Team')).not.toBeInTheDocument();
  });

  it('marca o anfitriao, o proprio jogador e quem esta pronto ou aguardando', async () => {
    setBundle(makeMatch({ hostActorKey: 'u:other' }), [
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', ready: true }),
      makePlayer({ displayName: 'Eu', ready: false }),
    ]);
    renderLobby();
    await flush();

    const ana = screen.getByText('Ana').closest('li') as HTMLElement;
    const me = screen.getByText('Eu', { selector: 'button' }).closest('li') as HTMLElement;
    expect(within(ana).getByRole('img', { name: 'Host' })).toBeInTheDocument();
    expect(ana).not.toHaveTextContent('You');
    expect(ana).toHaveTextContent('✓ Ready');
    expect(within(me).queryByRole('img', { name: 'Host' })).not.toBeInTheDocument();
    expect(me).toHaveTextContent('You');
    expect(me).toHaveTextContent('Waiting');
  });
});

describe('OnlineLobby - chat de texto', () => {
  it('envia a mensagem pelo canal e a exibe localmente', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    fireEvent.change(screen.getByLabelText(/message/i), { target: { value: 'oi pessoal' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
    await flush();

    expect(fake.channel.send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'chat',
      payload: { id: expect.any(String), sender: 'Eu', text: 'oi pessoal' },
    });
    expect(screen.getByText('Eu:')).toBeInTheDocument();
    expect(screen.getByText('oi pessoal')).toBeInTheDocument();
  });

  it('nao tem frases prontas nem escuta o canal quick_chat', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    expect(screen.queryByRole('group', { name: /quick chat/i })).not.toBeInTheDocument();
    for (const label of ['Good luck!', 'Great music taste!', 'Ready!', 'Here we go!']) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
    expect(fake.handlers.quick_chat).toBeUndefined();
  });

  it('o chat fica no fluxo da coluna e nao flutua por cima dos botoes', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    const chat = screen.getByTestId('match-chat');
    expect(chat.className).not.toMatch(/fixed|absolute/);
    expect(chat.parentElement?.contains(screen.getByText('Start Match Now'))).toBe(true);
  });

  it('recebe mensagens de outros jogadores', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    await act(async () => fake.handlers.chat({ payload: { id: 'c1', sender: 'Ana', text: 'bora' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    expect(screen.getByText('Ana:')).toBeInTheDocument();
    expect(screen.getByText('bora')).toBeInTheDocument();
  });
});

describe('OnlineLobby - votacao de tema', () => {
  it('lista os candidatos com emoji, imagem, emoji padrao e contagem de votos', async () => {
    setBundle(makeMatch({ status: 'voting', themeVotes: { a: 0, b: 0, c: 1 } }));
    const { container } = renderLobby();
    await flush();

    expect(screen.getByText('Queen')).toBeInTheDocument();
    expect(screen.getAllByText('👑')).toHaveLength(2); // candidato + coroa do anfitriao
    expect(screen.getByText('ABBA')).toBeInTheDocument();
    expect(container.querySelector('img[src="http://img/abba.png"]')).not.toBeNull();
    expect(screen.getByText('Rock')).toBeInTheDocument();
    expect(screen.getByText('🎵')).toBeInTheDocument();
    expect(screen.getByText('2 votes')).toBeInTheDocument();
    expect(screen.getByText('1 votes')).toBeInTheDocument();
    expect(screen.getByText('0 votes')).toBeInTheDocument();
  });

  it('sem candidatos usa o tema padrao Top Hits', async () => {
    setBundle(makeMatch({ status: 'voting', themeCandidates: [] }));
    renderLobby();
    await flush();
    expect(screen.getByText('Top Hits')).toBeInTheDocument();
    expect(screen.getByText('🔝')).toBeInTheDocument();
  });

  it('votar registra o voto, avisa o canal, recarrega o bundle e destaca a escolha', async () => {
    setBundle(makeMatch({ status: 'voting' }));
    renderLobby();
    await flush();
    mFetch.mockClear();

    const btn = screen.getByText('ABBA').closest('button')!;
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(btn.className).not.toContain('bg-candy-yellow');
    fireEvent.click(btn);
    await flush();

    expect(mVote).toHaveBeenCalledWith('m1', 'u:me', 1);
    expect(fake.channel.send).toHaveBeenCalledWith({ type: 'broadcast', event: 'refresh', payload: {} });
    expect(mFetch).toHaveBeenCalledWith('m1');
    expect(screen.getByText('ABBA').closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('ABBA').closest('button')!.className).toContain('bg-candy-yellow');
    expect(screen.getByText('Queen').closest('button')).toHaveAttribute('aria-pressed', 'false');
  });

  it('votar sem canal ativo ainda registra o voto', async () => {
    setBundle(makeMatch({ status: 'voting' }));
    const { rerenderWith } = renderLobby();
    await flush();
    h.supabase = null;
    rerenderWith({ onMatchPlaying: vi.fn() });
    await flush();
    fake.channel.send.mockClear();

    fireEvent.click(screen.getByText('Queen').closest('button')!);
    await flush();
    expect(mVote).toHaveBeenCalledWith('m1', 'u:me', 0);
    expect(fake.channel.send).not.toHaveBeenCalled();
  });

  it('com tema preferido (imagem) esconde a votacao e exibe a fonte escolhida', async () => {
    setBundle(makeMatch({ status: 'voting' }));
    const { container } = renderLobby({
      preferredSource: makeSource({ name: 'Beatles', image: 'http://img/beatles.png' }),
    });
    await flush();
    expect(screen.getByText('Selected')).toBeInTheDocument();
    expect(screen.getByText('Beatles')).toBeInTheDocument();
    expect(container.querySelector('img[src="http://img/beatles.png"]')).not.toBeNull();
    expect(screen.queryByText('Queen')).not.toBeInTheDocument();
  });

  it('tema preferido sem imagem usa o emoji, ou 🎵 se nao houver emoji', async () => {
    setBundle(makeMatch({ status: 'voting' }));
    const first = renderLobby({ preferredSource: makeSource({ name: 'Rei', emoji: '👑' }) });
    await flush();
    expect(screen.getAllByText('👑')).toHaveLength(2); // fonte + coroa do anfitriao
    first.unmount();

    renderLobby({ preferredSource: makeSource({ name: 'Sem emoji', emoji: undefined }) });
    await flush();
    expect(screen.getByText('🎵')).toBeInTheDocument();
  });
});

describe('OnlineLobby - inicio pelo anfitriao', () => {
  it('com um jogador so, o botao iniciar fica desabilitado e avisa que faltam jogadores', async () => {
    setBundle(makeMatch(), [makePlayer({ ready: true })]);
    renderLobby();
    await flush();
    expect(screen.getByText('Start Match Now')).toBeDisabled();
    expect(screen.getByText('Wait for at least 2 players to start.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(mSeed).not.toHaveBeenCalled();
  });

  it('com 2 jogadores prontos o botao iniciar fica habilitado', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    expect(screen.getByText('Start Match Now')).not.toBeDisabled();
    expect(screen.queryByText('Wait for at least 2 players to start.')).not.toBeInTheDocument();
  });

  it('anfitriao ve o botao iniciar; os demais veem a espera', async () => {
    setBundle(makeMatch());
    const host = renderLobby();
    await flush();
    expect(screen.getByText('Start Match Now')).toBeInTheDocument();
    expect(screen.queryByText('Waiting for the room host to start...')).not.toBeInTheDocument();
    host.unmount();

    setBundle(makeMatch({ hostActorKey: 'u:other' }));
    renderLobby();
    await flush();
    expect(screen.queryByText('Start Match Now')).not.toBeInTheDocument();
    expect(screen.getByText('Waiting for the room host to start...')).toBeInTheDocument();
  });

  it('iniciar semeia as rodadas com o tema vencedor, avisa o canal e abre a partida', async () => {
    const match = makeMatch();
    setBundle(match);
    const { props } = renderLobby();
    await flush();

    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();

    expect(mPick).toHaveBeenCalledWith(match);
    expect(mSeed).toHaveBeenCalledWith(match, expect.objectContaining({ id: 'winner' }), undefined, {
      actorKey: 'u:me',
    });
    expect(fake.channel.send).toHaveBeenCalledWith({ type: 'broadcast', event: 'refresh', payload: {} });
    expect(props.onMatchPlaying).toHaveBeenCalledWith('m1');
  });

  it('prefere o tema escolhido (preferredSource) ao resultado da votacao', async () => {
    const match = makeMatch();
    setBundle(match);
    const preferred = makeSource({ id: 'pref', name: 'Pref' });
    renderLobby({ preferredSource: preferred });
    await flush();

    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(mPick).not.toHaveBeenCalled();
    expect(mSeed).toHaveBeenCalledWith(match, preferred, undefined, { actorKey: 'u:me' });
  });

  it('desabilita o botao enquanto semeia', async () => {
    setBundle(makeMatch());
    mSeed.mockImplementation(() => new Promise(() => undefined));
    renderLobby();
    await flush();

    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    const btn = screen.getByText('...');
    expect(btn).toBeDisabled();
  });

  it('mostra o erro e permite tentar novamente quando a semeadura falha', async () => {
    setBundle(makeMatch());
    mSeed.mockRejectedValueOnce(new Error('sem musicas'));
    const { props } = renderLobby();
    await flush();

    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(screen.getByText('sem musicas')).toBeInTheDocument();
    expect(screen.getByText('Start Match Now')).not.toBeDisabled();
    expect(props.onMatchPlaying).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(mSeed).toHaveBeenCalledTimes(2);
    expect(props.onMatchPlaying).toHaveBeenCalledWith('m1');
  });

  it('erro que nao e Error usa a mensagem padrao', async () => {
    setBundle(makeMatch());
    mSeed.mockRejectedValueOnce('falha');
    renderLobby();
    await flush();
    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(
      screen.getByText('Could not load songs for this selection. Please try again.'),
    ).toBeInTheDocument();
  });
});

describe('OnlineLobby - alterar a partida com a sala aberta', () => {
  const privateMatch = (o: Parameters<typeof makeMatch>[0] = {}) => makeMatch({ playlist: 'private', ...o });

  it('so o anfitriao ve o botao de alterar a partida', async () => {
    setBundle(privateMatch());
    const host = renderLobby();
    await flush();
    expect(screen.getByRole('button', { name: 'Change the match' })).toBeInTheDocument();
    host.unmount();

    setBundle(privateMatch({ hostActorKey: 'u:other' }));
    renderLobby();
    await flush();
    expect(screen.queryByRole('button', { name: 'Change the match' })).not.toBeInTheDocument();
  });

  it('aplica modo, dificuldade, questoes e tipo de musica sem sair da sala e pede nova confirmacao', async () => {
    setBundle(privateMatch());
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));

    expect(screen.getByTestId('wizard')).toHaveAttribute('data-room', 'true');
    expect(screen.getByTestId('wizard')).toHaveAttribute('data-lobby-edit', 'true');
    fireEvent.click(screen.getByText('set-artist-mode'));
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await flush();

    expect(mUpdate).toHaveBeenCalledWith({
      matchId: 'm1',
      actorKey: 'u:me',
      mode: 'artist',
      difficulty: 'medium',
      questionsCount: 5,
      source: expect.objectContaining({ id: 'edit-src' }),
      settings: {},
    });
    const events = (fake.channel.send.mock.calls as unknown as [{ event: string }][]).map(([msg]) => msg.event);
    expect(events).toEqual(expect.arrayContaining(['lobby_reset', 'source_picked', 'refresh']));
    // Volta ao lobby: o codigo da sala continua na tela.
    expect(screen.getByLabelText('CODE: ABC123')).toBeInTheDocument();
  });

  it('o assistente da edicao abre o perfil de quem tem conta', async () => {
    auth = makeAuth({ user: { id: 'me' } });
    h.auth = auth;
    setBundle(privateMatch());
    const { props } = renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    fireEvent.click(screen.getByText('open-profile'));
    expect(props.onInspectProfile).toHaveBeenCalledWith('me');
  });

  it('sem usuario o atalho de perfil da edicao nao inspeciona ninguem', async () => {
    setBundle(privateMatch());
    const { props } = renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    fireEvent.click(screen.getByText('open-profile'));
    expect(props.onInspectProfile).not.toHaveBeenCalled();
  });

  it('aviso source_picked atualiza a fonte escolhida', async () => {
    setBundle(privateMatch());
    renderLobby();
    await flush();
    await act(async () => fake.handlers.source_picked({ payload: makeSource({ id: 'picked', name: 'Fonte Nova' }) }));
    expect(screen.getByText('Fonte Nova')).toBeInTheDocument();
  });

  it('quem estava pronto confirma de novo quando o anfitriao muda a partida', async () => {
    setBundle(privateMatch({ hostActorKey: 'u:other' }), [
      makePlayer({ ready: true }),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', ready: true }),
    ]);
    renderLobby();
    await flush();
    expect(screen.getByRole('switch', { name: /ready/i, checked: true })).toBeInTheDocument();

    setBundle(privateMatch({ hostActorKey: 'u:other', mode: 'artist' }), [
      makePlayer({ ready: false }),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', ready: false }),
    ]);
    await act(async () => fake.handlers.lobby_reset({ payload: {} }));
    await act(async () => fake.handlers.refresh({ payload: {} }));
    await flush();
    expect(screen.getByRole('switch', { name: /ready/i, checked: false })).toBeInTheDocument();
  });

  it('o servidor recusar (nao e anfitriao) mostra o erro e continua na edicao', async () => {
    setBundle(privateMatch());
    mUpdate.mockRejectedValueOnce(new Error('NOT_HOST'));
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('NOT_HOST');
    expect(screen.getByTestId('wizard')).toBeInTheDocument();
  });

  it('os ajustes escolhidos na edicao (alternativas) vao para a sala', async () => {
    setBundle(privateMatch());
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    fireEvent.click(screen.getByText('set-five'));
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await flush();

    expect(mUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ settings: { choices: 5 } }),
    );
  });

  it('as alternativas gravadas na sala seguem para a semeadura online', async () => {
    const match = privateMatch({ settings: { choices: 5 } });
    setBundle(match);
    renderLobby();
    await flush();

    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(mSeed).toHaveBeenCalledWith(match, expect.objectContaining({ id: 'winner' }), undefined, {
      actorKey: 'u:me',
      choices: 5,
    });
  });
});

describe('OnlineLobby - contagem regressiva da votacao (matchmaking)', () => {
  const votingMatch = (o: Parameters<typeof makeMatch>[0] = {}) => makeMatch({ status: 'voting', ...o });

  it('inicia em 7s, decrementa a cada segundo e nao exibe botoes de inicio', async () => {
    setBundle(votingMatch({ hostActorKey: 'u:other' }));
    renderLobby();
    await flush();
    expect(screen.getByText('Match starts in 7s')).toBeInTheDocument();
    expect(screen.queryByText('Start Match Now')).not.toBeInTheDocument();
    expect(screen.queryByText('Waiting for the room host to start...')).not.toBeInTheDocument();

    await advance(1000);
    expect(screen.getByText('Match starts in 6s')).toBeInTheDocument();
    await advance(3000);
    expect(screen.getByText('Match starts in 3s')).toBeInTheDocument();
  });

  it('ao zerar, o anfitriao semeia a partida com o tema vencedor', async () => {
    const match = votingMatch();
    setBundle(match);
    const { props } = renderLobby();
    await flush();
    expect(mSeed).not.toHaveBeenCalled();

    await advance(7000);
    expect(screen.getByText('Match starts in 0s')).toBeInTheDocument();
    expect(mPick).toHaveBeenCalledWith(match);
    expect(mSeed).toHaveBeenCalledTimes(1);
    expect(props.onMatchPlaying).toHaveBeenCalledWith('m1');
  });

  it('ao zerar, quem nao e anfitriao nao semeia', async () => {
    setBundle(votingMatch({ hostActorKey: 'u:other' }));
    const { props } = renderLobby();
    await flush();
    await advance(9000);
    expect(screen.getByText('Match starts in 0s')).toBeInTheDocument();
    expect(mSeed).not.toHaveBeenCalled();
    expect(props.onMatchPlaying).not.toHaveBeenCalled();
  });

  it('nao semeia duas vezes quando um novo bundle chega depois de semeado', async () => {
    const match = votingMatch();
    mFetch.mockImplementation(async () => ({
      match: { ...match },
      players: [makePlayer()],
      rounds: [],
    }));
    renderLobby();
    await flush();
    await advance(7000);
    expect(mSeed).toHaveBeenCalledTimes(1);

    await advance(4000); // novos bundles (objetos novos) reavaliam o efeito
    expect(mSeed).toHaveBeenCalledTimes(1);
  });

  it('fora da votacao nao ha contagem', async () => {
    setBundle(makeMatch({ status: 'lobby' }));
    renderLobby();
    await flush();
    await advance(10000);
    expect(screen.queryByText(/Match starts in/)).not.toBeInTheDocument();
    expect(mSeed).not.toHaveBeenCalled();
  });
});

describe('OnlineLobby - pronto, ranqueada, aviso de saida e compartilhar', () => {
  it('o pronto vem ligado e o jogador alterna no proprio cartao (sem botao grande embaixo)', async () => {
    setBundle(makeMatch(), [makePlayer(), makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana' })]);
    renderLobby();
    await flush();

    expect(screen.queryByRole('button', { name: /^I'm ready/i })).not.toBeInTheDocument();
    const toggle = screen.getByRole('switch', { name: /ready/i });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    // O cartao do outro jogador mostra so a etiqueta.
    expect(screen.getAllByRole('switch')).toHaveLength(1);

    fireEvent.click(toggle);
    await flush();
    expect(mReady).toHaveBeenCalledWith('m1', 'u:me', false);
    expect(fake.channel.send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'player_ready',
      payload: { actorKey: 'u:me', ready: false },
    });
    expect(screen.getByRole('switch', { name: /ready/i })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Start Match Now')).toBeDisabled();

    fireEvent.click(screen.getByRole('switch', { name: /ready/i }));
    await flush();
    expect(mReady).toHaveBeenLastCalledWith('m1', 'u:me', true);
  });

  it('o pronto de outro jogador chega pelo canal', async () => {
    setBundle(makeMatch(), [makePlayer(), makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana' })]);
    renderLobby();
    await flush();
    await act(async () => fake.handlers.player_ready({ payload: { actorKey: 'u:other', ready: false } }));
    expect(screen.getByText('Ana').closest('li')).toHaveTextContent('Waiting');
    await act(async () => fake.handlers.player_ready({ payload: {} }));
    expect(screen.getByText('Ana').closest('li')).toHaveTextContent('Waiting');
  });

  it('compartilhar usa a folha nativa quando existe e cancelar nao copia', async () => {
    setBundle(makeMatch());
    renderLobby();
    await flush();
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    const writeText = stubClipboard();

    fireEvent.click(screen.getByText('🔗 Share'));
    await flush();
    expect(share).toHaveBeenCalledWith({ title: expect.any(String), url: `${window.location.origin}?room=ABC123` });
    expect(writeText).not.toHaveBeenCalled();

    share.mockRejectedValueOnce(new DOMException('cancel', 'AbortError'));
    fireEvent.click(screen.getByText('🔗 Share'));
    await flush();
    expect(writeText).not.toHaveBeenCalled();

    share.mockRejectedValueOnce(new Error('falhou'));
    fireEvent.click(screen.getByText('🔗 Share'));
    await flush();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}?room=ABC123`);
    Reflect.deleteProperty(navigator, 'share');
  });

  it('sala ranqueada avisa a disparidade de MMR a partir de 180 de diferenca', async () => {
    setBundle(makeMatch({ playlist: 'duel_1v1', isRanked: true }), [
      makePlayer({ mmrBefore: 1500 }),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', mmrBefore: 700 }),
    ]);
    renderLobby();
    await flush();
    expect(screen.getByTestId('rank-gap-banner')).toHaveTextContent('1500 MMR vs 700 MMR (800 apart)');
  });

  it('sem disparidade (ou fora da ranqueada) nao ha aviso', async () => {
    setBundle(makeMatch({ playlist: 'duel_1v1', isRanked: true }), [
      makePlayer({ mmrBefore: 1000 }),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', mmrBefore: 1179 }),
    ]);
    const first = renderLobby();
    await flush();
    expect(screen.queryByTestId('rank-gap-banner')).not.toBeInTheDocument();
    first.unmount();

    setBundle(makeMatch({ playlist: 'casual', isRanked: false }), [
      makePlayer({ mmrBefore: 100 }),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana', mmrBefore: 2000 }),
    ]);
    renderLobby();
    await flush();
    expect(screen.queryByTestId('rank-gap-banner')).not.toBeInTheDocument();
  });

  it('sala ranqueada usa Top Hits, nao deixa editar e exige o tamanho certo (duelo = 2)', async () => {
    setBundle(makeMatch({ playlist: 'duel_1v1', isRanked: true }), [
      makePlayer(),
      makePlayer({ actorKey: 'u:b', userId: 'b', displayName: 'Bia' }),
      makePlayer({ actorKey: 'u:c', userId: 'c', displayName: 'Caio' }),
    ]);
    renderLobby();
    await flush();
    expect(screen.getByText('Top Hits')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change the match' })).not.toBeInTheDocument();
    expect(screen.getByText('Start Match Now')).toBeDisabled();
    expect(screen.getByText('Wait for at least 2 players to start.')).toBeInTheDocument();
  });

  it('semeia a ranqueada com Top Hits e a chave do anfitriao', async () => {
    const match = makeMatch({ playlist: 'duel_1v1', isRanked: true });
    setBundle(match);
    renderLobby();
    await flush();
    fireEvent.click(screen.getByText('Start Match Now'));
    await flush();
    expect(mSeed).toHaveBeenCalledWith(match, expect.objectContaining({ name: 'Top Hits' }), undefined, {
      actorKey: 'u:me',
    });
  });

  it('avisa quando alguem sai da sala e fecha a tela se a sala foi encerrada', async () => {
    const both = [makePlayer(), makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana' })];
    setBundle(makeMatch(), both);
    const { props } = renderLobby();
    await flush();
    expect(screen.queryByText('Ana left the room')).not.toBeInTheDocument();

    setBundle(makeMatch(), [makePlayer()]);
    await act(async () => fake.handlers.refresh({ payload: {} }));
    expect(screen.getByText('Ana left the room')).toBeInTheDocument();
    await advance(4500);
    expect(screen.queryByText('Ana left the room')).not.toBeInTheDocument();

    setBundle(null);
    await act(async () => fake.handlers.refresh({ payload: {} }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it('desmontar com aviso na tela cancela o timer', async () => {
    const both = [makePlayer(), makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana' })];
    setBundle(makeMatch(), both);
    const view = renderLobby();
    await flush();
    setBundle(makeMatch(), [makePlayer()]);
    await act(async () => fake.handlers.refresh({ payload: {} }));
    expect(screen.getByText('Ana left the room')).toBeInTheDocument();
    view.unmount();
  });

  it('editar sala sem regiao, com modo complete e sem teto usa os padroes', async () => {
    setBundle(
      makeMatch({
        playlist: 'private',
        region: null as unknown as 'SA',
        mode: 'complete',
        maxPlayers: undefined as unknown as number,
        settings: { hideCover: true, snippetStart: 'chorus', marathonSeconds: 60, choices: 5 },
      })
    );
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    expect(screen.getByTestId('wizard')).toBeInTheDocument();
    fireEvent.click(screen.getByText('set-complete-mode'));
    fireEvent.click(screen.getByText('set-five'));
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await flush();
    expect(mUpdate).toHaveBeenCalledWith(expect.objectContaining({ mode: 'classic' }));
  });

  it('voltar da edicao ignora patch atrasado e segundo apply enquanto salva', async () => {
    setBundle(makeMatch({ playlist: 'private' }));
    let release!: () => void;
    mUpdate.mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }));
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await flush();
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await act(async () => {
      release();
    });
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    fireEvent.click(screen.getByRole('button', { name: '← Back' }));
    act(() => {
      h.lastOnChange?.({ choices: 3 });
    });
    expect(screen.getByLabelText('CODE: ABC123')).toBeInTheDocument();
  });

  it('fila private consulta como casual, chat vazio nao envia e pronto sem flag assume ligado', async () => {
    mEnqueue.mockResolvedValueOnce(null);
    const queue = renderLobby(makeProps({ mode: 'queue', initialMatchId: null, queuePlaylist: 'private' }));
    await flush();
    expect(mEnqueue).toHaveBeenCalledWith(expect.objectContaining({ playlist: 'casual' }));
    queue.unmount();

    setBundle(makeMatch(), [
      makePlayer({ ready: undefined as unknown as boolean }),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana' }),
    ]);
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    fireEvent.submit(screen.getByLabelText(/message/i).closest('form')!);
    await flush();
    expect(fake.channel.send).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'chat' }));
    fireEvent.click(screen.getByRole('switch', { name: /ready/i }));
    await flush();
    expect(mReady).toHaveBeenCalled();
  });

  it('start com um jogador so nao semeia e um segundo aviso substitui o timer', async () => {
    setBundle(makeMatch(), [makePlayer()]);
    const solo = renderLobby();
    await flush();
    const startBtn = screen.getByRole('button', { name: 'Start Match Now' }) as HTMLButtonElement;
    expect(startBtn.disabled).toBe(true);
    const propsKey = Object.keys(startBtn).find((key) => key.startsWith('__reactProps$'));
    await act(async () => {
      (startBtn as unknown as Record<string, { onClick: () => void }>)[propsKey!].onClick();
    });
    await flush();
    expect(mSeed).not.toHaveBeenCalled();
    solo.unmount();

    const three = [
      makePlayer(),
      makePlayer({ actorKey: 'u:other', userId: 'other', displayName: 'Ana' }),
      makePlayer({ actorKey: 'u:bob', userId: 'bob', displayName: 'Bob' }),
    ];
    setBundle(makeMatch(), three);
    renderLobby();
    await flush();
    setBundle(makeMatch(), [makePlayer(), makePlayer({ actorKey: 'u:bob', userId: 'bob', displayName: 'Bob' })]);
    await act(async () => fake.handlers.refresh({ payload: {} }));
    expect(screen.getByText('Ana left the room')).toBeInTheDocument();
    setBundle(makeMatch(), [makePlayer()]);
    await act(async () => fake.handlers.refresh({ payload: {} }));
    expect(screen.getByText('Bob left the room')).toBeInTheDocument();
  });

  it('falha de edicao que nao e Error usa a mensagem padrao', async () => {
    setBundle(makeMatch({ playlist: 'private' }));
    mUpdate.mockRejectedValueOnce('falha');
    renderLobby();
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change the match' }));
    await act(async () => {
      fireEvent.click(screen.getByText('apply-edit'));
    });
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load songs for this selection. Please try again.');
  });

  it('sair da sala pelo botao avisa o servidor mesmo se a rede falhar', async () => {
    setBundle(makeMatch());
    mLeaveRoom.mockRejectedValueOnce(new Error('offline'));
    const { props } = renderLobby();
    await flush();
    fireEvent.click(screen.getByText('← Leave'));
    await flush();
    expect(mLeaveRoom).toHaveBeenCalledWith('m1', 'u:me');
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});
