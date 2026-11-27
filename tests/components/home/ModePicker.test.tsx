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
    const names = screen.getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(GAME_MODES.map((m) => `${['🎧', '🎤', '⌨️', '✂️', '❤️'][GAME_MODES.indexOf(m)]}${MODE_NAMES[m]}`));
  });

  it('marca apenas o modo ativo com aria-pressed', () => {
    renderPicker('snippets', 'solo');
    for (const mode of GAME_MODES) {
      expect(modeButton(mode)).toHaveAttribute('aria-pressed', String(mode === 'snippets'));
    }
  });

  it('o último modo (quantidade ímpar) ocupa duas colunas', () => {
    renderPicker('classic', 'solo');
    expect(modeButton('survival').className).toContain('col-span-2');
    expect(modeButton('classic').className).not.toContain('col-span-2');
  });

  it('em solo todos os modos estão habilitados e o título mostra a descrição', () => {
    renderPicker('classic', 'solo');
    expect(modeButton('survival')).toBeEnabled();
    expect(modeButton('complete')).toBeEnabled();
    expect(modeButton('artist')).toHaveAttribute('title', pt.mode_artist_desc);
  });

  it('chama onChange com o modo clicado', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker('classic', 'solo');
    await user.click(modeButton('complete'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('complete');
  });

  it('no duelo desabilita Sobrevivência e Complete o Título, com aviso no title', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker('classic', 'duel');
    for (const mode of ['survival', 'complete'] as GameMode[]) {
      expect(modeButton(mode)).toBeDisabled();
      expect(modeButton(mode)).toHaveAttribute('title', pt.modeUnavailableMulti);
    }
    expect(modeButton('classic')).toBeEnabled();
    expect(modeButton('snippets')).toBeEnabled();
    await user.click(modeButton('survival'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('em revezamento apenas Sobrevivência fica desabilitada', () => {
    renderPicker('classic', 'turns');
    expect(modeButton('survival')).toBeDisabled();
    expect(modeButton('complete')).toBeEnabled();
  });

  it('mostra a descrição do modo atual quando permitido', () => {
    renderPicker('artist', 'duel');
    expect(screen.getByText(pt.mode_artist_desc, { selector: 'p' })).toBeInTheDocument();
  });

  it('mostra o aviso de indisponível quando o modo atual não é permitido', () => {
    renderPicker('survival', 'duel');
    expect(screen.getByText(pt.modeUnavailableMulti, { selector: 'p' })).toBeInTheDocument();
  });
});
