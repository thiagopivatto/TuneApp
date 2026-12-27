import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SoloHome from '../../../src/components/home/SoloHome';
import { loadPrefs } from '../../../src/components/home/prefs';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';
import { makeTaste } from '../../helpers/g9-auth';
import { resetMusicMock } from '../../helpers/s4-music';

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());

const pt = translations.pt;
const surprise = { id: 'random', type: 'random' as const, name: pt.surprise, emoji: '🎲' };

function setup(extra: { wide?: boolean; isLoading?: boolean } = {}) {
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
      initialSource={surprise}
      onStart={onStart}
      onOpenProfile={onOpenProfile}
    />
  );
  return { ...view, onChange, onStart, onOpenProfile, user: userEvent.setup() };
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
  window.matchMedia = originalMatchMedia;
});

describe('SoloHome', () => {
  it('no celular mostra os títulos com a escolha, a fonte retraída, os ajustes e o JOGAR', async () => {
    const { onStart, user } = setup();
    expect(screen.getByTestId('solo-home')).toBeInTheDocument();
    expect(screen.queryByTestId('wide-layout')).toBeNull();
    expect(screen.queryByTestId('quick-play')).toBeNull();
    expect(screen.getByRole('button', { name: `${pt.stepMode}: ${pt.mode_classic}` })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { level: 2, name: `${pt.musicType}: ${pt.surprise}` })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: `${pt.stepSettings}: ${pt.diff_easy}` })).toBeInTheDocument();
    expect(screen.getByTestId('selected-source')).toHaveTextContent(pt.surprise);
    expect(screen.queryByRole('button', { name: pt.tabSuggestions })).toBeNull();
    expect(screen.queryByText(/por rodada/)).toBeNull();
    await user.click(screen.getByTestId('solo-play'));
    expect(onStart).toHaveBeenCalledWith(surprise);
  });

  it('expandir o modo, escolher outro e retrair de novo', async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole('button', { name: `${pt.stepMode}: ${pt.mode_classic}` }));
    await user.click(screen.getByRole('button', { name: pt.mode_year }));
    expect(onChange).toHaveBeenCalledWith({ mode: 'year' });
  });

  it('limpar a fonte reabre a escolha e desliga o JOGAR', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: pt.homeClearSource }));
    expect(screen.getByTestId('solo-play')).toBeDisabled();
    expect(screen.getByRole('button', { name: pt.tabSuggestions })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.tabSuggestions }));
    await user.click(await screen.findByRole('button', { name: /^Rock/ }));
    expect(screen.getByTestId('solo-play')).toBeEnabled();
    expect(screen.getByTestId('selected-source')).toHaveTextContent('Rock');
  });

  it('no computador usa o layout largo, troca o modo e fecha os detalhes da fonte', async () => {
    const { onChange, user } = setup({ wide: true });
    expect(screen.getByTestId('wide-layout')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: `${pt.stepMode}: ${pt.mode_classic}` })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: `${pt.musicType}: ${pt.surprise}` })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: new RegExp(`^${pt.stepMode}: ${pt.mode_classic}`) }));
    await user.click(screen.getByRole('button', { name: pt.mode_year }));
    expect(onChange).toHaveBeenCalledWith({ mode: 'year' });
    await user.click(screen.getByRole('button', { name: pt.sourceDetails }));
    expect(await screen.findByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: pt.sourceDetails })).toBeNull();
  });

  it('no celular os detalhes da fonte abrem pelo cartão e fecham', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: pt.sourceDetails }));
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
    await user.click(screen.getByRole('button', { name: pt.homeClearSource }));
    await user.click(screen.getByRole('button', { name: pt.selectedArtist }));
    await user.type(screen.getByRole('textbox', { name: pt.pickSearchArtist }), 'ab');
    await user.click(await screen.findByRole('button', { name: /Artista 1/ }));
    expect(screen.getByTestId('solo-play')).toBeEnabled();
    await user.click(screen.getByRole('button', { name: `${pt.stepMode}: ${pt.mode_classic}` }));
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
    setup({ isLoading: true });
    expect(screen.getByTestId('solo-play')).toBeDisabled();
  });

  it('na maratona o título dos ajustes mostra o relógio', () => {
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
    expect(screen.getByRole('heading', { level: 2, name: `${pt.stepSettings}: ${pt.marathonClock.replace('{n}', '120')}` })).toBeInTheDocument();
  });
});
