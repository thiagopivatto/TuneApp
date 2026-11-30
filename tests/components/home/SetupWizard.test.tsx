import { fireEvent, render, screen, within } from '@testing-library/react';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import SetupWizard from '../../../src/components/home/SetupWizard';
import { loadPrefs } from '../../../src/components/home/prefs';
import type { GameMode, Source } from '../../../src/types/game';

vi.mock('../../../src/components/home/MusicPicker', () => ({
  default: () => <div data-testid="music-picker" />,
}));
vi.mock('../../../src/components/home/ModePicker', () => ({
  default: ({ modes }: { modes?: GameMode[] }) => <div data-testid="mode-picker" data-modes={(modes ?? ['all']).join(',')} />,
}));

const SOURCE: Source = { id: '1', type: 'artist', name: 'Queen', emoji: '👑' };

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
  fireEvent.click(screen.getByRole('button', { name: '3. Settings' }));
}

beforeEach(() => {
  localStorage.setItem('language', 'en');
  localStorage.removeItem('tuneapp.prefs.v2');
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
        expect(headings).toEqual(['Game mode', 'Music type', 'Settings']);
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

    it('power-ups e capa sao interruptores (sem Sim/Nao nem Mostrar/Esconder)', () => {
      const { onChange } = renderWizard({ initialSource: SOURCE });
      goToSettings();
      const powerUps = screen.getByRole('switch', { name: 'Power-ups' });
      const cover = screen.getByRole('switch', { name: 'Cover' });
      expect(powerUps).toHaveAttribute('aria-checked', 'false');
      expect(cover).toHaveAttribute('aria-checked', 'true');
      expect(screen.queryByRole('radio', { name: 'Yes' })).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: 'Show' })).not.toBeInTheDocument();

      fireEvent.click(powerUps);
      expect(onChange).toHaveBeenCalledWith({ powerUps: true });
      fireEvent.click(cover);
      expect(onChange).toHaveBeenCalledWith({ hideCover: true });
    });

    it('no celular abre direto no passo 3, com as 3 opcoes de alternativas e o trecho (refrao/inicio/aleatorio)', () => {
      renderWizard({ initialSource: SOURCE });
      goToSettings();

      const choices = screen.getByRole('radiogroup', { name: 'Choices' });
      expect(within(choices).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['3', '4', '5']);

      const clip = screen.getByRole('radiogroup', { name: 'Song clip' });
      expect(within(clip).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Chorus', 'Start', 'Random']);
    });

    it('escolher 5 alternativas e o trecho aleatorio avisa a mudanca', () => {
      const { onChange } = renderWizard({ initialSource: SOURCE });
      goToSettings();
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Choices' })).getByRole('radio', { name: '5' }));
      expect(onChange).toHaveBeenCalledWith({ choices: 5 });
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Song clip' })).getByRole('radio', { name: 'Random' }));
      expect(onChange).toHaveBeenCalledWith({ snippetStart: 'random' });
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
});
