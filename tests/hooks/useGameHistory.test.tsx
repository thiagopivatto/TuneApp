import { act, renderHook, waitFor } from '@testing-library/react';
import type { HistoryEntry } from '../../src/types/history';
import { makeEntry } from '../helpers/s1-history';

const mocks = vi.hoisted(() => ({
  auth: null as unknown,
  fetchHistoryCloud: vi.fn(),
  saveHistoryEntryCloud: vi.fn(),
}));

vi.mock('../../src/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('../../src/services/history', () => ({
  fetchHistoryCloud: mocks.fetchHistoryCloud,
  saveHistoryEntryCloud: mocks.saveHistoryEntryCloud,
}));

import { useGameHistory } from '../../src/hooks/useGameHistory';
import { addHistoryEntry, loadHistory } from '../../src/storage/history';

/** O hook so le `isAuthenticated` e `user` do contexto: stub minimo, independente do resto do AuthContext. */
interface AuthStub {
  isAuthenticated: boolean;
  user: { id: string } | null;
}

const makeAuth = (overrides: Partial<AuthStub> = {}): AuthStub => ({
  isAuthenticated: true,
  user: { id: 'u1' },
  ...overrides,
});
const makeGuestAuth = (): AuthStub => makeAuth({ isAuthenticated: false, user: null });

function setAuth(auth: AuthStub): void {
  mocks.auth = auth;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  mocks.fetchHistoryCloud.mockReset().mockResolvedValue([]);
  mocks.saveHistoryEntryCloud.mockReset().mockResolvedValue(true);
  setAuth(makeGuestAuth());
});

describe('useGameHistory - sem login', () => {
  it('usa so o historico local e nunca chama a nuvem', async () => {
    addHistoryEntry(makeEntry({ id: 'a', playedAt: 1 }));
    const { result } = renderHook(() => useGameHistory());

    expect(result.current.entries.map((e) => e.id)).toEqual(['a']);
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await result.current.reload();
    });
    expect(mocks.fetchHistoryCloud).not.toHaveBeenCalled();
    expect(mocks.saveHistoryEntryCloud).not.toHaveBeenCalled();
  });

  it('reload relê o localStorage', async () => {
    const { result } = renderHook(() => useGameHistory());
    expect(result.current.entries).toEqual([]);

    addHistoryEntry(makeEntry({ id: 'novo' }));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.entries.map((e) => e.id)).toEqual(['novo']);
  });

  it('autenticado mas sem objeto user tambem fica so no local', async () => {
    setAuth(makeAuth({ isAuthenticated: true, user: null }));
    const { result } = renderHook(() => useGameHistory());
    await act(async () => {
      await result.current.reload();
    });
    expect(mocks.fetchHistoryCloud).not.toHaveBeenCalled();
  });
});

describe('useGameHistory - com login', () => {
  beforeEach(() => {
    setAuth(makeAuth());
  });

  it('mescla local e nuvem (sem duplicatas, mais recentes primeiro) e faz backfill do que falta', async () => {
    addHistoryEntry(makeEntry({ id: 'local-only', playedAt: 30 }));
    addHistoryEntry(makeEntry({ id: 'both', playedAt: 10 }));
    const cloud: HistoryEntry[] = [makeEntry({ id: 'cloud-only', playedAt: 20 }), makeEntry({ id: 'both', playedAt: 10 })];
    mocks.fetchHistoryCloud.mockResolvedValue(cloud);
    setAuth(makeAuth());

    const { result } = renderHook(() => useGameHistory());
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.entries.map((e) => e.id)).toEqual(['local-only', 'cloud-only', 'both']);
    expect(mocks.fetchHistoryCloud).toHaveBeenCalledWith('u1');

    await waitFor(() => expect(mocks.saveHistoryEntryCloud).toHaveBeenCalledTimes(1));
    expect(mocks.saveHistoryEntryCloud).toHaveBeenCalledWith('u1', expect.objectContaining({ id: 'local-only' }));
  });

  it('o backfill envia no maximo 50 entradas locais', async () => {
    for (let i = 0; i < 60; i += 1) addHistoryEntry(makeEntry({ id: `e${i}`, playedAt: i }));
    renderHook(() => useGameHistory());
    await waitFor(() => expect(mocks.saveHistoryEntryCloud).toHaveBeenCalledTimes(50));
  });

  it('ignora falhas do backfill', async () => {
    addHistoryEntry(makeEntry({ id: 'a' }));
    mocks.saveHistoryEntryCloud.mockRejectedValue(new Error('rede'));
    const { result } = renderHook(() => useGameHistory());

    await waitFor(() => expect(mocks.saveHistoryEntryCloud).toHaveBeenCalled());
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.entries.map((e) => e.id)).toEqual(['a']);
    expect(result.current.loading).toBe(false);
  });

  it('se a busca na nuvem rejeitar, mantem o local e encerra o loading', async () => {
    addHistoryEntry(makeEntry({ id: 'a' }));
    mocks.fetchHistoryCloud.mockRejectedValue(new Error('rede'));
    const { result } = renderHook(() => useGameHistory());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.entries.map((e) => e.id)).toEqual(['a']);
  });

  it('reload busca de novo e inclui partidas salvas depois', async () => {
    const { result } = renderHook(() => useGameHistory());
    await waitFor(() => expect(result.current.loading).toBe(false));

    addHistoryEntry(makeEntry({ id: 'depois', playedAt: 99 }));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.entries.map((e) => e.id)).toEqual(['depois']);
    expect(mocks.fetchHistoryCloud).toHaveBeenCalledTimes(2);
  });

  it('inclui no resultado uma partida salva enquanto a nuvem respondia', async () => {
    const pending = deferred<HistoryEntry[]>();
    mocks.fetchHistoryCloud.mockReturnValue(pending.promise);
    const { result } = renderHook(() => useGameHistory());
    expect(result.current.loading).toBe(true);

    addHistoryEntry(makeEntry({ id: 'durante', playedAt: 5 }));
    await act(async () => {
      pending.resolve([makeEntry({ id: 'nuvem', playedAt: 1 })]);
    });
    expect(result.current.entries.map((e) => e.id)).toEqual(['durante', 'nuvem']);
  });

  it('nao atualiza estado nem faz backfill se desmontar durante a busca', async () => {
    addHistoryEntry(makeEntry({ id: 'a' }));
    const pending = deferred<HistoryEntry[]>();
    mocks.fetchHistoryCloud.mockReturnValue(pending.promise);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { result, unmount } = renderHook(() => useGameHistory());
    const reload = result.current.reload;
    unmount();
    await act(async () => {
      pending.resolve([]);
    });

    expect(mocks.saveHistoryEntryCloud).not.toHaveBeenCalled();
    // reload depois de desmontado e ignorado (nem le a nuvem de novo).
    mocks.fetchHistoryCloud.mockClear();
    await reload();
    expect(mocks.fetchHistoryCloud).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('trocar de usuario cancela a busca anterior', async () => {
    const first = deferred<HistoryEntry[]>();
    mocks.fetchHistoryCloud.mockReturnValueOnce(first.promise);
    setAuth(makeAuth());
    const { result, rerender } = renderHook(() => useGameHistory());
    expect(result.current.loading).toBe(true);

    // Logout durante a busca: o efeito anterior e cancelado.
    setAuth(makeGuestAuth());
    rerender();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      first.resolve([makeEntry({ id: 'velha' })]);
    });
    expect(result.current.entries.map((e) => e.id)).not.toContain('velha');
    expect(loadHistory()).toEqual([]);
  });

  it('login depois da montagem passa a buscar na nuvem', async () => {
    mocks.fetchHistoryCloud.mockResolvedValue([makeEntry({ id: 'nuvem' })]);
    setAuth(makeGuestAuth());
    const { result, rerender } = renderHook(() => useGameHistory());
    expect(result.current.loading).toBe(false);

    setAuth(makeAuth());
    rerender();
    await waitFor(() => expect(result.current.entries.map((e) => e.id)).toEqual(['nuvem']));
  });
});
