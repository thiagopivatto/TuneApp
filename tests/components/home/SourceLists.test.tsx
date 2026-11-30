import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  DnaPanel,
  GenresPanel,
  RandomPanel,
  RecentsPanel,
  SuggestionsPanel,
  TrendingPanel,
  resetTrendingCache,
} from '../../../src/components/home/SourceLists';
import { translations } from '../../../src/i18n/translations';
import type { Source } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';
import { makeSource, makeTaste } from '../../helpers/g9-auth';
import { artist, musicMock, playlist, resetMusicMock } from '../../helpers/s4-music';

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());

const pt = translations.pt;

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
  resetTrendingCache();
});

describe('GenresPanel', () => {
  it('abre uma familia e seleciona o subgenero', async () => {
    const onSelect = vi.fn();
    renderWithProviders(<GenresPanel selected={null} onSelect={onSelect} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Rock' }));
    await userEvent.setup().click(screen.getByRole('button', { name: /Metal/ }));
    expect(onSelect).toHaveBeenCalledWith({ id: 'metal', type: 'genre', name: 'Metal', emoji: '🤘' });
  });

  it('a busca fica so nos generos', async () => {
    renderWithProviders(<GenresPanel selected={null} onSelect={vi.fn()} />);
    await userEvent.setup().type(screen.getByRole('textbox', { name: pt.pickSearchGenre }), 'punk');
    expect(screen.getByRole('button', { name: /Punk/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pop' })).toBeNull();
  });
});

describe('SuggestionsPanel', () => {
  it('mostra atalhos e as partidas recentes, sem decadas', () => {
    localStorage.setItem(
      'tuneapp.progress.v1',
      JSON.stringify({ recents: [{ id: '80', type: 'decade', name: 'Anos 80', emoji: '🕺' }, artist(4)] })
    );
    renderWithProviders(<SuggestionsPanel selected={null} onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^Rock/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Artista 4/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Anos 80/ })).toBeNull();
  });
});

describe('TrendingPanel', () => {
  it('mostra Top Hits, artistas e playlists em alta', async () => {
    const onSelect = vi.fn();
    renderWithProviders(<TrendingPanel selected={null} onSelect={onSelect} />);
    expect(await screen.findByRole('button', { name: new RegExp(pt.topHits) })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: pt.pickTrendingArtists })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: pt.pickTrendingPlaylists })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Artista 7/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Playlist 8/ })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: new RegExp(pt.topHits) }));
    expect(onSelect).toHaveBeenCalledWith({ id: '0', type: 'chart', name: pt.topHits, emoji: '🔝' });
  });

  it('se so os artistas falharem, mostra Top Hits e playlists', async () => {
    musicMock.getTrendingArtists.mockRejectedValueOnce(new Error('x'));
    renderWithProviders(<TrendingPanel selected={null} onSelect={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Playlist 8/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: pt.pickTrendingArtists })).toBeNull();
  });

  it('se so as playlists falharem, mostra Top Hits e artistas', async () => {
    musicMock.getTrendingPlaylists.mockRejectedValueOnce(new Error('x'));
    renderWithProviders(<TrendingPanel selected={null} onSelect={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Artista 7/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: pt.pickTrendingPlaylists })).toBeNull();
  });

  it('se as duas listas falharem, mostra o erro', async () => {
    musicMock.getTrendingArtists.mockRejectedValueOnce(new Error('x'));
    musicMock.getTrendingPlaylists.mockRejectedValueOnce(new Error('y'));
    renderWithProviders(<TrendingPanel selected={null} onSelect={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(pt.searchError);
  });
});

describe('DnaPanel', () => {
  it('sem favoritos mostra a dica e o botao que abre o perfil', async () => {
    const onOpenProfile = vi.fn();
    renderWithProviders(
      <DnaPanel taste={makeTaste()} selected={null} onSelect={vi.fn()} onOpenProfile={onOpenProfile} />
    );
    expect(screen.getByText(pt.pickDnaEmptyTitle)).toBeInTheDocument();
    expect(screen.getByText(pt.pickDnaEmptyHint)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: pt.customizeMusicDnaBtn }));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it('com favoritos mostra o "Mix do meu DNA" seguido de artistas e generos', async () => {
    const onSelect = vi.fn();
    const taste = makeTaste({
      favoriteArtists: [makeSource({ id: '5', name: 'Fav Artista' })],
      favoriteGenres: [makeSource({ id: '9', type: 'genre', name: 'Fav Genero' })],
    });
    renderWithProviders(<DnaPanel taste={taste} selected={null} onSelect={onSelect} onOpenProfile={vi.fn()} />);
    const names = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-label') !== pt.sourceDetails)
      .map((button) => button.textContent);
    expect(names).toHaveLength(3);
    expect(names[0]).toContain(pt.pickDnaMix);
    expect(names[1]).toContain('Fav Artista');
    expect(names[2]).toContain('Fav Genero');
    await userEvent.setup().click(screen.getByRole('button', { name: new RegExp(pt.pickDnaMix) }));
    expect(onSelect).toHaveBeenCalledWith({ id: 'mix', type: 'dna', name: pt.pickDnaMix, emoji: '💜' });
  });
});

describe('RecentsPanel', () => {
  it('sem historico mostra a mensagem existente', () => {
    renderWithProviders(<RecentsPanel selected={null} onSelect={vi.fn()} />);
    expect(screen.getByText(pt.noRecents)).toBeInTheDocument();
  });

  it('lista as fontes recentes e permite selecionar', async () => {
    const recent: Source[] = [artist(4), playlist(5)];
    localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ recents: recent }));
    const onSelect = vi.fn();
    renderWithProviders(<RecentsPanel selected={null} onSelect={onSelect} />);
    expect(screen.queryByText(pt.noRecents)).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: /Playlist 5/ }));
    expect(onSelect).toHaveBeenCalledWith(playlist(5));
  });
});

describe('RandomPanel', () => {
  it('um botao grande "Surpreenda-me" inicia direto com a fonte aleatoria', async () => {
    const onStart = vi.fn();
    renderWithProviders(<RandomPanel disabled={false} onStart={onStart} />);
    expect(screen.getByText(pt.surpriseDesc)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: pt.surprise }));
    expect(onStart).toHaveBeenCalledWith({ id: 'random', type: 'random', name: pt.surprise, emoji: '🎲' });
  });

  it('desabilitado enquanto carrega', () => {
    renderWithProviders(<RandomPanel disabled onStart={vi.fn()} />);
    expect(screen.getByRole('button', { name: pt.surprise })).toBeDisabled();
  });
});
