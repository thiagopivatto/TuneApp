import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LanguageSelector from '../../src/components/LanguageSelector';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { renderWithProviders } from '../helpers/g8-render';

const languageState = vi.hoisted(() => ({ language: 'en' as string }));
vi.mock('../../src/context/LanguageContext', async () => {
  const actual = await vi.importActual<typeof import('../../src/context/LanguageContext')>(
    '../../src/context/LanguageContext'
  );
  return {
    ...actual,
    useLanguage: () => {
      const real = actual.useLanguage();
      if (languageState.language === 'fr') {
        return { ...real, language: 'fr' };
      }
      return real;
    },
  };
});

function flag(name: RegExp | string): HTMLElement {
  return screen.getByRole('button', { name });
}

describe('LanguageSelector', () => {
  beforeEach(() => {
    languageState.language = 'en';
  });

  it('mostra só a bandeira atual e abre as três ao clicar', async () => {
    const user = userEvent.setup();
    localStorage.setItem('language', 'pt');
    renderWithProviders(<LanguageSelector />);
    const group = screen.getByRole('group', { name: 'Idioma' });
    expect(group.querySelectorAll('svg')).toHaveLength(1);
    expect(flag('Português')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument();

    await user.click(flag('Português'));
    expect(group.querySelectorAll('svg')).toHaveLength(3);
    expect(flag('Português')).toHaveAttribute('aria-pressed', 'true');
    expect(flag('English')).toHaveAttribute('aria-pressed', 'false');
    expect(flag('Español')).toHaveAttribute('aria-pressed', 'false');
  });

  it('escolher uma bandeira troca o idioma e fecha', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSelector />);
    expect(flag('English')).toHaveAttribute('aria-pressed', 'true');

    await user.click(flag('English'));
    await user.click(flag('Español'));
    expect(localStorage.getItem('language')).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    expect(screen.getByRole('group').querySelectorAll('svg')).toHaveLength(1);
    expect(flag('Español')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument();

    await user.click(flag('Español'));
    await user.click(flag('Português'));
    expect(flag('Português')).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('language')).toBe('pt');
    expect(document.documentElement.lang).toBe('pt');
  });

  it('clicar no idioma ja selecionado mantem a escolha e fecha', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSelector />);
    await user.click(flag('English'));
    await user.click(flag('English'));
    expect(localStorage.getItem('language')).toBe('en');
    expect(flag('English')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('group').querySelectorAll('svg')).toHaveLength(1);
  });

  it('idioma desconhecido cai na primeira bandeira da lista', () => {
    languageState.language = 'fr';
    render(
      <LanguageProvider>
        <LanguageSelector />
      </LanguageProvider>
    );
    expect(flag('Português')).toBeInTheDocument();
  });

  it('clicar fora fecha as bandeiras', async () => {
    const user = userEvent.setup();
    localStorage.setItem('language', 'pt');
    renderWithProviders(<LanguageSelector />);
    await user.click(flag('Português'));
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument();
    await user.click(document.body);
    expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument();
    expect(localStorage.getItem('language')).toBe('pt');
  });
});
