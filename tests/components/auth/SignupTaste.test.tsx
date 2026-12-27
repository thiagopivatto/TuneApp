import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SignupTaste from '../../../src/components/auth/SignupTaste';
import { translations } from '../../../src/i18n/translations';
import type { Source } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';

const { searchArtists } = vi.hoisted(() => ({ searchArtists: vi.fn() }));
vi.mock('../../../src/services/music', () => ({ searchArtists }));

const en = translations.en;

const genre = (id: string, name: string): Source => ({ id, type: 'genre', name, emoji: '🎸' });
const artist = (id: string, name: string, image?: string): Source => ({ id, type: 'artist', name, image });

function setup(
  extra: {
    step?: 'styles' | 'bands';
    genres?: Source[];
    artists?: Source[];
    busy?: boolean;
  } = {}
) {
  const handlers = {
    onGenres: vi.fn(),
    onArtists: vi.fn(),
    onNext: vi.fn(),
    onBack: vi.fn(),
    onDone: vi.fn(),
  };
  const view = renderWithProviders(
    <SignupTaste
      step={extra.step ?? 'styles'}
      genres={extra.genres ?? []}
      artists={extra.artists ?? []}
      busy={extra.busy ?? false}
      {...handlers}
    />
  );
  return { ...view, ...handlers, user: userEvent.setup() };
}

beforeEach(() => {
  localStorage.setItem('language', 'en');
  searchArtists.mockReset();
  searchArtists.mockResolvedValue([]);
});

describe('SignupTaste', () => {
  it('marca e desmarca um estilo e so avanca com pelo menos um', async () => {
    const { user, onGenres, onNext, rerender, ...handlers } = setup();
    expect(screen.getByRole('button', { name: en.tasteStylesNext })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '🎸 Rock' }));
    expect(onGenres).toHaveBeenCalled();
    rerender(
      <SignupTaste
        step="styles"
        genres={[genre('rock', 'Rock')]}
        artists={[]}
        busy={false}
        {...handlers}
        onGenres={onGenres}
        onNext={onNext}
      />
    );
    await user.click(screen.getByRole('button', { name: en.tasteStylesNext }));
    expect(onNext).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: '🎸 Rock' }));
    expect(onGenres).toHaveBeenLastCalledWith([]);
  });

  it('carrega bandas dos estilos, ignora nomes vazios e repetidos e busca mais', async () => {
    searchArtists.mockImplementation(async (query: string) => {
      if (query === 'Rock') {
        return [artist('1', 'Band A', 'http://img'), artist('2', '  '), artist('3', 'Band A')];
      }
      if (query === 'zz') return [artist('4', 'Band Z'), artist('5', '')];
      return [];
    });
    const { user, onArtists, onBack } = setup({
      step: 'bands',
      genres: [genre('rock', 'Rock')],
    });
    expect(screen.getByText(en.tasteBandsLoading)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Band A/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Band A/ })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Band A/ }));
    expect(onArtists).toHaveBeenCalled();

    const box = screen.getByRole('textbox', { name: en.tasteBandsSearch });
    await user.type(box, 'z');
    await user.click(screen.getByRole('button', { name: en.tasteBandsSearch }));
    expect(searchArtists).toHaveBeenCalledTimes(1);

    await user.type(box, 'z');
    await user.click(screen.getByRole('button', { name: en.tasteBandsSearch }));
    expect(await screen.findByRole('button', { name: /Band Z/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: en.tasteBack }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('sem bandas mostra o vazio; falha na busca extra nao quebra', async () => {
    searchArtists.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('x'));
    const { user } = setup({ step: 'bands', genres: [genre('pop', 'Pop')] });
    expect(await screen.findByText(en.tasteBandsEmpty)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: en.tasteBandsSearch }), 'ab');
    await user.click(screen.getByRole('button', { name: en.tasteBandsSearch }));
    await waitFor(() => expect(screen.getByText(en.tasteBandsEmpty)).toBeInTheDocument());
  });

  it('falha ao buscar o catalogo vira lista vazia; desmarcar banda; salvar exige 5', async () => {
    searchArtists.mockRejectedValue(new Error('x'));
    const picked = [1, 2, 3, 4, 5].map((n) => artist(`a${n}`, `A${n}`));
    const { user, onDone, onArtists } = setup({
      step: 'bands',
      genres: [genre('rock', 'Rock')],
      artists: picked,
    });
    expect(await screen.findByText(en.tasteBandsEmpty)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tasteBandsDone })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: en.tasteBandsDone }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onArtists).not.toHaveBeenCalled();
  });

  it('enquanto salva o botao mostra ... e fica desabilitado', async () => {
    searchArtists.mockResolvedValue([]);
    setup({
      step: 'bands',
      genres: [genre('rock', 'Rock')],
      artists: [1, 2, 3, 4, 5].map((n) => artist(`a${n}`, `A${n}`)),
      busy: true,
    });
    expect(await screen.findByRole('button', { name: '...' })).toBeDisabled();
  });

  it('desmontar no meio da carga ignora o resultado', async () => {
    let resolve!: (value: Source[]) => void;
    searchArtists.mockReturnValue(new Promise((r) => (resolve = r)));
    const { unmount } = setup({ step: 'bands', genres: [genre('rock', 'Rock')] });
    unmount();
    resolve([artist('1', 'Late')]);
    await Promise.resolve();
    expect(screen.queryByText('Late')).toBeNull();
  });

  it('banda sem imagem mostra o microfone; busca extra ignora repetidas', async () => {
    searchArtists.mockResolvedValueOnce([artist('1', 'Solo')]).mockResolvedValueOnce([artist('1', 'Solo'), artist('9', 'Nova')]);
    const { user, onArtists } = setup({
      step: 'bands',
      genres: [genre('rock', 'Rock')],
      artists: [artist('1', 'Solo')],
    });
    const band = await screen.findByRole('button', { name: /Solo/ });
    expect(band).toHaveTextContent('🎤');
    await user.click(band);
    expect(onArtists).toHaveBeenCalledWith([]);
    await user.type(screen.getByRole('textbox', { name: en.tasteBandsSearch }), 'no');
    await user.click(screen.getByRole('button', { name: en.tasteBandsSearch }));
    expect(await screen.findByRole('button', { name: /Nova/ })).toBeInTheDocument();
  });
});
