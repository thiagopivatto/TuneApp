import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SoloHome from '../../../src/components/home/SoloHome';
import { GAME_MODES } from '../../../src/types/game';
import { loadPrefs } from '../../../src/components/home/prefs';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';
import { makeTaste } from '../../helpers/g9-auth';
import { resetMusicMock } from '../../helpers/s4-music';

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());

const pt = translations.pt;
const surprise = { id: 'random', type: 'random' as const, name: pt.surprise, emoji: '🎲' };

function setup(extra: { wide?: boolean; isLoading?: boolean; initialSource?: typeof surprise | null } = {}) {
  if (extra.wide) {
    window.matchMedia = ((query: string) => ({
      matches: query.includes('1024'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  }
  const onChange = vi.fn();
  const onStart = vi.fn();
  const onOpenProfile = vi.fn();
  const view = renderWithProviders(
    <SoloHome
      prefs={loadPrefs('SA')}
      onChange={onChange}
      taste={makeTaste()}
      isLoading={extra.isLoading ?? false}
      initialSource={extra.initialSource === undefined ? null : extra.initialSource}
      onStart={onStart}
      onOpenProfile={onOpenProfile}
    />
  );
  return { ...view, onChange, onStart, onOpenProfile, user: userEvent.setup() };
}

async function selectAllSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('radio', { name: pt.diff_easy }));
  await user.click(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getByRole('radio', { name: '10' }));
  await user.click(within(screen.getByRole('radiogroup', { name: pt.settingChoices })).getByRole('radio', { name: '4' }));
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
  window.matchMedia = originalMatchMedia;
});

describe('SoloHome', () => {
  it.each(GAME_MODES)('permite escolher o modo %s (todos sempre visiveis em 3x2)', async (mode) => {
    const { onChange, user } = setup();
    const modeButtons = screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-pressed'));
    expect(modeButtons).toHaveLength(GAME_MODES.length);
    expect(modeButtons[0].parentElement).toHaveClass('grid-cols-3');
    await user.click(modeButtons[GAME_MODES.indexOf(mode)]);
    expect(onChange).toHaveBeenCalledWith({ mode });
  });

  it('comeca sem nenhuma selecao e deixa JOGAR desabilitado ate escolher tudo', async () => {
    const { onStart, user } = setup();
    expect(screen.getByTestId('solo-play')).toBeDisabled();
    expect(screen.getByRole('heading', { level: 2, name: pt.stepMode })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: pt.musicType })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: pt.stepSettings })).toBeInTheDocument();
    expect(screen.queryByTestId('selected-source')).toBeNull();

    await user.click(screen.getByRole('button', { name: pt.mode_classic }));
    expect(screen.getByTestId('solo-play')).toBeDisabled();

    await user.click(screen.getByRole('button', { name: pt.tabSuggestions }));
    await user.click(await screen.findByRole('button', { name: /^Rock/ }));
    expect(screen.getByRole('heading', { level: 2, name: `${pt.musicType}: Rock` })).toBeInTheDocument();
    expect(screen.queryByTestId('selected-source')).toBeNull();
    expect(screen.getByTestId('solo-play')).toBeDisabled();

    await selectAllSettings(user);
    expect(screen.getByTestId('solo-play')).toBeEnabled();
    await user.click(screen.getByTestId('solo-play'));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rock', type: 'genre' }));
  });

  it('no computador usa o layout largo, mostra nome na frente de Tipo de musica e fecha os detalhes da fonte', async () => {
    const { onChange, user } = setup({ wide: true });
    expect(screen.getByTestId('wide-layout')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: pt.stepMode })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: pt.musicType })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.mode_year }));
    expect(onChange).toHaveBeenCalledWith({ mode: 'year' });
    await user.click(screen.getByRole('button', { name: pt.tabDecades }));
    await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
    expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: pt.sourceDetails })).toBeNull();
  });

  it('no celular os detalhes da fonte abrem pelo cartão e fecham', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: pt.tabDecades }));
    await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
    expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: pt.sourceDetails })).toBeNull();
  });

  it('a troca de largura da tela atualiza o layout', async () => {
    const listeners: Array<() => void> = [];
    let matches = false;
    window.matchMedia = ((query: string) => ({
      get matches() {
        return matches && query.includes('1024');
      },
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: (_event: string, listener: () => void) => {
        listeners.push(listener);
      },
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    setup();
    expect(screen.queryByTestId('wide-layout')).toBeNull();
    matches = true;
    act(() => {
      listeners.forEach((listener) => listener());
    });
    expect(await screen.findByTestId('wide-layout')).toBeInTheDocument();
  });

  it('no modo artista, fonte de artista some e o JOGAR da partida espera outra escolha', async () => {
    const { onChange, rerender, user } = setup();
    await user.click(screen.getByRole('button', { name: pt.selectedArtist }));
    await user.type(screen.getByRole('textbox', { name: pt.pickSearchArtist }), 'ab');
    await user.click(await screen.findByRole('button', { name: /Artista 1/ }));
    await selectAllSettings(user);
    await user.click(screen.getByRole('button', { name: pt.mode_classic }));
    expect(screen.getByTestId('solo-play')).toBeEnabled();

    await user.click(screen.getByRole('button', { name: pt.mode_artist }));
    expect(onChange).toHaveBeenCalledWith({ mode: 'artist' });
    rerender(
      <SoloHome
        prefs={{ ...loadPrefs('SA'), mode: 'artist' }}
        onChange={onChange}
        taste={makeTaste()}
        isLoading={false}
        initialSource={surprise}
        onStart={vi.fn()}
        onOpenProfile={vi.fn()}
      />
    );
    expect(screen.getByTestId('solo-play')).toBeDisabled();
    expect(screen.getByTestId('solo-play')).toHaveAttribute('title', pt.playLabelNeedSource);
  });

  it('enquanto carrega o JOGAR fica desabilitado', () => {
    setup({ isLoading: true, initialSource: surprise });
    expect(screen.getByTestId('solo-play')).toBeDisabled();
  });

  it('na maratona a seleção fica ao lado do título do tempo, nao dos ajustes', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <SoloHome
        prefs={{ ...loadPrefs('SA'), mode: 'marathon', marathonSeconds: 120 }}
        onChange={vi.fn()}
        taste={makeTaste()}
        isLoading={false}
        initialSource={surprise}
        onStart={vi.fn()}
        onOpenProfile={vi.fn()}
      />
    );
    expect(screen.getByRole('heading', { level: 2, name: pt.stepSettings })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '120s' }));
    expect(screen.getByRole('heading', { level: 2, name: pt.stepSettings })).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.textContent === `${pt.marathonTime}: 120s`)).toBeInTheDocument();
  });
});
