import { makeEntry, makeOnlineSummary } from '../helpers/s1-history';
import { buildHistoryEntry } from '../../src/game/historyEntry';

interface Result {
  data?: unknown;
  error?: { message: string } | null;
}

/** Cliente falso: registra a cadeia de chamadas e resolve com `result` (ou rejeita com `reject`). */
function createClient() {
  const calls = {
    from: [] as string[],
    upsert: [] as { row: Record<string, unknown>; options: unknown }[],
    select: [] as string[],
    eq: [] as [string, unknown][],
    order: [] as [string, unknown][],
    limit: [] as number[],
  };
  const state: { result: Result; reject: boolean } = { result: { data: null, error: null }, reject: false };

  const settle = () => (state.reject ? Promise.reject(new Error('rede')) : Promise.resolve(state.result));

  const query = {
    select: (columns: string) => {
      calls.select.push(columns);
      return query;
    },
    eq: (column: string, value: unknown) => {
      calls.eq.push([column, value]);
      return query;
    },
    order: (column: string, options: unknown) => {
      calls.order.push([column, options]);
      return query;
    },
    limit: (n: number) => {
      calls.limit.push(n);
      return settle();
    },
    upsert: (row: Record<string, unknown>, options: unknown) => {
      calls.upsert.push({ row, options });
      return settle();
    },
  };

  return {
    calls,
    state,
    client: {
      from: (table: string) => {
        calls.from.push(table);
        return query;
      },
    },
  };
}

const holder = vi.hoisted(() => ({ client: null as unknown }));

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return holder.client;
  },
  isSupabaseConfigured: true,
}));

import { fetchHistoryCloud, saveHistoryEntryCloud } from '../../src/services/history';

let fake: ReturnType<typeof createClient>;

beforeEach(() => {
  fake = createClient();
  holder.client = fake.client;
});

describe('saveHistoryEntryCloud', () => {
  it('faz upsert em game_history com as colunas esperadas e onConflict user_id,client_id', async () => {
    const entry = makeEntry({ id: 'abc', playedAt: Date.UTC(2026, 10, 27, 20, 0, 0), score: 777, correct: 7, total: 10 });
    await expect(saveHistoryEntryCloud('u1', entry)).resolves.toBe(true);

    expect(fake.calls.from).toEqual(['game_history']);
    expect(fake.calls.upsert).toHaveLength(1);
    const { row, options } = fake.calls.upsert[0];
    expect(options).toEqual({ onConflict: 'user_id,client_id' });
    expect(row).toEqual({
      user_id: 'u1',
      client_id: 'abc',
      played_at: '2026-11-27T20:00:00.000Z',
      kind: 'solo',
      mode: 'classic',
      difficulty: 'medium',
      source_name: 'Queen',
      score: 777,
      correct: 7,
      total: 10,
      is_ranked: false,
      payload: entry,
    });
  });

  it('marca is_ranked quando a partida online foi ranqueada', async () => {
    const entry = buildHistoryEntry(makeOnlineSummary(), 1000);
    await saveHistoryEntryCloud('u1', entry);
    expect(fake.calls.upsert[0].row.is_ranked).toBe(true);
  });

  it('devolve false sem supabase configurado', async () => {
    holder.client = null;
    await expect(saveHistoryEntryCloud('u1', makeEntry())).resolves.toBe(false);
  });

  it('devolve false quando a tabela nao existe (erro do banco)', async () => {
    fake.state.result = { error: { message: 'relation "game_history" does not exist' } };
    await expect(saveHistoryEntryCloud('u1', makeEntry())).resolves.toBe(false);
  });

  it('devolve false em erro de rede', async () => {
    fake.state.reject = true;
    await expect(saveHistoryEntryCloud('u1', makeEntry())).resolves.toBe(false);
  });
});

describe('fetchHistoryCloud', () => {
  it('seleciona payload do usuario ordenando por played_at desc com o limite padrao', async () => {
    const a = makeEntry({ id: 'a' });
    const b = makeEntry({ id: 'b' });
    fake.state.result = { data: [{ payload: a }, { payload: b }], error: null };

    await expect(fetchHistoryCloud('u1')).resolves.toEqual([a, b]);
    expect(fake.calls.from).toEqual(['game_history']);
    expect(fake.calls.select).toEqual(['payload']);
    expect(fake.calls.eq).toEqual([['user_id', 'u1']]);
    expect(fake.calls.order).toEqual([['played_at', { ascending: false }]]);
    expect(fake.calls.limit).toEqual([100]);
  });

  it('respeita o limite informado', async () => {
    fake.state.result = { data: [], error: null };
    await fetchHistoryCloud('u1', 5);
    expect(fake.calls.limit).toEqual([5]);
  });

  it('descarta payloads invalidos', async () => {
    const ok = makeEntry({ id: 'ok' });
    fake.state.result = { data: [{ payload: null }, { payload: { id: 'x' } }, { payload: ok }], error: null };
    await expect(fetchHistoryCloud('u1')).resolves.toEqual([ok]);
  });

  it('devolve [] sem supabase configurado', async () => {
    holder.client = null;
    await expect(fetchHistoryCloud('u1')).resolves.toEqual([]);
  });

  it('devolve [] quando a tabela nao existe ou os dados nao sao lista', async () => {
    fake.state.result = { data: null, error: { message: 'relation does not exist' } };
    await expect(fetchHistoryCloud('u1')).resolves.toEqual([]);
    fake.state.result = { data: null, error: null };
    await expect(fetchHistoryCloud('u1')).resolves.toEqual([]);
  });

  it('devolve [] em erro de rede', async () => {
    fake.state.reject = true;
    await expect(fetchHistoryCloud('u1')).resolves.toEqual([]);
  });
});
