import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MusicPicker from '../../../src/components/home/MusicPicker';
import type { StoredPrefs } from '../../../src/components/home/prefs';
import { translations } from '../../../src/i18n/translations';
import type { MusicTaste } from '../../../src/types/online';
import { renderWithProviders } from '../../helpers/g8-render';
import { makeSource, makeTaste } from '../../helpers/g9-auth';
import { artist, genre, musicMock, playlist, resetMusicMock } from '../../helpers/s4-music';

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());

const pt = translations.pt;

const basePrefs: StoredPrefs = {
  arena: 'local',
  onlineQueue: 'duel_1v1',
  onlineTab: 'ranked',
  casualMaxPlayers: 4,
  rankedMode: 'classic',
  regions: ['SA'],
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 10,
  marathonSeconds: 90,
  multiplayer: 'solo',
  names: ['', ''],
  powerUps: false,
  hideCover: false,
  choices: 4,
  snippetStart: 'start',
  rankedPlaylist: 'duel_1v1',
  settingsV: 4,
};

interface Options {
  prefs?: Partial<StoredPrefs>;
  taste?: MusicTaste;
  isLoading?: boolean;
  room?: boolean;
  initialSource?: ReturnType<typeof artist> | ReturnType<typeof genre> | null;
  embedded?: boolean;
  deferConfirm?: boolean;
  collapsed?: boolean;
  searchLarge?: boolean;
  onSourceChange?: (source: ReturnType<typeof artist> | ReturnType<typeof genre> | null) => void;
}

function pickerProps(options: Options, handlers: {
  onBack: ReturnType<typeof vi.fn>;
  onConfirm: ReturnType<typeof vi.fn>;
  onPrefsChange: ReturnType<typeof vi.fn>;
  onOpenProfile: ReturnType<typeof vi.fn>;
  onSourceChange: ReturnType<typeof vi.fn>;
}) {
  return (
    <MusicPicker
      prefs={{ ...basePrefs, ...options.prefs }}
      onPrefsChange={handlers.onPrefsChange}
      taste={options.taste ?? makeTaste()}
      isLoading={options.isLoading ?? false}
      room={options.room}
      initialSource={options.initialSource}
      embedded={options.embedded}
      deferConfirm={options.deferConfirm}
      collapsed={options.collapsed}
      searchLarge={options.searchLarge}
      onSourceChange={options.onSourceChange ?? handlers.onSourceChange}
      onBack={handlers.onBack}
      onConfirm={handlers.onConfirm}
      onOpenProfile={handlers.onOpenProfile}
    />
  );
}

function setup(options: Options = {}) {
  const onBack = vi.fn();
  const onConfirm = vi.fn();
  const onPrefsChange = vi.fn();
  const onOpenProfile = vi.fn();
  const onSourceChange = vi.fn();
  const handlers = { onBack, onConfirm, onPrefsChange, onOpenProfile, onSourceChange };
  const view = renderWithProviders(pickerProps(options, handlers));
  return {
    ...handlers,
    user: userEvent.setup(),
    rerender: (next: Options = {}) => view.rerender(pickerProps({ ...options, ...next }, handlers)),
  };
}

const category = (label: string) => screen.getByRole('button', { name: new RegExp(label) });
const playButton = () => screen.getByRole('button', { name: new RegExp(`${pt.pickPlay}|${pt.pickUseForRoom}`) });

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
});

describe('MusicPicker', () => {
  describe('categorias', () => {
    it('mostra as 8 categorias, sem barra inferior e com o titulo da etapa', () => {
      setup();
      expect(screen.getByRole('heading', { level: 1, name: pt.stepSource })).toBeInTheDocument();
      for (const label of [
        pt.selectedArtist,
        pt.tabGenres,
        pt.selectedPlaylist,
        pt.tabMusicDna,
        pt.tabSuggestions,
        pt.tabTrending,
        pt.tabRecent,
        pt.tabRandom,
      ]) {
        expect(category(label)).toBeInTheDocument();
      }
      expect(screen.queryByRole('button', { name: pt.pickAdjust })).toBeNull();
    });

    it('Descobrir tem Trilhas (filmes, series, jogos) e Origem tem Idiomas ao lado de decadas e paises', async () => {
      const { user, onConfirm } = setup({ prefs: {} });
      expect(screen.getByText(pt.groupWorld)).toBeInTheDocument();
      expect(pt.groupWorld).toBe('Origem');
      expect(category(pt.tabDecades)).toBeInTheDocument();
      expect(category(pt.tabCountries)).toBeInTheDocument();

      await user.click(category(pt.tabSoundtracks));
      for (const label of [pt.screenMovie, pt.screenSeries, pt.screenGame]) {
        expect(screen.getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
      }
      await user.click(screen.getByRole('button', { name: new RegExp(pt.screenSeries) }));
      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 'screen:series', type: 'genre', name: pt.screenSeries }));

      await user.click(category(pt.tabLanguages));
      await user.click(screen.getByRole('button', { name: /Portugu/ }));
      await user.click(playButton());
      expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'lang:pt', type: 'genre' }));
    });

    it('no modo artista nao da para escolher um artista', () => {
      setup({ prefs: { mode: 'artist' } });
      expect(screen.queryByRole('button', { name: new RegExp(pt.selectedArtist) })).toBeNull();
      expect(screen.getByRole('textbox', { name: pt.pickSearchNoArtist })).toBeInTheDocument();
      expect(category(pt.tabGenres)).toBeInTheDocument();
      expect(category(pt.selectedPlaylist)).toBeInTheDocument();
    });

    it('voltar na tela de categorias chama onBack', async () => {
      const { user, onBack } = setup();
      await user.click(screen.getByRole('button', { name: pt.back }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('sem onBack, voltar na tela de categorias nao quebra', async () => {
      const user = userEvent.setup();
      renderWithProviders(
        <MusicPicker
          prefs={basePrefs}
          onPrefsChange={vi.fn()}
          taste={makeTaste()}
          isLoading={false}
          onConfirm={vi.fn()}
          onOpenProfile={vi.fn()}
        />
      );
      await user.click(screen.getByRole('button', { name: pt.back }));
      expect(screen.getByRole('heading', { level: 1, name: pt.stepSource })).toBeInTheDocument();
    });

    it('abrir uma categoria mostra seu titulo e voltar retorna a grade (nao sai da tela)', async () => {
      const { user, onBack } = setup();
      await user.click(category(pt.tabSuggestions));
      expect(screen.getByRole('heading', { level: 1, name: pt.tabSuggestions })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: pt.back }));
      expect(onBack).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { level: 1, name: pt.stepSource })).toBeInTheDocument();
    });
  });

  describe('listas por categoria', () => {
    it('Artista: busca so artistas e permite selecionar com foto', async () => {
      const { user } = setup();
      await user.click(category(pt.selectedArtist));
      const input = screen.getByRole('textbox', { name: pt.pickSearchArtist });
      await user.type(input, 'ab');
      const card = await screen.findByRole('button', { name: /Artista 1/ });
      expect(card.querySelector('img')).toHaveAttribute('src', 'a1.jpg');
      expect(musicMock.searchArtists).toHaveBeenCalledWith('ab');
      expect(musicMock.searchPlaylists).not.toHaveBeenCalled();
      await user.click(card);
      expect(screen.getByText(pt.selectedSource)).toBeInTheDocument();
    });

    it('Playlist: busca so playlists', async () => {
      const { user } = setup();
      await user.click(category(pt.selectedPlaylist));
      await user.type(screen.getByRole('textbox', { name: pt.pickSearchPlaylist }), 'rock');
      expect(await screen.findByRole('button', { name: /Playlist 1/ })).toBeInTheDocument();
      expect(musicMock.searchPlaylists).toHaveBeenCalledWith('rock');
      expect(musicMock.searchArtists).not.toHaveBeenCalled();
    });

    it('Genero: mostra familias e, ao abrir Rock, os subgeneros', async () => {
      const { user } = setup();
      await user.click(category(pt.tabGenres));
      await user.click(screen.getByRole('button', { name: 'Rock' }));
      expect(screen.getByRole('button', { name: /Metal/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Punk/ })).toBeInTheDocument();
    });

    it('Sugestoes: mostra atalhos como Rock', async () => {
      const { user } = setup();
      await user.click(category(pt.tabSuggestions));
      expect(screen.getByRole('button', { name: /^Rock/ })).toBeInTheDocument();
    });

    it('Em alta: Top Hits + artistas + playlists', async () => {
      const { user } = setup();
      await user.click(category(pt.tabTrending));
      expect(await screen.findByRole('button', { name: /Artista 7/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: new RegExp(pt.topHits) })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Playlist 8/ })).toBeInTheDocument();
    });

    it('Meu DNA sem favoritos: dica e botao que abre o perfil', async () => {
      const { user, onOpenProfile } = setup();
      await user.click(category(pt.tabMusicDna));
      await user.click(screen.getByRole('button', { name: pt.customizeMusicDnaBtn }));
      expect(onOpenProfile).toHaveBeenCalledTimes(1);
    });

    it('Meu DNA com favoritos: mix + favoritos; escolher o mix o seleciona', async () => {
      const taste = makeTaste({
        favoriteArtists: [makeSource({ id: '5', name: 'Fav Artista' })],
        favoriteGenres: [genre(3)],
      });
      const { user, onConfirm } = setup({ taste });
      await user.click(category(pt.tabMusicDna));
      await user.click(screen.getByRole('button', { name: new RegExp(pt.pickDnaMix) }));
      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 'mix', type: 'dna', name: pt.pickDnaMix }));
    });

    it('Recentes: mostra o historico salvo', async () => {
      localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ recents: [playlist(5)] }));
      const { user } = setup();
      await user.click(category(pt.tabRecent));
      expect(screen.getByRole('button', { name: /Playlist 5/ })).toBeInTheDocument();
    });

    it('Aleatorio: botao Surpreenda-me inicia direto (1 clique)', async () => {
      const { user, onConfirm } = setup();
      await user.click(category(pt.tabRandom));
      expect(screen.queryByRole('button', { name: pt.pickAdjust })).toBeNull();
      await user.click(screen.getByRole('button', { name: pt.surprise }));
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 'random', type: 'random', name: pt.surprise }));
    });

    it('Aleatorio fica desabilitado enquanto carrega', async () => {
      const { user } = setup({ isLoading: true });
      await user.click(category(pt.tabRandom));
      expect(screen.getByRole('button', { name: pt.surprise })).toBeDisabled();
    });
  });

  describe('fontes no modo Classico com 5 questoes', () => {
    const cases = [
      { id: 'artist', label: pt.selectedArtist, sourceId: 'a1', type: 'artist' },
      { id: 'genre', label: pt.tabGenres, sourceId: 'metal', type: 'genre' },
      { id: 'playlist', label: pt.selectedPlaylist, sourceId: 'p1', type: 'playlist' },
      { id: 'dna', label: pt.tabMusicDna, sourceId: 'mix', type: 'dna' },
      { id: 'suggestions', label: pt.tabSuggestions, sourceId: 'rock', type: 'genre' },
      { id: 'trending', label: pt.tabTrending, sourceId: '0', type: 'chart' },
      { id: 'recent', label: pt.tabRecent, sourceId: 'p5', type: 'playlist' },
      { id: 'random', label: pt.tabRandom, sourceId: 'random', type: 'random' },
      { id: 'decade', label: pt.tabDecades, sourceId: '80', type: 'decade' },
      { id: 'country', label: pt.tabCountries, sourceId: 'geo:br', type: 'genre' },
      { id: 'screens', label: pt.tabSoundtracks, sourceId: 'screen:series', type: 'genre' },
      { id: 'language', label: pt.tabLanguages, sourceId: 'lang:pt', type: 'genre' },
    ] as const;

    it.each(cases)('$label mantÃ©m o tipo da fonte no modo Classico com 5 questoes', async ({ id, label, sourceId, type }) => {
      if (id === 'recent') {
        localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ recents: [playlist(5)] }));
      }
      const taste = id === 'dna'
        ? makeTaste({ favoriteArtists: [makeSource({ id: '5', name: 'Fav Artista' })] })
        : makeTaste();
      const { user, onConfirm } = setup({ prefs: { mode: 'classic', questionsCount: 5 }, taste });
      await user.click(category(label));

      if (id === 'artist') {
        await user.type(screen.getByRole('textbox', { name: pt.pickSearchArtist }), 'ab');
        await user.click(await screen.findByRole('button', { name: /Artista 1/ }));
      } else if (id === 'genre') {
        await user.click(screen.getByRole('button', { name: 'Rock' }));
        await user.click(screen.getByRole('button', { name: /Metal/ }));
      } else if (id === 'playlist') {
        await user.type(screen.getByRole('textbox', { name: pt.pickSearchPlaylist }), 'rock');
        await user.click(await screen.findByRole('button', { name: /Playlist 1/ }));
      } else if (id === 'dna') {
        await user.click(screen.getByRole('button', { name: new RegExp(pt.pickDnaMix) }));
      } else if (id === 'suggestions') {
        await user.click(screen.getByRole('button', { name: /^Rock/ }));
      } else if (id === 'trending') {
        await user.click(await screen.findByRole('button', { name: new RegExp(pt.topHits) }));
      } else if (id === 'recent') {
        await user.click(screen.getByRole('button', { name: /Playlist 5/ }));
      } else if (id === 'random') {
        await user.click(screen.getByRole('button', { name: pt.surprise }));
        expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: sourceId, type }));
        return;
      } else if (id === 'decade') {
        await user.click(screen.getByRole('button', { name: '1980s' }));
      } else if (id === 'country') {
        await user.click(screen.getByRole('button', { name: /Brasil/ }));
      } else if (id === 'screens') {
        await user.click(screen.getByRole('button', { name: new RegExp(pt.screenSeries) }));
      } else {
        await user.click(screen.getByRole('button', { name: /Portugu/ }));
      }

      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: sourceId, type }));
    });
  });
  describe('selecao, JOGAR! e ajustes', () => {
    async function pickDecade(user: ReturnType<typeof userEvent.setup>) {
      await user.click(category(pt.tabSuggestions));
      await user.click(screen.getByRole('button', { name: /^Rock/ }));
    }

    it('escolher um item mostra a barra com nome e JOGAR!, que inicia com a fonte', async () => {
      const { user, onConfirm } = setup();
      await pickDecade(user);
      const bar = screen.getByText(pt.selectedSource).closest('div')?.parentElement as HTMLElement;
      expect(bar).toHaveTextContent('Rock');
      expect(playButton()).toHaveTextContent(pt.pickPlay);
      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 'rock', type: 'genre', name: 'Rock' }));
    });

    it('a selecao continua ao voltar para a grade de categorias', async () => {
      const { user } = setup();
      await pickDecade(user);
      await user.click(screen.getByRole('button', { name: pt.back }));
      expect(playButton()).toBeInTheDocument();
    });

    it('o botao Ajustes abre o modal e as mudancas vao para onPrefsChange', async () => {
      const { user, onPrefsChange } = setup();
      await pickDecade(user);
      await user.click(screen.getByRole('button', { name: new RegExp(pt.pickAdjust) }));
      expect(screen.getByRole('dialog', { name: pt.stepSettings })).toBeInTheDocument();
      await user.click(screen.getByRole('radio', { name: pt.diff_hard }));
      expect(onPrefsChange).toHaveBeenCalledWith({ difficulty: 'hard' });
      await user.click(screen.getByRole('button', { name: pt.saveSettings }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('enquanto carrega o JOGAR! fica desabilitado com spinner', async () => {
      const { user, onConfirm } = setup({ isLoading: true });
      await pickDecade(user);
      const button = screen.getAllByRole('button').find((candidate): candidate is HTMLButtonElement => candidate instanceof HTMLButtonElement && candidate.disabled);
      expect(button).toBeDefined();
      expect(button).toBeDisabled();
      if (button) await user.click(button);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('com duelo local o modal de ajustes tem os nomes dos 2 jogadores', async () => {
      const { user } = setup({ prefs: { multiplayer: 'duel' } });
      await pickDecade(user);
      await user.click(screen.getByRole('button', { name: new RegExp(pt.pickAdjust) }));
      expect(screen.getByLabelText(pt.player1)).toBeInTheDocument();
      expect(screen.getByLabelText(pt.player2)).toBeInTheDocument();
    });
  });

  describe('modo sala privada', () => {
    it('clicar numa fonte ja usa na sala, sem o botao extra', async () => {
      const { user, onConfirm } = setup({ room: true });
      expect(screen.queryByRole('button', { name: pt.pickUseForRoom })).toBeNull();
      await user.click(screen.getByRole('button', { name: new RegExp(pt.tabSuggestions) }));
      await user.click(screen.getByRole('button', { name: /^Rock/ }));
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rock' }));
      expect(screen.queryByRole('button', { name: pt.pickUseForRoom })).toBeNull();
    });

    it('enquanto carrega, clicar numa fonte nao confirma', async () => {
      const { user, onConfirm } = setup({ room: true, isLoading: true });
      await user.click(screen.getByRole('button', { name: new RegExp(pt.tabSuggestions) }));
      await user.click(screen.getByRole('button', { name: /^Rock/ }));
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('com fonte inicial na sala a barra de JOGAR continua escondida', () => {
      setup({ room: true, initialSource: genre(1) });
      expect(screen.queryByText(pt.selectedSource)).toBeNull();
      expect(screen.queryByRole('button', { name: pt.pickUseForRoom })).toBeNull();
    });
  });

  describe('decadas, paises e detalhes', () => {
    it('Decadas: escolhe a decada e o i abre os detalhes', async () => {
      const { user, onConfirm } = setup();
      await user.click(category(pt.tabDecades));
      await user.click(screen.getByRole('button', { name: '1980s' }));
      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: '80', type: 'decade', name: '1980s' }));

      await user.click(category(pt.tabDecades));
      await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
      expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('Paises: escolhe o pais e o i abre os detalhes', async () => {
      const { user, onConfirm } = setup();
      await user.click(category(pt.tabCountries));
      await user.click(screen.getByRole('button', { name: /Brasil/ }));
      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 'geo:br', type: 'genre', name: 'Brasil' }));

      await user.click(category(pt.tabCountries));
      await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
      expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('Trilhas e Idiomas: o i abre os detalhes da fonte', async () => {
      const { user } = setup();
      await user.click(category(pt.tabSoundtracks));
      await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
      expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Close' }));

      await user.click(screen.getByRole('button', { name: pt.back }));
      await user.click(category(pt.tabLanguages));
      await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
      expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('busca unica, modo artista e layouts', () => {
    it('a busca unica esconde as categorias e escolher um resultado marca a fonte', async () => {
      const { user, onConfirm, onSourceChange } = setup({ searchLarge: true });
      const input = screen.getByRole('textbox', { name: pt.pickSearchAll });
      expect(input.className).toContain('!min-h-[3.5rem]');
      await user.type(input, 'zzzzqqq');
      expect(await screen.findByRole('button', { name: /Artista 1/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: new RegExp(pt.tabGenres) })).toBeNull();
      await user.click(screen.getByRole('button', { name: /Artista 1/ }));
      expect(onSourceChange).toHaveBeenCalledWith(artist(1));
      expect(screen.getByRole('textbox', { name: pt.pickSearchAll })).toHaveValue('');
      await user.click(playButton());
      expect(onConfirm).toHaveBeenCalledWith(artist(1));
    });

    it('no modo artista uma fonte de artista ja escolhida e limpa', () => {
      const onSourceChange = vi.fn();
      setup({ prefs: { mode: 'artist' }, initialSource: artist(1), onSourceChange });
      expect(screen.queryByText(pt.selectedSource)).toBeNull();
      expect(onSourceChange).toHaveBeenCalledWith(null);
    });

    it('ao mudar para o modo artista, a categoria Artista fecha', async () => {
      const { user, rerender } = setup();
      await user.click(category(pt.selectedArtist));
      expect(screen.getByRole('heading', { level: 1, name: pt.selectedArtist })).toBeInTheDocument();
      rerender({ prefs: { mode: 'artist' } });
      expect(screen.getByRole('heading', { level: 1, name: pt.stepSource })).toBeInTheDocument();
    });

    it('ao mudar para o modo artista, a selecao de artista some', async () => {
      const { user, rerender, onSourceChange } = setup();
      await user.click(category(pt.selectedArtist));
      await user.type(screen.getByRole('textbox', { name: pt.pickSearchArtist }), 'ab');
      await user.click(await screen.findByRole('button', { name: /Artista 1/ }));
      expect(screen.getByText(pt.selectedSource)).toBeInTheDocument();
      rerender({ prefs: { mode: 'artist' } });
      expect(screen.queryByText(pt.selectedSource)).toBeNull();
      expect(onSourceChange).toHaveBeenCalledWith(null);
    });

    it('embutido com fonte escolhida mostra JOGAR! sem o botao de ajustes', async () => {
      const { user } = setup({ embedded: true });
      await user.click(category(pt.tabSuggestions));
      await user.click(screen.getByRole('button', { name: /^Rock/ }));
      expect(playButton()).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: new RegExp(pt.pickAdjust) })).toBeNull();
    });

    it('embutido sem adiar: voltar da categoria so fecha a lista', async () => {
      const { user, onBack } = setup({ embedded: true });
      expect(screen.getByRole('heading', { level: 2, name: pt.stepSource })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
      await user.click(category(pt.tabSuggestions));
      expect(screen.getByRole('heading', { level: 2, name: pt.tabSuggestions })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: pt.back }));
      expect(onBack).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { level: 2, name: pt.stepSource })).toBeInTheDocument();
    });

    it('embutido com confirmacao adiada: escolher avisa e o aleatorio so marca', async () => {
      const { user, onConfirm, onSourceChange } = setup({ embedded: true, deferConfirm: true });
      expect(screen.queryByRole('heading', { level: 2, name: pt.stepSource })).toBeNull();
      await user.click(category(pt.tabSuggestions));
      await user.click(screen.getByRole('button', { name: pt.stepSource }));
      expect(screen.getByRole('button', { name: new RegExp(pt.tabSuggestions) })).toBeInTheDocument();

      await user.click(category(pt.tabSuggestions));
      await user.click(screen.getByRole('button', { name: /^Rock/ }));
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 'rock', type: 'genre', name: 'Rock' }));
      expect(onSourceChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'rock', type: 'genre', name: 'Rock' }));
      expect(screen.queryByRole('button', { name: pt.pickPlay })).toBeNull();

      await user.click(category(pt.tabRandom));
      await user.click(screen.getByRole('button', { name: pt.surprise }));
      expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'random', type: 'random', name: pt.surprise }));
    });

    it('retraido esconde a busca e as categorias', () => {
      setup({ embedded: true, deferConfirm: true, collapsed: true, initialSource: genre(1) });
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: pt.tabSuggestions })).toBeNull();
    });

    it('na sala com confirmacao adiada a escolha fica marcada', async () => {
      const { user, onConfirm } = setup({ room: true, deferConfirm: true });
      await user.click(category(pt.tabSuggestions));
      await user.click(screen.getByRole('button', { name: /^Rock/ }));
      expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rock' }));
      expect(screen.queryByText(pt.selectedSource)).toBeNull();
      expect(screen.queryByRole('button', { name: pt.pickPlay })).toBeNull();
    });
  });
});
