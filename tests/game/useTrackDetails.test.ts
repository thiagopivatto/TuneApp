import { act, renderHook } from '@testing-library/react';
import type { Track, TrackDetails } from '../../src/types/game';
import { getTrackDetails } from '../../src/services/music';
import { useTrackDetails } from '../../src/game/useTrackDetails';

vi.mock('../../src/services/music', () => ({ getTrackDetails: vi.fn() }));

const getDetails = vi.mocked(getTrackDetails);

function track(id: string): Track {
  return {
    id,
    title: `Faixa ${id}`,
    preview: `http://cdn/${id}.mp3`,
    artist: { id: 'a', name: 'Artista' },
    album: { id: 'b', title: 'Album', cover: '' },
    rank: 1,
  };
}

interface Deferred {
  promise: Promise<TrackDetails>;
  resolve: (value: TrackDetails) => void;
}

function deferred(): Deferred {
  let resolve!: (value: TrackDetails) => void;
  const promise = new Promise<TrackDetails>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  getDetails.mockReset();
  getDetails.mockImplementation(async (id: string) => ({ year: 2000 + Number(id) }));
});

describe('useTrackDetails', () => {
  it('sem faixas devolve um mapa vazio e nao consulta nada', () => {
    const { result } = renderHook(() => useTrackDetails([]));

    expect(result.current).toEqual({});
    expect(getDetails).not.toHaveBeenCalled();
  });

  it('busca os detalhes de cada faixa e acumula por id', async () => {
    const { result } = renderHook(() => useTrackDetails([track('1'), track('2')]));

    await act(async () => {});

    expect(getDetails).toHaveBeenCalledTimes(2);
    expect(getDetails).toHaveBeenCalledWith('1');
    expect(getDetails).toHaveBeenCalledWith('2');
    expect(result.current).toEqual({ '1': { year: 2001 }, '2': { year: 2002 } });
  });

  it('cada faixa e consultada uma unica vez, mesmo com listas novas e mesmos ids', async () => {
    const { result, rerender } = renderHook(({ tracks }) => useTrackDetails(tracks), {
      initialProps: { tracks: [track('1')] },
    });
    await act(async () => {});

    // Nova identidade de array e de objetos, mesma chave de ids: efeito nao roda.
    rerender({ tracks: [track('1')] });
    // Lista maior: so a faixa nova e consultada.
    rerender({ tracks: [track('1'), track('3')] });
    await act(async () => {});
    // Voltar para a lista anterior nao repete a consulta.
    rerender({ tracks: [track('1')] });
    await act(async () => {});

    expect(getDetails.mock.calls.map(([id]) => id)).toEqual(['1', '3']);
    expect(result.current).toEqual({ '1': { year: 2001 }, '3': { year: 2003 } });
  });

  it('guarda tambem o resultado vazio (falha silenciosa do servico)', async () => {
    getDetails.mockResolvedValue({});
    const { result } = renderHook(() => useTrackDetails([track('9')]));

    await act(async () => {});

    expect(result.current).toEqual({ '9': {} });
  });

  it('ignora respostas que chegam depois de desmontar', async () => {
    const pending = deferred();
    getDetails.mockReturnValue(pending.promise);
    const { result, unmount } = renderHook(() => useTrackDetails([track('1')]));

    unmount();
    await act(async () => {
      pending.resolve({ year: 1999 });
      await pending.promise;
    });

    expect(getDetails).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({});
  });

  it('preserva resultados anteriores ao receber novos (merge funcional)', async () => {
    const first = deferred();
    const second = deferred();
    getDetails.mockImplementation((id: string) => (id === '1' ? first.promise : second.promise));
    const { result } = renderHook(() => useTrackDetails([track('1'), track('2')]));

    await act(async () => {
      second.resolve({ year: 2002 });
      await second.promise;
    });
    expect(result.current).toEqual({ '2': { year: 2002 } });

    await act(async () => {
      first.resolve({ year: 2001 });
      await first.promise;
    });
    expect(result.current).toEqual({ '1': { year: 2001 }, '2': { year: 2002 } });
  });
});
