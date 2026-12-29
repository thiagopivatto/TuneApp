import { act, fireEvent, screen } from '@testing-library/react';
import TypeSearch from '../../../src/components/home/TypeSearch';
import { translations } from '../../../src/i18n/translations';
import type { Source } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';
import { artist, defer, musicMock, playlist, resetMusicMock } from '../../helpers/s4-music';

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());

const pt = translations.pt;

interface Options {
  selected?: Source | null;
  excludeArtists?: boolean;
  resetToken?: number;
  large?: boolean;
}

function setup(options: Options = {}) {
  const onSelect = vi.fn();
  const onActive = vi.fn();
  const view = renderWithProviders(
    <TypeSearch
      selected={options.selected ?? null}
      onSelect={onSelect}
      onActive={onActive}
      excludeArtists={options.excludeArtists}
      resetToken={options.resetToken}
      large={options.large}
    />
  );
  const input = screen.getByRole('textbox', {
    name: options.excludeArtists ? pt.pickSearchNoArtist : pt.pickSearchAll,
  }) as HTMLInputElement;
  return { onSelect, onActive, input, ...view };
}

async function type(input: HTMLInputElement, value: string) {
  fireEvent.change(input, { target: { value } });
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
});

describe('TypeSearch', () => {
  it('comeca ocioso com o placeholder da busca unica', () => {
    const { input, onActive } = setup();
    expect(input).toHaveAttribute('placeholder', pt.pickSearchAll);
    expect(screen.queryByRole('status')).toBeNull();
    expect(musicMock.searchArtists).not.toHaveBeenCalled();
    expect(onActive).toHaveBeenCalledWith(false);
  });

  it('o campo grande usa a classe de destaque', () => {
    const { input } = setup({ large: true });
    expect(input.className).toContain('!min-h-[3.5rem]');
    expect(input.className).toContain('rounded-2xl');
    expect(input.className).toContain('!pl-11');
  });

  it('no modo artista o placeholder nao menciona artistas e a busca nao chama searchArtists', async () => {
    const { input } = setup({ excludeArtists: true });
    expect(input).toHaveAttribute('placeholder', pt.pickSearchNoArtist);
    await type(input, 'zzzzqqq');
    expect(musicMock.searchArtists).not.toHaveBeenCalled();
    expect(musicMock.searchPlaylists).toHaveBeenCalledWith('zzzzqqq');
  });

  it('mostra o carregamento enquanto a rede ainda nao respondeu e nao ha genero', async () => {
    const artists = defer<Source[]>();
    const playlists = defer<Source[]>();
    musicMock.searchArtists.mockReturnValueOnce(artists.promise);
    musicMock.searchPlaylists.mockReturnValueOnce(playlists.promise);
    const { input, onActive } = setup();
    fireEvent.change(input, { target: { value: 'zzzzqqq' } });
    expect(onActive).toHaveBeenCalledWith(true);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await act(async () => {
      artists.resolve([]);
      playlists.resolve([]);
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText(pt.noResults)).toBeInTheDocument();
  });

  it('generos aparecem na hora, mesmo com a rede ainda pendente', async () => {
    const artists = defer<Source[]>();
    const playlists = defer<Source[]>();
    musicMock.searchArtists.mockReturnValueOnce(artists.promise);
    musicMock.searchPlaylists.mockReturnValueOnce(playlists.promise);
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'metal' } });
    expect(screen.getByRole('button', { name: /Metal/ })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    await act(async () => {
      artists.resolve([artist(1)]);
      playlists.resolve([playlist(1)]);
    });
    expect(screen.getByRole('button', { name: /Artista 1/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Playlist 1/ })).toBeInTheDocument();
  });

  it('busca artistas e playlists com o texto aparado e limita cada lista', async () => {
    musicMock.searchArtists.mockResolvedValueOnce(Array.from({ length: 10 }, (_, i) => artist(i + 1)));
    musicMock.searchPlaylists.mockResolvedValueOnce(Array.from({ length: 10 }, (_, i) => playlist(i + 1)));
    const { input } = setup();
    await type(input, '  zzzzqqq  ');
    expect(musicMock.searchArtists).toHaveBeenCalledWith('zzzzqqq');
    expect(musicMock.searchPlaylists).toHaveBeenCalledWith('zzzzqqq');
    expect(screen.getByRole('button', { name: /Artista 8/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Artista 9/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Playlist 8/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Playlist 9/ })).toBeNull();
  });

  it('limita os generos a 6 resultados', async () => {
    musicMock.searchArtists.mockResolvedValueOnce([]);
    musicMock.searchPlaylists.mockResolvedValueOnce([]);
    const { input } = setup();
    await type(input, 'rock');
    const genreButtons = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-label') !== pt.sourceDetails);
    expect(genreButtons.length).toBeLessThanOrEqual(6);
    expect(screen.getAllByRole('button', { name: /Rock/ }).length).toBeGreaterThan(0);
  });

  it('sem resultados mostra a mensagem existente', async () => {
    musicMock.searchArtists.mockResolvedValueOnce([]);
    musicMock.searchPlaylists.mockResolvedValueOnce([]);
    const { input } = setup();
    await type(input, 'zzzzqqq');
    expect(screen.getByText(pt.noResults)).toBeInTheDocument();
  });

  it('erro nas duas buscas, sem genero, mostra o alerta', async () => {
    musicMock.searchArtists.mockRejectedValueOnce(new Error('a'));
    musicMock.searchPlaylists.mockRejectedValueOnce(new Error('p'));
    const { input } = setup();
    await type(input, 'zzzzqqq');
    expect(screen.getByRole('alert')).toHaveTextContent(pt.searchError);
  });

  it('se so uma busca falhar, ainda mostra o que chegou', async () => {
    musicMock.searchArtists.mockRejectedValueOnce(new Error('a'));
    musicMock.searchPlaylists.mockResolvedValueOnce([playlist(3)]);
    const { input } = setup();
    await type(input, 'zzzzqqq');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Playlist 3/ })).toBeInTheDocument();
  });

  it('se as buscas falharem mas houver genero, mostra o genero', async () => {
    musicMock.searchArtists.mockRejectedValueOnce(new Error('a'));
    musicMock.searchPlaylists.mockRejectedValueOnce(new Error('p'));
    const { input } = setup();
    await type(input, 'punk');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Punk/ })).toBeInTheDocument();
  });

  it('no modo artista, falha so da playlist sem genero mostra o erro', async () => {
    musicMock.searchPlaylists.mockRejectedValueOnce(new Error('p'));
    const { input } = setup({ excludeArtists: true });
    await type(input, 'zzzzqqq');
    expect(screen.getByRole('alert')).toHaveTextContent(pt.searchError);
  });

  it('no modo artista, falha da playlist com genero ainda mostra o genero', async () => {
    musicMock.searchPlaylists.mockRejectedValueOnce(new Error('p'));
    const { input } = setup({ excludeArtists: true });
    await type(input, 'punk');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Punk/ })).toBeInTheDocument();
  });

  it('seleciona o resultado tocado', async () => {
    const { input, onSelect } = setup();
    await type(input, 'zzzzqqq');
    fireEvent.click(screen.getByRole('button', { name: /Artista 1/ }));
    expect(onSelect).toHaveBeenCalledWith(artist(1));
  });

  it('limpar o campo volta ao estado ocioso e ignora a busca pendente', async () => {
    const artists = defer<Source[]>();
    const playlists = defer<Source[]>();
    musicMock.searchArtists.mockReturnValueOnce(artists.promise);
    musicMock.searchPlaylists.mockReturnValueOnce(playlists.promise);
    const { input, onActive } = setup();
    fireEvent.change(input, { target: { value: 'zzzzqqq' } });
    fireEvent.change(input, { target: { value: '   ' } });
    expect(onActive).toHaveBeenLastCalledWith(false);
    await act(async () => {
      artists.resolve([artist(1)]);
      playlists.resolve([playlist(1)]);
    });
    expect(screen.queryByRole('button', { name: /Artista 1/ })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignora a resposta de uma busca antiga que chega depois da nova', async () => {
    const firstArtists = defer<Source[]>();
    const firstPlaylists = defer<Source[]>();
    const secondArtists = defer<Source[]>();
    const secondPlaylists = defer<Source[]>();
    musicMock.searchArtists.mockReturnValueOnce(firstArtists.promise).mockReturnValueOnce(secondArtists.promise);
    musicMock.searchPlaylists.mockReturnValueOnce(firstPlaylists.promise).mockReturnValueOnce(secondPlaylists.promise);
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'ummm' } });
    fireEvent.change(input, { target: { value: 'doiss' } });
    await act(async () => {
      secondArtists.resolve([artist(9)]);
      secondPlaylists.resolve([]);
    });
    await act(async () => {
      firstArtists.resolve([artist(8)]);
      firstPlaylists.resolve([playlist(8)]);
    });
    expect(screen.getByRole('button', { name: /Artista 9/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Artista 8/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Playlist 8/ })).toBeNull();
  });

  it('ignora o erro de uma busca antiga', async () => {
    const firstArtists = defer<Source[]>();
    const firstPlaylists = defer<Source[]>();
    musicMock.searchArtists.mockReturnValueOnce(firstArtists.promise).mockResolvedValueOnce([artist(9)]);
    musicMock.searchPlaylists.mockReturnValueOnce(firstPlaylists.promise).mockResolvedValueOnce([]);
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'ummm' } });
    await type(input, 'doiss');
    expect(screen.getByRole('button', { name: /Artista 9/ })).toBeInTheDocument();
    await act(async () => {
      firstArtists.reject(new Error('velho'));
      firstPlaylists.reject(new Error('velho'));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Artista 9/ })).toBeInTheDocument();
  });

  it('resetToken limpa o campo, os resultados e avisa que a busca saiu', async () => {
    const onSelect = vi.fn();
    const onActive = vi.fn();
    const { rerender } = renderWithProviders(
      <TypeSearch selected={null} onSelect={onSelect} onActive={onActive} resetToken={0} />
    );
    const input = screen.getByRole('textbox', { name: pt.pickSearchAll }) as HTMLInputElement;
    await type(input, 'zzzzqqq');
    expect(screen.getByRole('button', { name: /Artista 1/ })).toBeInTheDocument();
    rerender(<TypeSearch selected={null} onSelect={onSelect} onActive={onActive} resetToken={1} />);
    expect(screen.getByRole('textbox', { name: pt.pickSearchAll })).toHaveValue('');
    expect(screen.queryByRole('button', { name: /Artista 1/ })).toBeNull();
    expect(onActive).toHaveBeenLastCalledWith(false);
  });

  it('marca o resultado ja selecionado', async () => {
    const { input } = setup({ selected: artist(1) });
    await type(input, 'zzzzqqq');
    expect(screen.getByRole('button', { name: /Artista 1/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
