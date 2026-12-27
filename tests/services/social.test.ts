import {
  fetchNotices,
  fetchThread,
  findActiveMatch,
  reactToMessage,
  respondNotice,
  saveNotice,
  sendDirectMessage,
} from '../../src/services/social';

const state = vi.hoisted(() => ({
  clientOn: true,
  seats: [] as { match_id: string }[] | null,
  rows: [] as Record<string, unknown>[],
  matchData: undefined as unknown,
  statuses: [] as string[],
  messages: { data: [] as unknown, error: null as unknown },
  reactions: { data: [] as unknown, error: null as unknown },
  notices: { data: [] as unknown, error: null as unknown },
  inserts: [] as { table: string; payload: unknown }[],
  updates: [] as { table: string; payload: unknown }[],
  upserts: [] as { table: string; payload: unknown }[],
  insertReject: false,
}));

function thenable(getResult: () => { data: unknown; error: unknown }) {
  const api: Record<string, unknown> = {};
  const self = () => api;
  api.select = self;
  api.or = self;
  api.order = self;
  api.eq = self;
  api.in = (column: string, values: string[]) => {
    if (column === 'status') state.statuses = values;
    return api;
  };
  api.limit = self;
  api.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(getResult()).then(resolve, reject);
  return api;
}

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    if (!state.clientOn) return null;
    return {
      from(table: string) {
        if (table === 'match_players') {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: state.seats, error: null }),
            }),
          };
        }
        if (table === 'matches') {
          return thenable(() => {
            if (state.matchData !== undefined) return { data: state.matchData, error: null };
            const row = state.rows.find((item) => state.statuses.includes(String(item.status)));
            return { data: row ? [row] : [], error: null };
          });
        }
        if (table === 'direct_messages') {
          const api = thenable(() => state.messages) as Record<string, unknown>;
          api.insert = (payload: unknown) => {
            state.inserts.push({ table, payload });
            return Promise.resolve({ data: null, error: null });
          };
          return api;
        }
        if (table === 'message_reactions') {
          const api = thenable(() => state.reactions) as Record<string, unknown>;
          api.upsert = (payload: unknown) => {
            state.upserts.push({ table, payload });
            return Promise.resolve({ data: null, error: null });
          };
          return api;
        }
        if (table === 'notifications') {
          const api = thenable(() => state.notices) as Record<string, unknown>;
          api.insert = (payload: unknown) => {
            state.inserts.push({ table, payload });
            if (state.insertReject) return Promise.reject(new Error('sem tabela'));
            return Promise.resolve({ data: null, error: null });
          };
          api.update = (payload: unknown) => {
            state.updates.push({ table, payload });
            return thenable(() => ({ data: null, error: null }));
          };
          return api;
        }
        return thenable(() => ({ data: [], error: null }));
      },
    };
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

beforeEach(() => {
  state.clientOn = true;
  state.seats = [];
  state.rows = [];
  state.matchData = undefined;
  state.statuses = [];
  state.messages = { data: [], error: null };
  state.reactions = { data: [], error: null };
  state.notices = { data: [], error: null };
  state.inserts = [];
  state.updates = [];
  state.upserts = [];
  state.insertReject = false;
});

describe('findActiveMatch', () => {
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

  it('devolve nulo sem supabase, sem ator ou sem assentos', async () => {
    state.clientOn = false;
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();

    state.clientOn = true;
    await expect(findActiveMatch('')).resolves.toBeNull();

    state.seats = null;
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();

    state.seats = [];
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();
  });

  it('ignora linha ausente, status inesperado, data invalida e usa padroes', async () => {
    state.seats = [{ match_id: 'match-1' }];
    state.matchData = null;
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();

    state.matchData = [{ ...playing, status: 'lobby' }];
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();

    state.matchData = [{ ...playing, round_started_at: null, created_at: 'nao-e-data' }];
    await expect(findActiveMatch('actor-1')).resolves.toBeNull();

    state.matchData = [
      {
        ...playing,
        region: null,
        mode: null,
        round_started_at: null,
      },
    ];
    await expect(findActiveMatch('actor-1')).resolves.toMatchObject({
      region: 'SA',
      mode: 'classic',
    });
  });
});

describe('mensagens e avisos', () => {
  it('devolve vazio sem supabase', async () => {
    state.clientOn = false;
    await expect(fetchThread('me', 'amigo')).resolves.toEqual([]);
    await expect(fetchNotices('me')).resolves.toEqual([]);
    await expect(sendDirectMessage('me', 'amigo', 'oi')).resolves.toBeUndefined();
    await expect(reactToMessage('m1', 'me', '🔥')).resolves.toBeUndefined();
    await expect(saveNotice('me', 'room_invite', { code: 'ABCD' })).resolves.toBeUndefined();
    await expect(respondNotice('n1', true)).resolves.toBeUndefined();
  });

  it('carrega o fio com reacoes e ignora erro ou dado invalido', async () => {
    state.messages = { data: null, error: { message: 'falhou' } };
    await expect(fetchThread('me', 'amigo')).resolves.toEqual([]);

    state.messages = { data: { nope: true }, error: null };
    await expect(fetchThread('me', 'amigo')).resolves.toEqual([]);

    state.messages = { data: [], error: null };
    await expect(fetchThread('me', 'amigo')).resolves.toEqual([]);

    state.messages = {
      data: [
        {
          id: 'm1',
          sender_id: 'me',
          recipient_id: 'amigo',
          body: 'oi',
          created_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'm2',
          sender_id: 'amigo',
          recipient_id: 'me',
          body: 'ola',
          created_at: '2026-01-01T00:01:00.000Z',
        },
      ],
      error: null,
    };
    state.reactions = { data: null, error: null };
    await expect(fetchThread('me', 'amigo')).resolves.toEqual([
      {
        id: 'm1',
        senderId: 'me',
        recipientId: 'amigo',
        body: 'oi',
        createdAt: '2026-01-01T00:00:00.000Z',
        reactions: [],
      },
      {
        id: 'm2',
        senderId: 'amigo',
        recipientId: 'me',
        body: 'ola',
        createdAt: '2026-01-01T00:01:00.000Z',
        reactions: [],
      },
    ]);

    state.reactions = {
      data: [
        { message_id: 'm1', user_id: 'me', emoji: '🔥' },
        { message_id: 'm1', user_id: 'amigo', emoji: '😂' },
      ],
      error: null,
    };
    const thread = await fetchThread('me', 'amigo');
    expect(thread[0].reactions).toEqual([
      { userId: 'me', emoji: '🔥' },
      { userId: 'amigo', emoji: '😂' },
    ]);
    expect(thread[1].reactions).toEqual([]);
  });

  it('envia mensagem aparada e ignora texto vazio', async () => {
    await sendDirectMessage('me', 'amigo', '   ');
    expect(state.inserts).toEqual([]);

    await sendDirectMessage('me', 'amigo', `  ${'a'.repeat(300)}  `);
    expect(state.inserts).toEqual([
      { table: 'direct_messages', payload: { sender_id: 'me', recipient_id: 'amigo', body: 'a'.repeat(280) } },
    ]);
  });

  it('grava reacao na mensagem', async () => {
    await reactToMessage('m1', 'me', '👏');
    expect(state.upserts).toEqual([
      { table: 'message_reactions', payload: { message_id: 'm1', user_id: 'me', emoji: '👏' } },
    ]);
  });

  it('lista avisos pendentes e mapeia tipo e payload', async () => {
    state.notices = { data: null, error: { message: 'x' } };
    await expect(fetchNotices('me')).resolves.toEqual([]);

    state.notices = { data: 'nope', error: null };
    await expect(fetchNotices('me')).resolves.toEqual([]);

    state.notices = {
      data: [
        { id: 'n1', kind: 'friend_request', status: 'pending', payload: { from: 'bia' } },
        { id: 'n2', kind: 'room_invite', status: 'pending', payload: null },
      ],
      error: null,
    };
    await expect(fetchNotices('me')).resolves.toEqual([
      { id: 'n1', kind: 'friend_request', status: 'pending', payload: { from: 'bia' } },
      { id: 'n2', kind: 'room_invite', status: 'pending', payload: {} },
    ]);
  });

  it('salva aviso e engole falha da tabela', async () => {
    await saveNotice('me', 'friend_request', { from: 'ana' });
    expect(state.inserts).toEqual([
      {
        table: 'notifications',
        payload: { user_id: 'me', kind: 'friend_request', payload: { from: 'ana' }, status: 'pending' },
      },
    ]);

    state.insertReject = true;
    await expect(saveNotice('me', 'room_invite', { code: 'ZZZZ' })).resolves.toBeUndefined();
  });

  it('aceita ou recusa um aviso', async () => {
    await respondNotice('n1', true);
    await respondNotice('n2', false);
    expect(state.updates).toEqual([
      { table: 'notifications', payload: { status: 'accepted' } },
      { table: 'notifications', payload: { status: 'declined' } },
    ]);
  });
});
