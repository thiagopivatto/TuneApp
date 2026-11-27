import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SourcePicker from '../../../src/components/home/SourcePicker';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { translations } from '../../../src/i18n/translations';
import { addRecent } from '../../../src/storage/progress';
import type { Source } from '../../../src/types/game';
import { makeSource, makeTaste, setAuth } from '../../helpers/g9-auth';

const pt = translations.pt;

const music = vi.hoisted(() => ({
  getGenres: vi.fn(),
  getTrendingArtists: vi.fn(),
}));

vi.mock('../../../src/services/music', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/services/music')>();
  return { ...original, getGenres: music.getGenres, getTrendingArtists: music.getTrendingArtists };
});

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

vi.mock('../../../src/components/Search', () => ({
  default: ({
    onSelect,
    includePlaylist,
  }: {
    onSelect: (source: Source) => void;
    includePlaylist?: boolean;
  }) => (
    <div data-testid="search-stub" data-include-playlist={String(Boolean(includePlaylist))}>
      <button type="button" onClick={() => onSelect({ id: '77', type: 'playlist', name: 'Playlist Achada' })}>
        escolher-busca
      </button>
    </div>
  ),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderPicker(selected: Source | null = null) {
  localStorage.setItem('language', 'pt');
  const onSelect = vi.fn();
  const ui = (sel: Source | null) => (
    <LanguageProvider>
      <SourcePicker selected={sel} onSelect={onSelect} />
    </LanguageProvider>
  );
  const view = render(ui(selected));
  return { onSelect, rerenderWith: (sel: Source | null) => view.rerender(ui(sel)) };
}

const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(name) });
const tile = (name: string | RegExp) => screen.getByRole('button', { name: typeof name === 'string' ? new RegExp(name) : name });

beforeEach(() => {
  // Container "grande" para que o PagedGrid mostre todos os itens sem paginar.
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 900 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 900 });
  setAuth();
  music.getGenres.mockReset();
  music.getTrendingArtists.mockReset();
});

afterEach(() => {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight;
});

describe('SourcePicker', () => {
  describe('abas e aba Buscar', () => {
    it('renderiza as 7 abas na ordem esperada com a aba Buscar ativa por padrão', () => {
      renderPicker();
      const tabs = screen.getAllByRole('tab');
      expect(tabs.map((t) => t.textContent?.replace(/^\S+\s/, ''))).toEqual([
        pt.tabSearch,
        pt.tabMusicDna,
        pt.tabGenres,
        pt.tabDecades,
        pt.tabTrending,
        pt.tabRandom,
        pt.tabRecent,
      ]);
      expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual([
        'true', 'false', 'false', 'false', 'false', 'false', 'false',
      ]);
    });

    it('mostra o componente de busca (com playlists) e a dica', () => {
      renderPicker();
      expect(screen.getByTestId('search-stub')).toHaveAttribute('data-include-playlist', 'true');
      expect(screen.getByText(pt.searchHint)).toBeInTheDocument();
    });

    it('repassa a seleção feita na busca para onSelect', async () => {
      const user = userEvent.setup();
      const { onSelect } = renderPicker();
      await user.click(screen.getByText('escolher-busca'));
      expect(onSelect).toHaveBeenCalledWith({ id: '77', type: 'playlist', name: 'Playlist Achada' });
    });

    it('trocar de aba atualiza aria-selected e remove a busca', async () => {
      const user = userEvent.setup();
      renderPicker();
      await user.click(tab(pt.tabDecades));
      expect(tab(pt.tabDecades)).toHaveAttribute('aria-selected', 'true');
      expect(tab(pt.tabSearch)).toHaveAttribute('aria-selected', 'false');
      expect(screen.queryByTestId('search-stub')).toBeNull();
    });
  });

  describe('barra de seleção', () => {
    it('sem seleção mostra o placeholder "escolha a música primeiro"', () => {
      renderPicker();
      expect(screen.getByText(pt.pickSourceFirst)).toBeInTheDocument();
      expect(screen.queryByText(pt.selectedSource)).toBeNull();
    });

    it('com seleção com imagem mostra a capa e o nome', () => {
      renderPicker(makeSource({ name: 'Banda X', image: 'http://img/x.jpg' }));
      expect(screen.getByText(pt.selectedSource)).toBeInTheDocument();
      expect(screen.getByText('Banda X')).toBeInTheDocument();
      expect(document.querySelector('img[src="http://img/x.jpg"]')).not.toBeNull();
      expect(screen.queryByText(pt.pickSourceFirst)).toBeNull();
    });

    it('com seleção sem imagem usa o emoji da fonte', () => {
      renderPicker(makeSource({ type: 'random', id: 'random', name: 'Surpresa', emoji: '🦄' }));
      expect(screen.getByText('🦄')).toBeInTheDocument();
      expect(document.querySelector('img')).toBeNull();
    });

    it('com seleção sem imagem e sem emoji usa a nota ♪', () => {
      renderPicker(makeSource({ name: 'Sem Foto' }));
      expect(screen.getByText('♪')).toBeInTheDocument();
    });

    it('atualiza a barra quando a seleção externa muda', () => {
      const { rerenderWith } = renderPicker();
      rerenderWith(makeSource({ name: 'Nova' }));
      expect(screen.getByText('Nova')).toBeInTheDocument();
    });
  });

  describe('aba DNA Musical', () => {
    it('sem favoritos mostra a mensagem vazia', async () => {
      const user = userEvent.setup();
      renderPicker();
      await user.click(tab(pt.tabMusicDna));
      expect(screen.getByText(pt.noFavoritesYet)).toBeInTheDocument();
    });

    it('com favoritos lista artistas e gêneros e seleciona ao clicar', async () => {
      const user = userEvent.setup();
      setAuth({
        taste: makeTaste({
          favoriteArtists: [makeSource({ id: '1', type: 'artist', name: 'Artista Fav', image: 'http://img/a.jpg' })],
          favoriteGenres: [makeSource({ id: '9', type: 'genre', name: 'Rock Fav', emoji: '🎸' })],
        }),
      });
      const { onSelect } = renderPicker();
      await user.click(tab(pt.tabMusicDna));

      expect(screen.queryByText(pt.noFavoritesYet)).toBeNull();
      const artist = tile('Artista Fav');
      const genre = tile('Rock Fav');
      expect(within(artist).getByText(pt.selectedArtist)).toBeInTheDocument();
      expect(within(genre).getByText(pt.tabGenres)).toBeInTheDocument();
      expect(artist.querySelector('img')).toHaveAttribute('src', 'http://img/a.jpg');
      expect(within(genre).getByText('🎸')).toBeInTheDocument();

      await user.click(genre);
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: '9', type: 'genre', name: 'Rock Fav' }));
    });

    it('só gêneros favoritos também contam como DNA preenchido', async () => {
      const user = userEvent.setup();
      setAuth({ taste: makeTaste({ favoriteGenres: [makeSource({ id: '3', type: 'genre', name: 'Jazz' })] }) });
      renderPicker();
      await user.click(tab(pt.tabMusicDna));
      expect(tile('Jazz')).toBeInTheDocument();
      // Sem emoji nem imagem: usa o ♪
      expect(within(tile('Jazz')).getByText('♪')).toBeInTheDocument();
    });
  });

  describe('aba Gêneros', () => {
    const genres: Source[] = [
      { id: '132', type: 'genre', name: 'Pop', image: 'http://img/pop.jpg' },
      { id: '152', type: 'genre', name: 'Rock' },
    ];

    it('mostra o carregamento e depois a grade de gêneros', async () => {
      const user = userEvent.setup();
      const pending = deferred<Source[]>();
      music.getGenres.mockReturnValue(pending.promise);
      const { onSelect } = renderPicker();
      await user.click(tab(pt.tabGenres));

      expect(screen.getByText('🎵')).toBeInTheDocument();
      expect(screen.queryByText(pt.searchError)).toBeNull();

      await act(async () => pending.resolve(genres));
      expect(screen.queryByText('🎵')).toBeNull();
      expect(tile('Pop')).toBeInTheDocument();
      await user.click(tile('Rock'));
      expect(onSelect).toHaveBeenCalledWith(genres[1]);
    });

    it('mostra erro quando a requisição falha e tenta de novo ao reabrir a aba', async () => {
      const user = userEvent.setup();
      music.getGenres.mockRejectedValueOnce(new Error('falha')).mockResolvedValueOnce(genres);
      renderPicker();
      await user.click(tab(pt.tabGenres));
      expect(await screen.findByText(pt.searchError)).toBeInTheDocument();

      await user.click(tab(pt.tabDecades));
      await user.click(tab(pt.tabGenres));
      expect(await screen.findByText('Pop')).toBeInTheDocument();
      expect(screen.queryByText(pt.searchError)).toBeNull();
      expect(music.getGenres).toHaveBeenCalledTimes(2);
    });

    it('guarda a lista em cache: voltar à aba não busca novamente', async () => {
      const user = userEvent.setup();
      music.getGenres.mockResolvedValue(genres);
      renderPicker();
      await user.click(tab(pt.tabGenres));
      expect(await screen.findByText('Pop')).toBeInTheDocument();
      await user.click(tab(pt.tabRandom));
      await user.click(tab(pt.tabGenres));
      expect(screen.getByText('Pop')).toBeInTheDocument();
      expect(music.getGenres).toHaveBeenCalledTimes(1);
    });

    it('descarta a resposta tardia se o usuário saiu da aba (sucesso)', async () => {
      const user = userEvent.setup();
      const pending = deferred<Source[]>();
      music.getGenres.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(genres);
      renderPicker();
      await user.click(tab(pt.tabGenres));
      await user.click(tab(pt.tabDecades));
      await act(async () => pending.resolve([{ id: '1', type: 'genre', name: 'Descartado' }]));

      await user.click(tab(pt.tabGenres));
      // Como a primeira resposta foi descartada, uma nova busca é feita.
      expect(await screen.findByText('Pop')).toBeInTheDocument();
      expect(screen.queryByText('Descartado')).toBeNull();
      expect(music.getGenres).toHaveBeenCalledTimes(2);
    });

    it('descarta o erro tardio se o usuário saiu da aba (falha)', async () => {
      const user = userEvent.setup();
      const pending = deferred<Source[]>();
      music.getGenres.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(genres);
      renderPicker();
      await user.click(tab(pt.tabGenres));
      await user.click(tab(pt.tabDecades));
      await act(async () => pending.reject(new Error('tarde')));

      expect(screen.queryByText(pt.searchError)).toBeNull();
      await user.click(tab(pt.tabGenres));
      expect(await screen.findByText('Pop')).toBeInTheDocument();
    });
  });

  describe('aba Em alta', () => {
    const artists: Source[] = [
      { id: '27', type: 'artist', name: 'Daft Punk', image: 'http://img/dp.jpg' },
      { id: '13', type: 'artist', name: 'Eminem' },
    ];

    it('mostra spinner, depois Top Hits seguido dos artistas em alta', async () => {
      const user = userEvent.setup();
      const pending = deferred<Source[]>();
      music.getTrendingArtists.mockReturnValue(pending.promise);
      const { onSelect } = renderPicker();
      await user.click(tab(pt.tabTrending));
      expect(screen.getByText('🎵')).toBeInTheDocument();

      await act(async () => pending.resolve(artists));
      const buttons = screen.getAllByRole('button', { pressed: false });
      expect(buttons.map((b) => b.querySelector('.font-semibold')?.textContent)).toEqual([
        pt.topHits,
        'Daft Punk',
        'Eminem',
      ]);
      const top = tile(pt.topHits);
      expect(within(top).getByText(pt.topHitsDesc)).toBeInTheDocument();
      expect(within(top).getByText('🔝')).toBeInTheDocument();

      await user.click(top);
      expect(onSelect).toHaveBeenCalledWith({ id: '0', type: 'chart', name: pt.topHits, emoji: '🔝' });
    });

    it('mostra erro quando a requisição falha', async () => {
      const user = userEvent.setup();
      music.getTrendingArtists.mockRejectedValue(new Error('falha'));
      renderPicker();
      await user.click(tab(pt.tabTrending));
      expect(await screen.findByText(pt.searchError)).toBeInTheDocument();
      expect(screen.queryByText(pt.topHits)).toBeNull();
    });

    it('guarda em cache a lista de artistas em alta', async () => {
      const user = userEvent.setup();
      music.getTrendingArtists.mockResolvedValue(artists);
      renderPicker();
      await user.click(tab(pt.tabTrending));
      expect(await screen.findByText('Daft Punk')).toBeInTheDocument();
      await user.click(tab(pt.tabRecent));
      await user.click(tab(pt.tabTrending));
      expect(screen.getByText('Daft Punk')).toBeInTheDocument();
      expect(music.getTrendingArtists).toHaveBeenCalledTimes(1);
    });

    it('descarta resposta tardia (sucesso) ao sair da aba', async () => {
      const user = userEvent.setup();
      const pending = deferred<Source[]>();
      music.getTrendingArtists.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(artists);
      renderPicker();
      await user.click(tab(pt.tabTrending));
      await user.click(tab(pt.tabDecades));
      await act(async () => pending.resolve([{ id: '1', type: 'artist', name: 'Descartado' }]));
      await user.click(tab(pt.tabTrending));
      expect(await screen.findByText('Daft Punk')).toBeInTheDocument();
      expect(screen.queryByText('Descartado')).toBeNull();
      expect(music.getTrendingArtists).toHaveBeenCalledTimes(2);
    });

    it('descarta erro tardio (falha) ao sair da aba', async () => {
      const user = userEvent.setup();
      const pending = deferred<Source[]>();
      music.getTrendingArtists.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(artists);
      renderPicker();
      await user.click(tab(pt.tabTrending));
      await user.click(tab(pt.tabDecades));
      await act(async () => pending.reject(new Error('tarde')));
      expect(screen.queryByText(pt.searchError)).toBeNull();
      await user.click(tab(pt.tabTrending));
      expect(await screen.findByText('Daft Punk')).toBeInTheDocument();
    });
  });

  describe('aba Décadas', () => {
    it('lista as 4 décadas com emoji e seleciona ao clicar', async () => {
      const user = userEvent.setup();
      const { onSelect } = renderPicker();
      await user.click(tab(pt.tabDecades));

      for (const [emoji, name] of [
        ['🕺', pt.decade_80],
        ['📼', pt.decade_90],
        ['💿', pt.decade_00],
        ['📱', pt.decade_10],
      ] as const) {
        const t = tile(name);
        expect(within(t).getByText(emoji)).toBeInTheDocument();
        // Décadas não têm subtítulo
        expect(t.querySelectorAll('.text-xs')).toHaveLength(0);
      }

      await user.click(tile(pt.decade_90));
      expect(onSelect).toHaveBeenCalledWith({ id: '90', type: 'decade', name: pt.decade_90, emoji: '📼' });
    });
  });

  describe('aba Surpreenda-me', () => {
    it('mostra o cartão de surpresa e seleciona a fonte aleatória', async () => {
      const user = userEvent.setup();
      const { onSelect } = renderPicker();
      await user.click(tab(pt.tabRandom));

      const card = tile(pt.surprise);
      expect(within(card).getByText(pt.surpriseDesc)).toBeInTheDocument();
      expect(within(card).getByText('🎲')).toBeInTheDocument();
      await user.click(card);
      expect(onSelect).toHaveBeenCalledWith({ id: 'random', type: 'random', name: pt.surprise, emoji: '🎲' });
    });
  });

  describe('aba Recentes', () => {
    it('sem histórico mostra a mensagem vazia', async () => {
      const user = userEvent.setup();
      renderPicker();
      await user.click(tab(pt.tabRecent));
      expect(screen.getByText(pt.noRecents)).toBeInTheDocument();
    });

    it('lista as fontes recentes persistidas (mais recente primeiro) com subtítulos por tipo', async () => {
      const user = userEvent.setup();
      addRecent({ id: '1', type: 'artist', name: 'Recente Artista' });
      addRecent({ id: '2', type: 'playlist', name: 'Recente Playlist' });
      const { onSelect } = renderPicker();
      await user.click(tab(pt.tabRecent));

      const names = screen
        .getAllByRole('button', { pressed: false })
        .map((b) => b.querySelector('.font-semibold')?.textContent);
      expect(names).toEqual(['Recente Playlist', 'Recente Artista']);
      expect(within(tile('Recente Playlist')).getByText(pt.selectedPlaylist)).toBeInTheDocument();
      expect(within(tile('Recente Artista')).getByText(pt.selectedArtist)).toBeInTheDocument();

      await user.click(tile('Recente Artista'));
      expect(onSelect).toHaveBeenCalledWith({ id: '1', type: 'artist', name: 'Recente Artista' });
    });

    it('recarrega os recentes do storage ao entrar novamente na aba', async () => {
      const user = userEvent.setup();
      renderPicker();
      await user.click(tab(pt.tabRecent));
      expect(screen.getByText(pt.noRecents)).toBeInTheDocument();
      await user.click(tab(pt.tabDecades));
      addRecent({ id: '5', type: 'genre', name: 'Novo Recente' });
      await user.click(tab(pt.tabRecent));
      expect(tile('Novo Recente')).toBeInTheDocument();
    });
  });

  describe('estado ativo dos cartões', () => {
    it('marca como pressionado apenas a fonte com mesmo tipo e id da seleção', async () => {
      const user = userEvent.setup();
      renderPicker({ id: '80', type: 'decade', name: pt.decade_80 });
      await user.click(tab(pt.tabDecades));
      expect(tile(pt.decade_80)).toHaveAttribute('aria-pressed', 'true');
      expect(tile(pt.decade_90)).toHaveAttribute('aria-pressed', 'false');
    });

    it('mesmo id com tipo diferente não é considerado ativo', async () => {
      const user = userEvent.setup();
      renderPicker({ id: '80', type: 'genre', name: 'Outro 80' });
      await user.click(tab(pt.tabDecades));
      expect(tile(pt.decade_80)).toHaveAttribute('aria-pressed', 'false');
    });
  });
});
