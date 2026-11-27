import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LanguageSelector from '../../src/components/LanguageSelector';
import { renderWithProviders } from '../helpers/g8-render';

describe('LanguageSelector', () => {
  it('lista os tres idiomas e reflete o idioma salvo', () => {
    localStorage.setItem('language', 'pt');
    renderWithProviders(<LanguageSelector />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('pt');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['English', 'Português', 'Español']);
    expect(screen.getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['en', 'pt', 'es']);
  });

  it('trocar o idioma atualiza o contexto, o localStorage e document.documentElement.lang', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSelector />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('en');

    await user.selectOptions(select, 'es');
    expect(select.value).toBe('es');
    expect(localStorage.getItem('language')).toBe('es');
    expect(document.documentElement.lang).toBe('es');

    await user.selectOptions(select, 'pt');
    expect(select.value).toBe('pt');
    expect(localStorage.getItem('language')).toBe('pt');
    expect(document.documentElement.lang).toBe('pt');
  });
});
