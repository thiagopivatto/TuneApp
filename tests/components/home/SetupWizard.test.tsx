import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import SetupWizard from '../../../src/components/home/SetupWizard';
import { loadPrefs } from '../../../src/components/home/prefs';
import type { GameMode, Source } from '../../../src/types/game';
import { musicMock, resetMusicMock } from '../../helpers/s4-music';

const SOURCE: Source = vi.hoisted(() => ({ id: '1', type: 'artist', name: 'Queen', emoji: '👑' }));

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());
vi.mock('../../../src/components/home/MusicPicker', () => ({
  default: ({
    onBack,
    onConfirm,
    onSourceChange,
  }: {
    onBack: () => void;
    onConfirm: (source: Source) => void;
    onSourceChange?: (source: Source | null) => void;
  }) => (
    <div data-testid="music-picker">
      <button type="button" onClick={onBack}>
        picker-back
      </button>
      <button
        type="button"
        onClick={() => {
          onSourceChange?.(SOURCE);
          onConfirm(SOURCE);
        }}
      >
        picker-pick
      </button>
    </div>
  ),
}));
vi.mock('../../../src/components/home/ModePicker', () => ({
  default: ({ modes, onChange }: { modes?: GameMode[]; onChange: (mode: GameMode) => void }) => (
    <div data-testid="mode-picker" data-modes={(modes ?? ['all']).join(',')}>
      <button type="button" onClick={() => onChange('artist')}>
        pick-mode
      </button>
    </div>
  ),
}));

function renderWizard(props: Partial<React.ComponentProps<typeof SetupWizard>> = {}) {
  const onStart = vi.fn();
  const onChange = vi.fn();
  const utils = render(
    <LanguageProvider>
      <SetupWizard
        prefs={loadPrefs('SA')}
        onChange={onChange}
        taste={undefined as never}
        isLoading={false}
        onStart={onStart}
        onOpenProfile={vi.fn()}
        {...props}
      />
    </LanguageProvider>,
  );
  return { ...utils, onStart, onChange };
}

/** Passa para o passo 3 (ajustes) tocando no numero 3, como no celular. */
function goToSettings() {
  fireEvent.click(screen.getByRole('button', { name: '3. Match settings' }));
}

beforeEach(() => {
  localStorage.setItem('language', 'en');
  localStorage.removeItem('tuneapp.prefs.v2');
  resetMusicMock();
});

describe('SetupWizard - alterar a partida com a sala aberta', () => {
  it('na edicao do lobby: botao "Done", sem teto de jogadores e com a musica da sala ja escolhida', () => {
    const { onStart } = renderWizard({ room: true, lobbyEdit: true, initialSource: SOURCE });
    goToSettings();

    expect(screen.queryByRole('radiogroup', { name: 'Players' })).not.toBeInTheDocument();
    const done = screen.getByRole('button', { name: 'Done' });
    expect(done).toBeEnabled();
    fireEvent.click(done);
    expect(onStart).toHaveBeenCalledWith(SOURCE);
  });

  it('ao criar sala (sem edicao) continua mostrando o teto de jogadores e o rotulo de criar', () => {
    renderWizard({ room: true, initialSource: SOURCE });
    goToSettings();
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('radiogroup').length).toBeGreaterThan(2);
  });

  it('no computador, sem tipo de musica escolhido o botao fica desabilitado', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    try {
      renderWizard({ room: true, lobbyEdit: true });
      expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    } finally {
      window.matchMedia = original;
    }
  });

  describe('barra de configuracoes da partida', () => {
    function withWideScreen(run: () => void) {
      const original = window.matchMedia;
      window.matchMedia = ((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        onchange: null,
        dispatchEvent: vi.fn(),
      })) as unknown as typeof window.matchMedia;
      try {
        run();
      } finally {
        window.matchMedia = original;
      }
    }

    it('no computador mostra 1 modo, 2 tipo e 3 ajustes lado a lado, com ajustes sempre abertos e sem botao de recolher', () => {
      withWideScreen(() => {
        renderWizard({ initialSource: SOURCE });
        const layout = screen.getByTestId('wide-layout');
        const headings = within(layout)
          .getAllByRole('heading', { level: 2 })
          .map((heading) => heading.textContent);
        expect(headings).toEqual(['Game mode', 'Music type', 'Match settings']);
        expect(screen.queryByTestId('wizard-steps')).not.toBeInTheDocument();
        expect(screen.getByTestId('mode-picker')).toBeInTheDocument();
        expect(screen.getByTestId('music-picker')).toBeInTheDocument();
        expect(screen.getByRole('radiogroup', { name: 'Difficulty' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Hide match settings' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Show match settings' })).not.toBeInTheDocument();
      });
    });

    it('no computador o JOGAR fica fixo, habilitado com tipo escolhido, e a faixa mostra a partida montada', () => {
      withWideScreen(() => {
        const { onStart } = renderWizard({ initialSource: SOURCE });
        expect(screen.getByTestId('match-summary')).toHaveTextContent(`Queen`);
        const play = screen.getByRole('button', { name: /Play/i });
        expect(play).toBeEnabled();
        fireEvent.click(play);
        expect(onStart).toHaveBeenCalledWith(SOURCE);
      });
    });

    it('no computador os ajustes funcionam na coluna da direita', () => {
      withWideScreen(() => {
        const { onChange } = renderWizard({ initialSource: SOURCE });
        fireEvent.click(screen.getByRole('switch', { name: 'Power-ups' }));
        expect(onChange).toHaveBeenCalledWith({ powerUps: true });
      });
    });

    it('no celular so ha os numeros 1, 2 e 3 (clicaveis, sem legenda nem setas) e nao ha botao de expandir', () => {
      renderWizard({ initialSource: SOURCE });
      const steps = within(screen.getByTestId('wizard-steps')).getAllByRole('button');
      expect(steps.map((step) => step.textContent)).toEqual(['1', '2', '3']);
      expect(steps[0]).toHaveAttribute('aria-current', 'step');
      expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();

      fireEvent.click(steps[1]);
      expect(screen.getByTestId('music-picker')).toBeInTheDocument();
      expect(steps[1]).toHaveAttribute('aria-current', 'step');
      fireEvent.click(steps[0]);
      expect(screen.getByTestId('mode-picker')).toBeInTheDocument();
      fireEvent.click(steps[2]);
      expect(screen.queryByRole('button', { name: 'Hide match settings' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Show match settings' })).not.toBeInTheDocument();
      expect(screen.getByRole('radiogroup', { name: 'Difficulty' })).toBeInTheDocument();
    });

    it('power-ups e um interruptor e nao ha mais trecho nem capa', () => {
      const { onChange } = renderWizard({ initialSource: SOURCE });
      goToSettings();
      const powerUps = screen.getByRole('switch', { name: 'Power-ups' });
      expect(powerUps).toHaveAttribute('aria-checked', 'false');
      expect(screen.queryByRole('switch', { name: 'Cover' })).not.toBeInTheDocument();
      expect(screen.queryByRole('radiogroup', { name: 'Song clip' })).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: 'Yes' })).not.toBeInTheDocument();

      fireEvent.click(powerUps);
      expect(onChange).toHaveBeenCalledWith({ powerUps: true });
    });

    it('no celular abre direto no passo 3, com as 3 opcoes de alternativas', () => {
      renderWizard({ initialSource: SOURCE });
      goToSettings();

      const choices = screen.getByRole('radiogroup', { name: 'Choices' });
      expect(within(choices).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['3', '4', '5']);
    });

    it('escolher 5 alternativas avisa a mudanca', () => {
      const { onChange } = renderWizard({ initialSource: SOURCE });
      goToSettings();
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Choices' })).getByRole('radio', { name: '5' }));
      expect(onChange).toHaveBeenCalledWith({ choices: 5 });
    });

    it('nao oferece mais ordem das musicas nem pular musica', () => {
      renderWizard({ initialSource: SOURCE });
      goToSettings();
      expect(screen.queryByRole('radiogroup', { name: 'Order' })).not.toBeInTheDocument();
      expect(screen.queryByRole('radiogroup', { name: 'Skip song' })).not.toBeInTheDocument();
    });
  });

  it('repassa os modos aceitos pela sala ao seletor de modos', () => {
    renderWizard({ room: true, lobbyEdit: true, modes: ['classic', 'artist'] });
    expect(screen.getByTestId('mode-picker')).toHaveAttribute('data-modes', 'classic,artist');
  });

  it('no celular escolher o modo avisa a mudanca e vai para o tipo de musica', () => {
    const { onChange } = renderWizard();
    fireEvent.click(screen.getByRole('button', { name: 'pick-mode' }));
    expect(onChange).toHaveBeenCalledWith({ mode: 'artist' });
    expect(screen.getByTestId('music-picker')).toBeInTheDocument();
  });

  it('no celular o seletor de musica volta ao modo e, ao confirmar, abre os ajustes', () => {
    renderWizard();
    fireEvent.click(screen.getByRole('button', { name: '2. Music type' }));
    fireEvent.click(screen.getByRole('button', { name: 'picker-back' }));
    expect(screen.getByTestId('mode-picker')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '2. Music type' }));
    fireEvent.click(screen.getByRole('button', { name: 'picker-pick' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Match settings' })).toBeInTheDocument();
  });

  it('no celular os detalhes da fonte abrem e fecham no passo de ajustes', async () => {
    renderWizard({ initialSource: SOURCE });
    goToSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(await screen.findByRole('dialog', { name: 'Details' })).toBeInTheDocument();
    expect(musicMock.getTracksForSource).toHaveBeenCalledWith(SOURCE, 'classic');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('enquanto carrega o botao de jogar mostra o spinner e fica desabilitado', () => {
    renderWizard({ initialSource: SOURCE, isLoading: true });
    goToSettings();
    const play = screen.getByRole('button', { name: /🎵/ });
    expect(play).toBeDisabled();
  });

  it('na maratona o resumo mostra o relogio', () => {
    renderWizard({
      initialSource: SOURCE,
      prefs: { ...loadPrefs('SA'), mode: 'marathon', marathonSeconds: 90 },
    });
    goToSettings();
    expect(screen.getAllByText(/90s on the clock/).length).toBeGreaterThan(0);
  });

  it('no computador escolher o modo so avisa a mudanca, e os detalhes abrem pelo i', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    try {
      const { onChange } = renderWizard({ initialSource: SOURCE });
      fireEvent.click(screen.getByRole('button', { name: 'pick-mode' }));
      expect(onChange).toHaveBeenCalledWith({ mode: 'artist' });
      fireEvent.click(screen.getByRole('button', { name: 'picker-pick' }));
      expect(screen.getByTestId('wide-layout')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Details' }));
      expect(await screen.findByRole('dialog', { name: 'Details' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it('no computador o listener de largura atualiza o layout e e removido ao desmontar', () => {
    const original = window.matchMedia;
    let matches = false;
    const listeners = new Set<() => void>();
    window.matchMedia = ((query: string) => ({
      get matches() {
        return matches;
      },
      media: query,
      addEventListener: (_event: string, listener: () => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: () => void) => {
        listeners.delete(listener);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    try {
      const { unmount } = renderWizard({ initialSource: SOURCE });
      expect(screen.getByTestId('wizard-steps')).toBeInTheDocument();
      matches = true;
      act(() => {
        listeners.forEach((listener) => listener());
      });
      expect(screen.getByTestId('wide-layout')).toBeInTheDocument();
      unmount();
      expect(listeners.size).toBe(0);
    } finally {
      window.matchMedia = original;
    }
  });
});
