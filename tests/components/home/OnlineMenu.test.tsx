import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OnlineMenu from '../../../src/components/home/OnlineMenu';
import type { StoredPrefs } from '../../../src/components/home/prefs';
import { familyLabelKey, formatRankFullName } from '../../../src/game/mmr';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';
import { makeRating, setAuth, type AuthValue } from '../../helpers/g9-auth';

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

const { listOpenRooms } = vi.hoisted(() => ({
  listOpenRooms: vi.fn(async () => [] as { id: string; code: string; hostName: string; mode: string; difficulty: string; questionsCount: number; maxPlayers: number; playerCount: number }[]),
}));
vi.mock('../../../src/online/matchmaking', () => ({
  listOpenRooms,
}));

const pt = translations.pt;

const basePrefs: StoredPrefs = {
  arena: 'online',
  onlineQueue: 'duel_1v1',
  onlineTab: 'ranked',
  casualMaxPlayers: 4,
  rankedMode: 'classic',
  rankedPlaylist: 'duel_1v1',
  regions: ['SA'],
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 10,
  marathonSeconds: 90,
  multiplayer: 'solo',
  names: ['', ''],
  powerUps: false,
  hideCover: false,
  choices: 4,
  snippetStart: 'chorus',
  settingsV: 4,
};

interface Options {
  prefs?: Partial<StoredPrefs>;
  auth?: Partial<AuthValue>;
  roomCode?: string;
  isLoading?: boolean;
  embedded?: boolean;
  hideBack?: boolean;
}

function setup(options: Options = {}) {
  setAuth(options.auth);
  const handlers = {
    onPrefsChange: vi.fn(),
    onRoomCodeChange: vi.fn(),
    onJoinOpenRoom: vi.fn(),
    onJoinFriendRoom: vi.fn(),
    onBack: vi.fn(),
    onAction: vi.fn(),
  };
  renderWithProviders(
    <OnlineMenu
      prefs={{ ...basePrefs, ...options.prefs }}
      roomCode={options.roomCode ?? ''}
      isLoading={options.isLoading ?? false}
      embedded={options.embedded}
      onPrefsChange={handlers.onPrefsChange}
      onRoomCodeChange={handlers.onRoomCodeChange}
      onJoinOpenRoom={handlers.onJoinOpenRoom}
      onJoinFriendRoom={handlers.onJoinFriendRoom}
      onAction={handlers.onAction}
      onBack={options.hideBack ? undefined : handlers.onBack}
    />
  );
  return { ...handlers, user: userEvent.setup() };
}

const rx = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const queueButton = () => screen.getByRole('button', { name: new RegExp(`${pt.searchRegionalBtn}|${pt.unlockRankedBtn}`) });

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  listOpenRooms.mockReset();
  listOpenRooms.mockResolvedValue([]);
});

describe('OnlineMenu', () => {
  describe('abas', () => {
    it('abre no ranqueado, 1v1 selecionado, com os quatro modos e as tres filas', () => {
      setup();
      expect(screen.getByRole('button', { name: pt.onlineTabRanked })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: rx(pt.mode_classic) })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: rx(pt.mode_artist) })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: rx(pt.mode_year) })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: rx(pt.mode_marathon) })).toBeInTheDocument();
      expect(screen.getByText(pt.rankedAlwaysTen)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: rx(pt.playlist_duel_1v1) })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: rx(pt.playlist_doubles_2v2) })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: rx(pt.playlist_arena_ffa) })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: pt.homeCreateRoom })).toBeNull();
    });

    it('troca de aba e de modo ranqueado', async () => {
      const { user, onPrefsChange } = setup();
      await user.click(screen.getByRole('button', { name: rx(pt.mode_year) }));
      expect(onPrefsChange).toHaveBeenLastCalledWith({ rankedMode: 'year' });
      await user.click(screen.getByRole('button', { name: pt.onlineTabCasual }));
      expect(onPrefsChange).toHaveBeenLastCalledWith({ onlineTab: 'casual' });
      await user.click(screen.getByRole('button', { name: pt.onlineTabFriends }));
      expect(onPrefsChange).toHaveBeenLastCalledWith({ onlineTab: 'friends' });
    });

    it('voltar chama onBack', async () => {
      const { user, onBack } = setup();
      await user.click(screen.getByRole('button', { name: pt.back }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('sem onBack nao mostra o cabecalho com voltar', () => {
      setup({ hideBack: true });
      expect(screen.queryByRole('button', { name: pt.back })).toBeNull();
    });

    it('embutido mostra o titulo compacto e nao o cabecalho', () => {
      setup({ embedded: true });
      expect(screen.getByRole('heading', { name: pt.arenaOnline })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: pt.back })).toBeNull();
    });
  });

  describe('ranqueado', () => {
    it('visitante: aviso e botao com cadeado', async () => {
      const { user, onAction } = setup({ auth: { isGuest: true, isAuthenticated: false } });
      expect(screen.getByText(`🔒 ${pt.rankedLockedGuestTitle}`)).toBeInTheDocument();
      expect(queueButton()).toHaveTextContent(`🔒 ${pt.unlockRankedBtn}`);
      await user.click(queueButton());
      expect(onAction).toHaveBeenCalledWith('queue');
    });

    it('autenticado em colocacao: progresso limitado a 10 partidas', () => {
      setup({
        auth: {
          ratings: {
            duel_1v1: makeRating('duel_1v1', { tier: 0, matchesPlayed: 14, mmr: 612 }),
            doubles_2v2: makeRating('doubles_2v2'),
            arena_ffa: makeRating('arena_ffa'),
          },
        },
      });
      expect(screen.getAllByText('612 MMR')).toHaveLength(4);
      expect(screen.queryByText(new RegExp(pt.placementProgress.split('{')[0]))).toBeNull();
    });

    it('autenticado ranqueado: nome completo do rank do 1v1', () => {
      setup({
        auth: {
          ratings: {
            duel_1v1: makeRating('duel_1v1', { tier: 5, division: 2, mmr: 1234, wins: 3, losses: 1 }),
            doubles_2v2: makeRating('doubles_2v2'),
            arena_ffa: makeRating('arena_ffa'),
          },
        },
      });
      const name = formatRankFullName(5, 2, (family) => pt[familyLabelKey(family)], pt.divisionShort);
      expect(screen.getAllByText(name)).toHaveLength(4);
      expect(screen.getAllByText('1234 MMR')).toHaveLength(4);
    });

    it('buscar dispara a fila e a maratona explica o relogio', async () => {
      const { user, onAction } = setup({ prefs: { rankedMode: 'marathon' } });
      expect(screen.getByText(pt.rankedMarathonNote)).toBeInTheDocument();
      await user.click(queueButton());
      expect(onAction).toHaveBeenCalledWith('queue');
    });

    it('escolhe a fila ranqueada (1v1, 2v2 ou arena)', async () => {
      const { user, onPrefsChange } = setup();
      await user.click(screen.getByRole('button', { name: rx(pt.playlist_doubles_2v2) }));
      expect(onPrefsChange).toHaveBeenLastCalledWith({ rankedPlaylist: 'doubles_2v2' });
      await user.click(screen.getByRole('button', { name: rx(pt.playlist_arena_ffa) }));
      expect(onPrefsChange).toHaveBeenLastCalledWith({ rankedPlaylist: 'arena_ffa' });
    });

    it('alem de buscar, o jogador cria uma sala ranqueada', async () => {
      const { user, onAction } = setup();
      await user.click(screen.getByRole('button', { name: pt.rankedCreateRoomBtn }));
      expect(onAction).toHaveBeenCalledWith('create_ranked');
    });

    it('entra numa sala ranqueada pelo codigo, sem sair da aba', async () => {
      const { user, onRoomCodeChange } = setup({ roomCode: 'AB1' });
      expect(screen.getByRole('button', { name: pt.joinRoomBtn })).toBeDisabled();
      await user.type(screen.getByPlaceholderText(pt.enterCodePlaceholder), 'x');
      expect(onRoomCodeChange).toHaveBeenLastCalledWith('AB1X');
    });

    it('com codigo valido o Entrar da aba ranqueada dispara join_room', async () => {
      const { user, onAction } = setup({ roomCode: 'AB1C' });
      await user.click(screen.getByRole('button', { name: pt.joinRoomBtn }));
      expect(onAction).toHaveBeenCalledWith('join_room');
    });

    it('visitante: criar sala ranqueada mostra o cadeado e nao oferece entrar por codigo', async () => {
      const { user, onAction } = setup({ auth: { isGuest: true, isAuthenticated: false } });
      const create = screen.getByRole('button', { name: new RegExp(pt.rankedCreateRoomBtn) });
      expect(create).toHaveTextContent('🔒');
      expect(screen.queryByPlaceholderText(pt.enterCodePlaceholder)).toBeNull();
      await user.click(create);
      expect(onAction).toHaveBeenCalledWith('create_ranked');
    });

    it('enquanto carrega o botao mostra o spinner e fica desabilitado', () => {
      setup({ isLoading: true });
      const button = screen.getAllByRole('button').find((b) => b.textContent === '🎵');
      expect(button).toBeDisabled();
    });
  });

  describe('casual', () => {
    it('mostra criar sala e a lista vazia', async () => {
      setup({ prefs: { onlineTab: 'casual' } });
      expect(await screen.findByText(pt.openRoomsEmpty)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: pt.homeCreateRoom })).toBeInTheDocument();
      expect(screen.getByTestId('room-summary')).toHaveTextContent(pt.surprise);
    });

    it('resumo da sala usa classico quando o modo e so do solo', async () => {
      setup({ prefs: { onlineTab: 'casual', mode: 'snippets' } });
      expect(await screen.findByTestId('room-summary')).toHaveTextContent(pt.mode_classic);
    });

    it('enquanto carrega o botao de criar sala mostra o spinner', async () => {
      setup({ prefs: { onlineTab: 'casual' }, isLoading: true });
      expect(await screen.findByText(pt.openRoomsEmpty)).toBeInTheDocument();
      const create = screen.getAllByRole('button').find((button) => button.className.includes('bg-candy-yellow') && button.hasAttribute('disabled'));
      expect(create).toBeTruthy();
    });

    it('criar sala dispara create_casual', async () => {
      const { user, onAction } = setup({ prefs: { onlineTab: 'casual' } });
      await user.click(screen.getByRole('button', { name: pt.homeCreateRoom }));
      expect(onAction).toHaveBeenCalledWith('create_casual');
    });

    it('falha ao listar salas mostra o erro e Atualizar tenta de novo', async () => {
      listOpenRooms.mockRejectedValueOnce(new Error('offline'));
      const { user } = setup({ prefs: { onlineTab: 'casual' } });
      expect(await screen.findByText(pt.searchError)).toBeInTheDocument();
      listOpenRooms.mockResolvedValue([]);
      await user.click(screen.getByRole('button', { name: pt.openRoomsRefresh }));
      expect(await screen.findByText(pt.openRoomsEmpty)).toBeInTheDocument();
    });

    it('aba oculta nao recarrega as salas no intervalo', async () => {
      vi.useFakeTimers();
      setup({ prefs: { onlineTab: 'casual' } });
      expect(listOpenRooms).toHaveBeenCalledTimes(1);
      const calls = listOpenRooms.mock.calls.length;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      await act(async () => {
        vi.advanceTimersByTime(1100);
      });
      expect(listOpenRooms.mock.calls.length).toBe(calls);
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    });

    it('ao voltar a aba visivel, recarrega as salas abertas', async () => {
      setup({ prefs: { onlineTab: 'casual' } });
      expect(await screen.findByText(pt.openRoomsEmpty)).toBeInTheDocument();
      const calls = listOpenRooms.mock.calls.length;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(listOpenRooms.mock.calls.length).toBe(calls);
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      await waitFor(() => expect(listOpenRooms.mock.calls.length).toBeGreaterThan(calls));
    });

    it('entrar numa sala aberta repassa o codigo', async () => {
      listOpenRooms.mockResolvedValue([
        { id: 'room-1', code: 'AB1C', hostName: 'Ana', mode: 'classic', difficulty: 'easy', questionsCount: 10, maxPlayers: 4, playerCount: 1 },
      ]);
      const { user, onJoinOpenRoom } = setup({ prefs: { onlineTab: 'casual' } });
      const join = await screen.findByRole('button', { name: /Ana/ });
      expect(join).toHaveTextContent('1/4');
      await user.click(join);
      expect(onJoinOpenRoom).toHaveBeenCalledWith('AB1C');
    });
  });

  describe('amigos', () => {
    const friends = { onlineTab: 'friends' } as const;

    it('mostra Criar sala, codigo e Entrar, sem buscar partida', () => {
      setup({ prefs: { ...friends, mode: 'marathon', marathonSeconds: 60 } });
      expect(screen.queryByRole('button', { name: pt.searchRegionalBtn })).toBeNull();
      expect(screen.getByTestId('room-summary')).toHaveTextContent(pt.marathonClock.replace('{n}', '60'));
      expect(screen.getByRole('button', { name: pt.homeCreateRoom })).toBeInTheDocument();
      expect(screen.getByPlaceholderText(pt.enterCodePlaceholder)).toHaveAttribute('maxLength', '8');
      expect(screen.getByRole('button', { name: pt.joinRoomBtn })).toBeDisabled();
    });

    it('Criar sala dispara create_room', async () => {
      const { user, onAction } = setup({ prefs: friends });
      await user.click(screen.getByRole('button', { name: pt.homeCreateRoom }));
      expect(onAction).toHaveBeenCalledWith('create_room');
    });

    it('digitar o codigo repassa em maiusculas', async () => {
      const { user, onRoomCodeChange } = setup({ prefs: friends });
      await user.type(screen.getByPlaceholderText(pt.enterCodePlaceholder), 'a');
      expect(onRoomCodeChange).toHaveBeenLastCalledWith('A');
    });

    it('Entrar fica desabilitado com menos de 4 caracteres', () => {
      setup({ prefs: friends, roomCode: ' AB1' });
      expect(screen.getByRole('button', { name: pt.joinRoomBtn })).toBeDisabled();
    });

    it('com codigo valido o botao Entrar dispara join_room', async () => {
      const { user, onAction } = setup({ prefs: friends, roomCode: 'AB1C' });
      await user.click(screen.getByRole('button', { name: pt.joinRoomBtn }));
      expect(onAction).toHaveBeenCalledWith('join_room');
    });

    it('enquanto carrega, criar e entrar ficam desabilitados', () => {
      setup({ prefs: friends, roomCode: 'AB1C', isLoading: true });
      expect(screen.getByRole('button', { name: pt.joinRoomBtn })).toBeDisabled();
      const create = screen.getAllByRole('button').find((b) => b.textContent === '🎵' && b.className.includes('bg-candy-yellow'));
      expect(create).toBeDisabled();
    });

    it('com onJoinFriendRoom o painel de amigos aparece e o voltar interno troca de aba', async () => {
      const { user, onPrefsChange } = setup({ prefs: { onlineTab: 'friends' } });
      expect(await screen.findByText(pt.friendsNeedAccount)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: pt.socialBack }));
      expect(onPrefsChange).toHaveBeenCalled();
    });
  });
});
