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
});
