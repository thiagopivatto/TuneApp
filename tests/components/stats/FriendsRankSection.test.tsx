import { screen, within } from '@testing-library/react';
import FriendsRankSection from '../../../src/components/stats/FriendsRankSection';
import { fetchFriendsList } from '../../../src/services/profile';
import type { FriendEntry } from '../../../src/types/online';
import { makeRating, setAuth } from '../../helpers/g9-auth';
import { renderLang } from '../../helpers/s2-fixtures';

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});
vi.mock('../../../src/services/profile', () => ({ fetchFriendsList: vi.fn() }));

function friend(id: string, name: string, mmr: number | undefined, status: FriendEntry['status'] = 'accepted'): FriendEntry {
  return {
    friendshipId: `f-${id}`,
    status,
    mmr,
    profile: { id, displayName: name, username: name.toLowerCase() },
  } as unknown as FriendEntry;
}

beforeEach(() => {
  vi.mocked(fetchFriendsList).mockResolvedValue([]);
});

describe('FriendsRankSection', () => {
  it('visitante nao renderiza nada', () => {
    setAuth({ isGuest: true, isAuthenticated: false, user: null });
    const { container } = renderLang(<FriendsRankSection />);
    expect(container).toBeEmptyDOMElement();
    expect(fetchFriendsList).not.toHaveBeenCalled();
  });

  it('escolhe o maior tier e, no empate, o maior MMR', async () => {
    setAuth({
      isGuest: false,
      isAuthenticated: true,
      user: { id: 'me' } as never,
      displayName: 'Thiago',
      ratings: {
        duel_1v1: makeRating('duel_1v1', { mmr: 800, tier: 1 }),
        doubles_2v2: makeRating('doubles_2v2', { mmr: 900, tier: 4 }),
        arena_ffa: makeRating('arena_ffa', { mmr: 700, tier: 4 }),
      },
    });
    vi.mocked(fetchFriendsList).mockResolvedValue([friend('a', 'Ana', 100)]);
    renderLang(<FriendsRankSection />);
    const section = await screen.findByRole('region', { name: 'Friend ranking' });
    await within(section).findByText('Ana');
    expect(within(section).getByText('900 MMR')).toBeInTheDocument();
  });

  it('sem ratings o MMR proprio e zero', async () => {
    setAuth({
      isGuest: false,
      isAuthenticated: true,
      user: { id: 'me' } as never,
      displayName: 'Thiago',
      ratings: {} as never,
    });
    renderLang(<FriendsRankSection />);
    const section = await screen.findByRole('region', { name: 'Friend ranking' });
    expect(within(section).getByText('0 MMR')).toBeInTheDocument();
  });

  it('falha ao buscar amigos ainda mostra so voce; amigo pendente fica de fora', async () => {
    setAuth({
      isGuest: false,
      isAuthenticated: true,
      user: { id: 'me' } as never,
      displayName: 'Thiago',
      ratings: { duel_1v1: makeRating('duel_1v1', { mmr: 400, tier: 1 }) } as never,
    });
    vi.mocked(fetchFriendsList).mockRejectedValueOnce(new Error('x'));
    const { unmount } = renderLang(<FriendsRankSection />);
    const section = await screen.findByRole('region', { name: 'Friend ranking' });
    expect(within(section).getByText('400 MMR')).toBeInTheDocument();
    unmount();

    vi.mocked(fetchFriendsList).mockResolvedValue([
      friend('a', 'Ana', undefined),
      friend('p', 'Pendente', 10, 'pending_incoming'),
    ]);
    renderLang(<FriendsRankSection />);
    const again = await screen.findByRole('region', { name: 'Friend ranking' });
    await within(again).findByText('Ana');
    expect(within(again).getByText('0 MMR')).toBeInTheDocument();
    expect(within(again).queryByText('Pendente')).toBeNull();
  });

  it('desmontar antes da lista chegar ignora o resultado', async () => {
    setAuth({
      isGuest: false,
      isAuthenticated: true,
      user: { id: 'me' } as never,
      displayName: 'Thiago',
    });
    let resolve!: (value: never[]) => void;
    vi.mocked(fetchFriendsList).mockReturnValue(new Promise((r) => (resolve = r)));
    const { unmount } = renderLang(<FriendsRankSection />);
    unmount();
    resolve([]);
    await Promise.resolve();
  });
});
