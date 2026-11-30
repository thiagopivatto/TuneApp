import { act, fireEvent, screen } from '@testing-library/react';
import SearchPanel from '../../../src/components/home/SearchPanel';
import { translations } from '../../../src/i18n/translations';
import type { Source } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';
import { artist, defer } from '../../helpers/s4-music';

const pt = translations.pt;

const search = vi.fn<(query: string) => Promise<Source[]>>();

function setup(selected: Source | null = null) {
  const onSelect = vi.fn();
  const { unmount } = renderWithProviders(
    <SearchPanel search={search} placeholder="Buscar" selected={selected} onSelect={onSelect} />
  );
  const input = screen.getByRole('textbox', { name: 'Buscar' }) as HTMLInputElement;
  return { onSelect, input, unmount };
}

/** Digita e deixa a busca, que começa na hora, resolver. */
async function type(input: HTMLInputElement, value: string) {
  fireEvent.change(input, { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  vi.useFakeTimers();
  search.mockReset().mockResolvedValue([artist(1), artist(2)]);
});

describe('SearchPanel', () => {
  it('comeca ocioso: campo com placeholder e dica para digitar, sem buscar', () => {
    const { input } = setup();
    expect(input).toHaveAttribute('placeholder', 'Buscar');
    expect(screen.getByText(pt.pickSearchIdle)).toBeInTheDocument();
    expect(search).not.toHaveBeenCalled();
  });

  it('busca na hora, com o texto aparado, e mostra os resultados', async () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: ' ab ' } });
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('ab');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(input.value).toBe(' ab ');
    expect(screen.getByRole('button', { name: /Artista 1/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Artista 2/ })).toBeInTheDocument();
  });

  it('cada letra busca na hora e fica o resultado da ultima', async () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ab' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(search).toHaveBeenCalledTimes(2);
    expect(search).toHaveBeenLastCalledWith('ab');
  });

  it('mostra o carregamento enquanto a busca esta pendente', async () => {
    const pending = defer<Source[]>();
    search.mockReturnValueOnce(pending.promise);
    const { input } = setup();
    await type(input, 'rock');
    expect(screen.getByRole('status')).toBeInTheDocument();
    await act(async () => {
      pending.resolve([artist(3)]);
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: /Artista 3/ })).toBeInTheDocument();
  });

  it('sem resultados mostra a mensagem existente', async () => {
    search.mockResolvedValueOnce([]);
    const { input } = setup();
    await type(input, 'zzz');
    expect(screen.getByText(pt.noResults)).toBeInTheDocument();
  });

  it('erro na busca mostra a mensagem de erro', async () => {
    search.mockRejectedValueOnce(new Error('SEARCH_FAILED'));
    const { input } = setup();
    await type(input, 'x');
    expect(screen.getByRole('alert')).toHaveTextContent(pt.searchError);
  });

  it('limpar o campo cancela a busca pendente e volta ao estado ocioso', async () => {
    const { input } = setup();
    await type(input, 'abc');
    expect(screen.getByRole('button', { name: /Artista 1/ })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'abcd' } });
    fireEvent.change(input, { target: { value: '   ' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(search).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /Artista 1/ })).toBeNull();
    expect(screen.getByText(pt.pickSearchIdle)).toBeInTheDocument();
  });

  it('ignora a resposta de uma busca antiga que chega depois da nova', async () => {
    const first = defer<Source[]>();
    const second = defer<Source[]>();
    search.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { input } = setup();
    await type(input, 'um');
    await type(input, 'dois');
    await act(async () => {
      second.resolve([artist(9)]);
    });
    await act(async () => {
      first.resolve([artist(8)]);
    });
    expect(screen.getByRole('button', { name: /Artista 9/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Artista 8/ })).toBeNull();
  });

  it('ignora o erro de uma busca antiga', async () => {
    const first = defer<Source[]>();
    const second = defer<Source[]>();
    search.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { input } = setup();
    await type(input, 'um');
    await type(input, 'dois');
    await act(async () => {
      second.resolve([artist(9)]);
    });
    await act(async () => {
      first.reject(new Error('velho'));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Artista 9/ })).toBeInTheDocument();
  });

  it('seleciona o resultado tocado e destaca o selecionado', async () => {
    const { input, onSelect } = setup(artist(2));
    await type(input, 'ab');
    expect(screen.getByRole('button', { name: /Artista 2/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Artista 1/ }));
    expect(onSelect).toHaveBeenCalledWith(artist(1));
  });

  it('desmontar ignora a resposta que chega depois', async () => {
    const pending = defer<Source[]>();
    search.mockReturnValueOnce(pending.promise);
    const { input, unmount } = setup();
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(search).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {
      pending.resolve([artist(1)]);
    });
    expect(screen.queryByRole('button', { name: /Artista 1/ })).toBeNull();
  });
});
