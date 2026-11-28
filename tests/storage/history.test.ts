import {
  HISTORY_LIMIT,
  addHistoryEntry,
  clearHistory,
  getHistoryEntry,
  isHistoryEntry,
  loadHistory,
  mergeHistory,
} from '../../src/storage/history';
import { makeEntry } from '../helpers/s1-history';

const KEY = 'tuneapp.history.v1';

describe('storage/history - loadHistory', () => {
  it('devolve lista vazia sem dados', () => {
    expect(loadHistory()).toEqual([]);
  });

  it('tolera JSON invalido e valores que nao sao array', () => {
    localStorage.setItem(KEY, '{nao-e-json');
    expect(loadHistory()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify({ id: 'x' }));
    expect(loadHistory()).toEqual([]);
  });

  it('descarta itens invalidos e mantem os validos', () => {
    const ok = makeEntry({ id: 'ok' });
    localStorage.setItem(
      KEY,
      JSON.stringify([
        ok,
        null,
        'texto',
        { id: 1, playedAt: 1, rounds: [] },
        { id: 'a', playedAt: '1', rounds: [] },
        { id: 'b', playedAt: 1, rounds: 'x' },
      ])
    );
    expect(loadHistory()).toEqual([ok]);
  });

  it('devolve lista vazia quando o storage lanca', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(loadHistory()).toEqual([]);
    spy.mockRestore();
  });
});

describe('storage/history - isHistoryEntry', () => {
  it('valida id, playedAt e rounds', () => {
    expect(isHistoryEntry(makeEntry())).toBe(true);
    expect(isHistoryEntry(undefined)).toBe(false);
    expect(isHistoryEntry({})).toBe(false);
  });
});

describe('storage/history - addHistoryEntry', () => {
  it('insere no topo e persiste', () => {
    addHistoryEntry(makeEntry({ id: 'a', playedAt: 1 }));
    const list = addHistoryEntry(makeEntry({ id: 'b', playedAt: 2 }));
    expect(list.map((e) => e.id)).toEqual(['b', 'a']);
    expect(loadHistory().map((e) => e.id)).toEqual(['b', 'a']);
  });

  it('remove duplicata de id (a nova substitui a antiga e vai para o topo)', () => {
    addHistoryEntry(makeEntry({ id: 'a', score: 1 }));
    addHistoryEntry(makeEntry({ id: 'b' }));
    const list = addHistoryEntry(makeEntry({ id: 'a', score: 99 }));
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
    expect(list[0].score).toBe(99);
  });

  it('corta no limite descartando as mais antigas', () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i += 1) addHistoryEntry(makeEntry({ id: `e${i}` }));
    const list = loadHistory();
    expect(list).toHaveLength(HISTORY_LIMIT);
    expect(list[0].id).toBe(`e${HISTORY_LIMIT + 4}`);
    expect(list.some((e) => e.id === 'e0')).toBe(false);
  });

  it('tolera erro de cota e ainda devolve a lista', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    const list = addHistoryEntry(makeEntry({ id: 'a' }));
    expect(list.map((e) => e.id)).toEqual(['a']);
    spy.mockRestore();
    expect(loadHistory()).toEqual([]);
  });
});

describe('storage/history - getHistoryEntry / clearHistory', () => {
  it('busca por id e devolve null quando nao existe', () => {
    addHistoryEntry(makeEntry({ id: 'a' }));
    expect(getHistoryEntry('a')?.id).toBe('a');
    expect(getHistoryEntry('zzz')).toBeNull();
  });

  it('limpa o historico', () => {
    addHistoryEntry(makeEntry({ id: 'a' }));
    clearHistory();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(loadHistory()).toEqual([]);
  });

  it('limpar tolera storage indisponivel', () => {
    const spy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(() => clearHistory()).not.toThrow();
    spy.mockRestore();
  });
});

describe('storage/history - mergeHistory', () => {
  it('une por id preferindo o item de a e ordena por playedAt desc', () => {
    const merged = mergeHistory(
      [makeEntry({ id: 'a', playedAt: 10, score: 1 }), makeEntry({ id: 'c', playedAt: 30 })],
      [makeEntry({ id: 'a', playedAt: 10, score: 2 }), makeEntry({ id: 'b', playedAt: 20 })]
    );
    expect(merged.map((e) => e.id)).toEqual(['c', 'b', 'a']);
    expect(merged.find((e) => e.id === 'a')?.score).toBe(1);
  });

  it('corta no limite mantendo as mais recentes', () => {
    const many = Array.from({ length: HISTORY_LIMIT + 10 }, (_, i) => makeEntry({ id: `e${i}`, playedAt: i }));
    const merged = mergeHistory(many, []);
    expect(merged).toHaveLength(HISTORY_LIMIT);
    expect(merged[0].id).toBe(`e${HISTORY_LIMIT + 9}`);
  });
});
