import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModePicker from '../../../src/components/home/ModePicker';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { translations } from '../../../src/i18n/translations';
import { GAME_MODES, GameMode, Multiplayer } from '../../../src/types/game';

const pt = translations.pt;

const MODE_NAMES: Record<GameMode, string> = {
  classic: pt.mode_classic,
  artist: pt.mode_artist,
  complete: pt.mode_complete,
  snippets: pt.mode_snippets,
  survival: pt.mode_survival,
  year: pt.mode_year,
  marathon: pt.mode_marathon,
};

function renderPicker(value: GameMode, multiplayer: Multiplayer, onChange = vi.fn()) {
  localStorage.setItem('language', 'pt');
  render(
    <LanguageProvider>
      <ModePicker value={value} multiplayer={multiplayer} onChange={onChange} />
    </LanguageProvider>
  );
  return { onChange };
}

const modeButton = (mode: GameMode) => screen.getByRole('button', { name: MODE_NAMES[mode] });

describe('ModePicker em lista (coluna lateral do computador)', () => {
  it('mostra os modos na mesma ordem, com descrição, e troca o modo ao tocar', async () => {
    localStorage.setItem('language', 'pt');
    const onChange = vi.fn();
    render(
      <LanguageProvider>
        <ModePicker list value="classic" multiplayer="solo" onChange={onChange} />
      </LanguageProvider>
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(GAME_MODES.map((mode) => MODE_NAMES[mode]));
    expect(buttons[0]).toHaveTextContent(pt.mode_classic_desc);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: MODE_NAMES.survival }));
    expect(onChange).toHaveBeenCalledWith('survival');
  });
});

describe('ModePicker', () => {
  it('renderiza um botão para cada modo de jogo, na ordem de GAME_MODES', () => {
    renderPicker('classic', 'solo');
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(GAME_MODES.length);
    GAME_MODES.forEach((mode, index) => {
      expect(buttons[index].textContent).toContain(MODE_NAMES[mode]);
    });
  });

  it('marca apenas o modo ativo com aria-pressed', () => {
    renderPicker('snippets', 'solo');
    for (const mode of GAME_MODES) {
      expect(modeButton(mode)).toHaveAttribute('aria-pressed', String(mode === 'snippets'));
    }
  });

  it('ordem dos modos: classico, artista, ano, sobrevivencia, trechos e maratona', () => {
    expect(GAME_MODES).toEqual(['classic', 'artist', 'year', 'survival', 'snippets', 'marathon']);
  });

  it('compacto: 3 colunas (2 linhas), so icone e nome, no mesmo formato dos tipos de musica', async () => {
    localStorage.setItem('language', 'pt');
    const onChange = vi.fn();
    const { container } = render(
      <LanguageProvider>
        <ModePicker value="year" multiplayer="solo" onChange={onChange} columns={3} compact />
      </LanguageProvider>
    );
    expect(container.firstElementChild).toHaveClass('grid-cols-3');
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(
      GAME_MODES.map((mode) => MODE_NAMES[mode])
    );
    for (const button of buttons) {
      expect(button).toHaveClass('min-h-[4.75rem]', 'flex-col', 'rounded-2xl', 'border', 'px-2', 'py-2.5');
      expect(button).not.toHaveTextContent(pt.mode_classic_desc);
      expect(button).toHaveAttribute('title');
    }
    expect(modeButton('year')).toHaveAttribute('aria-pressed', 'true');
    expect(modeButton('year')).toHaveClass('bg-candy-yellow');
    await userEvent.setup().click(modeButton('marathon'));
    expect(onChange).toHaveBeenCalledWith('marathon');
  });

  it('oferece apenas os modos informados em `modes`', () => {
    localStorage.setItem('language', 'pt');
    render(
      <LanguageProvider>
        <ModePicker value="classic" multiplayer="solo" onChange={vi.fn()} modes={['classic', 'artist']} />
      </LanguageProvider>
    );
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: pt.mode_survival })).toBeNull();
  });

  it('usa botões grandes da biblioteca de UI (sem o visual antigo)', () => {
    renderPicker('classic', 'solo');
    expect(modeButton('classic').className).toContain('border-ink');
    expect(modeButton('classic').className).toContain('bg-candy-yellow');
    expect(modeButton('artist').className).toContain('bg-white');
  });

  it('em solo todos os modos estão habilitados e o título mostra a descrição', () => {
    renderPicker('classic', 'solo');
    expect(modeButton('survival')).toBeEnabled();
    expect(screen.queryByRole('button', { name: pt.mode_complete })).toBeNull();
    expect(modeButton('artist')).toHaveAttribute('title', pt.mode_artist_desc);
  });

  it('chama onChange com o modo clicado', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker('classic', 'solo');
    await user.click(modeButton('snippets'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('snippets');
  });

  it('no duelo desabilita Sobrevivência e Maratona, com aviso no title, e nao oferece Complete', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker('classic', 'duel');
    expect(modeButton('survival')).toBeDisabled();
    expect(modeButton('marathon')).toBeDisabled();
    expect(modeButton('survival')).toHaveAttribute('title', pt.modeUnavailableMulti);
    expect(screen.queryByRole('button', { name: pt.mode_complete })).toBeNull();
    expect(modeButton('classic')).toBeEnabled();
    expect(modeButton('snippets')).toBeEnabled();
    await user.click(modeButton('survival'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('em revezamento Sobrevivência e Maratona ficam desabilitadas', () => {
    renderPicker('classic', 'turns');
    expect(modeButton('survival')).toBeDisabled();
    expect(modeButton('marathon')).toBeDisabled();
    expect(modeButton('year')).toBeEnabled();
    expect(screen.queryByRole('button', { name: pt.mode_complete })).toBeNull();
  });

  it('mostra a descrição do modo atual quando permitido', () => {
    renderPicker('artist', 'duel');
    expect(screen.getByText(pt.mode_artist_desc)).toBeInTheDocument();
  });

  it('mostra o aviso de indisponível quando o modo atual não é permitido', () => {
    renderPicker('survival', 'duel');
    expect(modeButton('survival')).toHaveAttribute('title', pt.modeUnavailableMulti);
  });

  it('preenche a coluna, mostra o rank e aceita 4 colunas', () => {
    localStorage.setItem('language', 'pt');
    const { container } = render(
      <LanguageProvider>
        <ModePicker
          value="classic"
          multiplayer="solo"
          onChange={vi.fn()}
          fill
          columns={4}
          rank={{ tier: 3, name: 'Ouro', mmr: 1200 }}
        />
      </LanguageProvider>
    );
    expect(container.firstElementChild).toHaveClass('grid-cols-4');
    expect(screen.getAllByText('Ouro').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1200 MMR').length).toBeGreaterThan(0);
  });

  it('lista e compacto desabilitam modos no duelo', () => {
    localStorage.setItem('language', 'pt');
    const { unmount } = render(
      <LanguageProvider>
        <ModePicker list value="classic" multiplayer="duel" onChange={vi.fn()} />
      </LanguageProvider>
    );
    expect(screen.getByRole('button', { name: pt.mode_survival })).toBeDisabled();
    unmount();
    render(
      <LanguageProvider>
        <ModePicker compact value="classic" multiplayer="duel" onChange={vi.fn()} />
      </LanguageProvider>
    );
    expect(screen.getByRole('button', { name: pt.mode_marathon })).toBeDisabled();
    expect(screen.getByRole('button', { name: pt.mode_classic })).toHaveAttribute('title', pt.mode_classic_desc);
  });
});
