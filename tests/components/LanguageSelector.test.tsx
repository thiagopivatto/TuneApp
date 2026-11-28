import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LanguageSelector from '../../src/components/LanguageSelector';
import { renderWithProviders } from '../helpers/g8-render';

function flag(name: RegExp | string): HTMLElement {
  return screen.getByRole('button', { name });
}

describe('LanguageSelector', () => {
  it('mostra as tres bandeiras e marca o idioma salvo', () => {
    localStorage.setItem('language', 'pt');
    renderWithProviders(<LanguageSelector />);
    const group = screen.getByRole('group', { name: 'Idioma' });
    expect(group.querySelectorAll('svg')).toHaveLength(3);
    expect(flag('Português')).toHaveAttribute('aria-pressed', 'true');
    expect(flag('English')).toHaveAttribute('aria-pressed', 'false');
    expect(flag('Español')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('um clique troca o idioma, o localStorage e o lang do documento', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSelector />);
    expect(flag('English')).toHaveAttribute('aria-pressed', 'true');

    await user.click(flag('Español'));
    expect(flag('Español')).toHaveAttribute('aria-pressed', 'true');
    expect(flag('English')).toHaveAttribute('aria-pressed', 'false');
    expect(localStorage.getItem('language')).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    expect(screen.getByRole('group', { name: 'Idioma' })).toBeInTheDocument();

    await user.click(flag('Português'));
    expect(flag('Português')).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('language')).toBe('pt');
    expect(document.documentElement.lang).toBe('pt');
  });

  it('clicar no idioma ja selecionado mantem a escolha', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSelector />);
    await user.click(flag('English'));
    expect(localStorage.getItem('language')).toBe('en');
    expect(flag('English')).toHaveAttribute('aria-pressed', 'true');
  });
});
