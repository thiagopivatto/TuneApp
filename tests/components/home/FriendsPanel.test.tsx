import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FriendsPanel from '../../../src/components/home/FriendsPanel';
import { translations } from '../../../src/i18n/translations';
import type { FriendEntry } from '../../../src/types/online';
import { renderWithProviders } from '../../helpers/g8-render';
import { authHolder, setAuth } from '../../helpers/g9-auth';

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

const m = vi.hoisted(() => ({
  fetchFriendsList: vi.fn(),
  respondToFriendRequest: vi.fn(),
  searchProfiles: vi.fn(),
  sendFriendRequest: vi.fn(),
  fetchNotices: vi.fn(),
  fetchThread: vi.fn(),
  reactToMessage: vi.fn(),
  respondNotice: vi.fn(),
  sendDirectMessage: vi.fn(),
  history: { entries: [] as unknown[], loading: false, reload: vi.fn() },
}));

vi.mock('../../../src/services/profile', () => ({
  fetchFriendsList: m.fetchFriendsList,
  respondToFriendRequest: m.respondToFriendRequest,
  searchProfiles: m.searchProfiles,
  sendFriendRequest: m.sendFriendRequest,
}));
vi.mock('../../../src/services/social', () => ({
  CHAT_EMOJIS: ['👍', '😂'],
  fetchNotices: m.fetchNotices,
  fetchThread: m.fetchThread,
  reactToMessage: m.reactToMessage,
  respondNotice: m.respondNotice,
  sendDirectMessage: m.sendDirectMessage,
}));
vi.mock('../../../src/hooks/useGameHistory', () => ({ useGameHistory: () => m.history }));

const pt = translations.pt;

function friend(
  id: string,
  name: string,
  status: FriendEntry['status'] = 'accepted',
  mmr?: number
): FriendEntry {
  return {
    friendshipId: `f-${id}`,
    status,
    mmr,
    profile: { id, displayName: name, username: name.toLowerCase() },
  } as unknown as FriendEntry;
}

function setup(options: { guest?: boolean; auth?: Parameters<typeof setAuth>[0] } = {}) {
  setAuth(
    options.guest
      ? { isGuest: true, isAuthenticated: false, user: null }
      : { isGuest: false, isAuthenticated: true, user: { id: 'me' } as never, ...options.auth }
  );
  const onBack = vi.fn();
  const onJoinRoom = vi.fn();
  renderWithProviders(<FriendsPanel onBack={onBack} onJoinRoom={onJoinRoom} />);
  return { onBack, onJoinRoom, user: userEvent.setup() };
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  m.history.entries = [];
  m.fetchFriendsList.mockResolvedValue([]);
  m.fetchNotices.mockResolvedValue([]);
  m.fetchThread.mockResolvedValue([]);
  m.searchProfiles.mockResolvedValue([]);
  m.sendFriendRequest.mockResolvedValue(undefined);
  m.respondToFriendRequest.mockResolvedValue(undefined);
  m.respondNotice.mockResolvedValue(undefined);
  m.sendDirectMessage.mockResolvedValue(undefined);
  m.reactToMessage.mockResolvedValue(undefined);
});

describe('FriendsPanel', () => {
  it('visitante ve o aviso de conta e consegue voltar', async () => {
    const { user, onBack } = setup({ guest: true });
    expect(screen.getByText(pt.friendsNeedAccount)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.socialBack }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(m.fetchFriendsList).not.toHaveBeenCalled();
  });

  it('sem amigos mostra a dica, sem filtro, sem pedidos e sem ranking', async () => {
    setup();
    expect(await screen.findByText(pt.friendsEmpty)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(pt.socialRank)).toBeNull();
    expect(screen.queryByText(pt.socialRequests)).toBeNull();
    expect(screen.getByRole('button', { name: `+ ${pt.addFriendBtn}` })).toBeInTheDocument();
  });

  it('lista amigos com presenca e sala; entrar na sala do amigo chama o callback', async () => {
    m.fetchFriendsList.mockResolvedValue([friend('a', 'Ana'), friend('b', 'Bia'), friend('c', 'Caio')]);
    const { user, onJoinRoom } = setup({
      auth: {
        onlinePresence: {
          a: { status: 'online', roomCode: 'ROOM1' },
          b: { status: 'playing' },
        } as never,
      },
    });
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByText(`${pt.socialOnline} · ROOM1`)).toBeInTheDocument();
    expect(screen.getByText(pt.socialPlaying)).toBeInTheDocument();
    expect(screen.getByText(pt.socialOffline)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.joinRoomBtn }));
    expect(onJoinRoom).toHaveBeenCalledWith('ROOM1');
  });

  it('convidar sem sala avisa; com sala envia o convite', async () => {
    m.fetchFriendsList.mockResolvedValue([friend('a', 'Ana')]);
    const { user } = setup();
    await screen.findByText('Ana');
    await user.click(screen.getByRole('button', { name: pt.socialInvite }));
    expect(screen.getByRole('status')).toHaveTextContent(pt.socialNeedRoom);
  });

  it('com sala aberta o convite e enviado', async () => {
    m.fetchFriendsList.mockResolvedValue([friend('a', 'Ana')]);
    const sendRoomInvite = vi.fn(async () => undefined);
    const { user } = setup({ auth: { selfRoom: 'ABCD', sendRoomInvite } as never });
    await screen.findByText('Ana');
    await user.click(screen.getByRole('button', { name: pt.socialInvite }));
    expect(sendRoomInvite).toHaveBeenCalledWith('a', 'ABCD', pt.onlineTabFriends);
    expect(screen.getByRole('status')).toHaveTextContent(pt.socialInvited);
  });

  it('com 5 amigos ainda nao ha filtro', async () => {
    const names = ['Ana', 'Bia', 'Caio', 'Dani', 'Edu'];
    m.fetchFriendsList.mockResolvedValue(names.map((name, i) => friend(String(i), name)));
    setup();
    await screen.findByText('Ana');
    expect(screen.queryByRole('textbox', { name: pt.socialFindFriend })).toBeNull();
  });

  it('com 6 amigos o filtro aparece e restringe a lista', async () => {
    const names = ['Ana', 'Bia', 'Caio', 'Dani', 'Edu', 'Fabi'];
    m.fetchFriendsList.mockResolvedValue(names.map((name, i) => friend(String(i), name)));
    const { user } = setup();
    await screen.findByText('Ana');
    const filter = screen.getByRole('textbox', { name: pt.socialFindFriend });
    await user.type(filter, 'FAB');
    expect(screen.getByText('Fabi')).toBeInTheDocument();
    expect(screen.queryByText('Ana')).toBeNull();
    await user.clear(filter);
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('o filtro tambem acha pelo usuario quando o nome nao bate', async () => {
    const names = ['Ana', 'Bia', 'Caio', 'Dani', 'Edu'];
    m.fetchFriendsList.mockResolvedValue([
      ...names.map((name, i) => friend(String(i), name)),
      {
        friendshipId: 'f-z',
        status: 'accepted',
        profile: { id: 'z', displayName: 'Zed', username: 'hiddenuser' },
      } as unknown as FriendEntry,
    ]);
    const { user } = setup();
    await screen.findByText('Zed');
    await user.type(screen.getByRole('textbox', { name: pt.socialFindFriend }), 'hidden');
    expect(screen.getByText('Zed')).toBeInTheDocument();
    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('pedidos recebidos: aceitar e recusar recarregam a lista', async () => {
    m.fetchFriendsList.mockResolvedValue([friend('r', 'Rita', 'pending_incoming'), friend('s', 'Saulo', 'pending_incoming')]);
    const { user } = setup();
    expect(await screen.findByText('Rita')).toBeInTheDocument();
    expect(screen.getByText(pt.friendsEmpty)).toBeInTheDocument();
    const callsBefore = m.fetchFriendsList.mock.calls.length;
    await user.click(screen.getAllByRole('button', { name: pt.profAccept })[0]);
    expect(m.respondToFriendRequest).toHaveBeenCalledWith('f-r', true);
    await user.click(screen.getAllByRole('button', { name: pt.profDecline })[1]);
    expect(m.respondToFriendRequest).toHaveBeenCalledWith('f-s', false);
    await waitFor(() => expect(m.fetchFriendsList.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it('convites de sala: entrar e recusar; outros avisos ficam de fora', async () => {
    m.fetchNotices.mockResolvedValue([
      { id: 'n1', kind: 'room_invite', status: 'pending', payload: { roomCode: 'XYZ9', fromName: 'Leo' } },
      { id: 'n2', kind: 'room_invite', status: 'pending', payload: {} },
      { id: 'n3', kind: 'friend_request', status: 'pending', payload: { fromName: 'Oculto' } },
    ]);
    const { user, onJoinRoom } = setup();
    expect(await screen.findByText('Leo · XYZ9')).toBeInTheDocument();
    expect(screen.queryByText(/Oculto/)).toBeNull();
    await user.click(screen.getAllByRole('button', { name: pt.joinRoomBtn })[0]);
    expect(m.respondNotice).toHaveBeenCalledWith('n1', true);
    expect(onJoinRoom).toHaveBeenCalledWith('XYZ9');
    await user.click(screen.getAllByRole('button', { name: pt.profDecline })[1]);
    expect(m.respondNotice).toHaveBeenCalledWith('n2', false);
  });

  it('falha ao carregar amigos e avisos deixa a lista vazia', async () => {
    m.fetchFriendsList.mockRejectedValue(new Error('x'));
    m.fetchNotices.mockRejectedValue(new Error('y'));
    setup();
    expect(await screen.findByText(pt.friendsEmpty)).toBeInTheDocument();
  });

  describe('pop-up de adicionar amigo', () => {
    async function openPopup() {
      const ctx = setup();
      await screen.findByText(pt.friendsEmpty);
      await ctx.user.click(screen.getByRole('button', { name: `+ ${pt.addFriendBtn}` }));
      return { ...ctx, dialog: within(screen.getByRole('dialog')) };
    }

    it('abre com a dica de 2 letras e nao pesquisa com menos que isso', async () => {
      const { user, dialog } = await openPopup();
      expect(dialog.getByText(pt.friendsAddShort)).toBeInTheDocument();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), '@a');
      expect(dialog.getByText(pt.friendsAddShort)).toBeInTheDocument();
      expect(m.searchProfiles).not.toHaveBeenCalled();
    });

    it('pesquisa, mostra os resultados e envia o pedido pelo @usuario', async () => {
      m.searchProfiles.mockResolvedValue([{ id: 'p1', username: 'ana', displayName: 'Ana Maria', avatarUrl: '🦊' }]);
      const { user, dialog } = await openPopup();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), 'an');
      expect(await dialog.findByText('Ana Maria')).toBeInTheDocument();
      expect(dialog.getByText('@ana')).toBeInTheDocument();
      expect(m.searchProfiles).toHaveBeenCalledWith('me', 'an');

      await user.click(dialog.getByRole('button', { name: pt.friendsAddAction }));
      expect(m.sendFriendRequest).toHaveBeenCalledWith('me', 'ana');
      const sent = await dialog.findByRole('button', { name: `✓ ${pt.friendsAddSent}` });
      expect(sent).toBeDisabled();
    });

    it('sem resultados mostra a mensagem', async () => {
      const { user, dialog } = await openPopup();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), 'zz');
      expect(await dialog.findByText(pt.friendsAddNone)).toBeInTheDocument();
    });

    it('erro na pesquisa vira "nenhum jogador"', async () => {
      m.searchProfiles.mockRejectedValue(new Error('x'));
      const { user, dialog } = await openPopup();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), 'zz');
      expect(await dialog.findByText(pt.friendsAddNone)).toBeInTheDocument();
    });

    it('erro ao enviar o pedido avisa na tela', async () => {
      m.searchProfiles.mockResolvedValue([{ id: 'p1', username: 'ana', displayName: 'Ana', avatarUrl: '🦊' }]);
      m.sendFriendRequest.mockRejectedValue(new Error('USER_NOT_FOUND'));
      const { user, dialog } = await openPopup();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), 'an');
      await user.click(await dialog.findByRole('button', { name: pt.friendsAddAction }));
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(pt.authGenericError));
    });

    it('apagar o texto volta para a dica e fechar limpa a pesquisa', async () => {
      m.searchProfiles.mockResolvedValue([{ id: 'p1', username: 'ana', displayName: 'Ana', avatarUrl: '🦊' }]);
      const { user, dialog } = await openPopup();
      const input = dialog.getByRole('textbox', { name: pt.friendsAddHint });
      await user.type(input, 'an');
      await dialog.findByText('Ana');
      await user.clear(input);
      expect(dialog.getByText(pt.friendsAddShort)).toBeInTheDocument();
      expect(dialog.queryByText('Ana')).toBeNull();

      await user.type(input, 'an');
      await dialog.findByText('Ana');
      await user.click(dialog.getByRole('button', { name: pt.popupClose }));
      expect(screen.queryByRole('dialog')).toBeNull();
      await user.click(screen.getByRole('button', { name: `+ ${pt.addFriendBtn}` }));
      expect(screen.getByRole('textbox', { name: pt.friendsAddHint })).toHaveValue('');
    });

    it('fechar o pop-up enquanto a busca espera cancela a consulta', async () => {
      const { user, dialog } = await openPopup();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), 'an');
      await user.click(dialog.getByRole('button', { name: pt.popupClose }));
      await new Promise((resolve) => setTimeout(resolve, 350));
      expect(m.searchProfiles).not.toHaveBeenCalled();
    });

    it('resposta atrasada depois de mudar o texto e descartada', async () => {
      let resolveFirst!: (value: unknown[]) => void;
      m.searchProfiles
        .mockReturnValueOnce(new Promise((r) => (resolveFirst = r)))
        .mockResolvedValueOnce([{ id: 'p2', username: 'ane', displayName: 'Ane', avatarUrl: '🦊' }]);
      const { user, dialog } = await openPopup();
      const input = dialog.getByRole('textbox', { name: pt.friendsAddHint });
      await user.type(input, 'an');
      await waitFor(() => expect(m.searchProfiles).toHaveBeenCalledTimes(1));
      await user.type(input, 'e');
      expect(await dialog.findByText('Ane')).toBeInTheDocument();
      await act(async () => {
        resolveFirst([{ id: 'p1', username: 'ana', displayName: 'Ana', avatarUrl: '🦊' }]);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(dialog.queryByText('Ana')).toBeNull();
      expect(dialog.getByText('Ane')).toBeInTheDocument();
    });

    it('sem usuario no clique o pedido nao sai', async () => {
      m.searchProfiles.mockResolvedValue([{ id: 'p1', username: 'ana', displayName: 'Ana', avatarUrl: '🦊' }]);
      const { user, dialog } = await openPopup();
      await user.type(dialog.getByRole('textbox', { name: pt.friendsAddHint }), 'an');
      expect(await dialog.findByText('Ana')).toBeInTheDocument();
      authHolder.current.user = null;
      fireEvent.click(dialog.getByRole('button', { name: pt.friendsAddAction }));
      expect(m.sendFriendRequest).not.toHaveBeenCalled();
    });
  });

  describe('conversa e confrontos', () => {
    it('abre a conversa, envia mensagem, reage e usa emojis', async () => {
      m.fetchFriendsList.mockResolvedValue([friend('a', 'Ana')]);
      m.fetchThread.mockResolvedValue([
        { id: 'm1', senderId: 'a', recipientId: 'me', body: 'oi!', createdAt: 'x', reactions: [{ userId: 'a', emoji: '😂' }] },
      ]);
      const { user } = setup();
      await user.click(await screen.findByRole('button', { name: /Ana/ }));
      expect(await screen.findByText('oi!')).toBeInTheDocument();
      expect(screen.getByText(pt.socialH2hEmpty)).toBeInTheDocument();

      const box = screen.getByRole('textbox', { name: pt.socialMessage });
      await user.type(box, 'tudo bem');
      await user.click(screen.getAllByRole('button', { name: '👍' })[0]);
      await waitFor(() => expect(m.reactToMessage).toHaveBeenCalledWith('m1', 'me', '👍'));

      const emojiButtons = screen.getAllByText('😂').filter((el) => el.tagName === 'BUTTON' && !el.getAttribute('aria-label'));
      await user.click(emojiButtons[0]);
      expect(box).toHaveValue('tudo bem😂');

      await user.click(screen.getByRole('button', { name: pt.socialSend }));
      await waitFor(() => expect(m.sendDirectMessage).toHaveBeenCalledWith('me', 'a', 'tudo bem😂'));
      await waitFor(() => expect(box).toHaveValue(''));
    });

    it('enviar sem usuario nao chama o servidor', async () => {
      m.fetchFriendsList.mockResolvedValue([friend('a', 'Ana')]);
      const { user } = setup();
      await user.click(await screen.findByRole('button', { name: /Ana/ }));
      const box = screen.getByRole('textbox', { name: pt.socialMessage });
      await user.type(box, 'oi');
      authHolder.current.user = null;
      fireEvent.submit(box.closest('form')!);
      expect(m.sendDirectMessage).not.toHaveBeenCalled();
    });

    it('mostra os confrontos recentes contra o amigo', async () => {
      m.fetchFriendsList.mockResolvedValue([friend('a', 'Ana')]);
      m.history.entries = [
        { id: 'h1', opponents: ['Ana'], sourceName: 'Rock', score: 700 },
        { id: 'h2', opponents: ['Outro'], sourceName: 'Pop', score: 100 },
      ];
      const { user } = setup();
      await user.click(await screen.findByRole('button', { name: /Ana/ }));
      expect(screen.getByText('Rock · 700')).toBeInTheDocument();
      expect(screen.queryByText('Pop · 100')).toBeNull();
    });
  });
});
