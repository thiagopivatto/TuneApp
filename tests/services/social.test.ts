import { findActiveMatch } from '../../src/services/social';

const state = vi.hoisted(() => ({
  seats: [] as { match_id: string }[],
  rows: [] as Record<string, unknown>[],
  statuses: [] as string[],
}));

vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      const api = {
        select: () => api,
        eq: () => {
          if (table === 'match_players') return Promise.resolve({ data: state.seats, error: null });
          return api;
        },
        in: (column: string, values: string[]) => {
          if (column === 'status') state.statuses = values;
          return api;
        },
        order: () => api,
        limit: () => {
          const row = state.rows.find((item) => state.statuses.includes(String(item.status)));
          return Promise.resolve({ data: row ? [row] : [], error: null });
        },
      };
      return api;
    },
  },
}));

const playing = {
  id: 'match-1',
  status: 'playing',
  code: 'ABCD',
  playlist: 'casual',
  region: 'SA',
  mode: 'classic',
  created_at: new Date().toISOString(),
  round_started_at: new Date().toISOString(),
};

describe('findActiveMatch', () => {
  beforeEach(() => {
    state.seats = [];
    state.rows = [];
    state.statuses = [];
  });

  it('ignora sala parada em lobby', async () => {
    state.seats = [{ match_id: 'match-1' }];
    state.rows = [{ ...playing, status: 'lobby' }];
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();
    expect(state.statuses).toEqual(['loading', 'playing']);
  });

  it('devolve a partida que está em jogo', async () => {
    state.seats = [{ match_id: 'match-1' }];
    state.rows = [playing];
    await expect(findActiveMatch('actor-1')).resolves.toMatchObject({
      id: 'match-1',
      status: 'playing',
      code: 'ABCD',
    });
  });

  it('devolve a partida que está carregando a rodada', async () => {
    state.seats = [{ match_id: 'match-1' }];
    state.rows = [{ ...playing, status: 'loading' }];
    await expect(findActiveMatch('actor-1')).resolves.toMatchObject({ status: 'loading' });
  });

  it('ignora uma rodada marcada como em jogo há mais de seis horas', async () => {
    state.seats = [{ match_id: 'match-1' }];
    const stale = new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString();
    state.rows = [{ ...playing, created_at: stale, round_started_at: stale }];
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();
  });
});
