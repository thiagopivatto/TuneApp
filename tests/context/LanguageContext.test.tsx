import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LanguageProvider, TranslationKey, useLanguage } from '../../src/context/LanguageContext';
import { translations } from '../../src/i18n/translations';

function wrapper({ children }: { children: React.ReactNode }) {
  return <LanguageProvider>{children}</LanguageProvider>;
}

function setNavigatorLanguage(value: string): void {
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(value);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('LanguageProvider - idioma inicial', () => {
  it.each(['en', 'pt', 'es'] as const)('usa o idioma salvo "%s" no localStorage', (saved) => {
    localStorage.setItem('language', saved);
    setNavigatorLanguage('de-DE');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe(saved);
  });

  it('o idioma salvo tem prioridade sobre o idioma do navegador', () => {
    localStorage.setItem('language', 'es');
    setNavigatorLanguage('pt-BR');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe('es');
  });

  it('detecta portugues pelo navegador (pt-BR, pt, PT-pt)', () => {
    for (const lang of ['pt-BR', 'pt', 'PT-pt']) {
      setNavigatorLanguage(lang);
      const { result, unmount } = renderHook(() => useLanguage(), { wrapper });
      expect(result.current.language).toBe('pt');
      unmount();
      localStorage.clear();
    }
  });

  it('detecta espanhol pelo navegador', () => {
    setNavigatorLanguage('es-AR');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe('es');
  });

  it('usa ingles para outros idiomas do navegador', () => {
    setNavigatorLanguage('fr-FR');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe('en');
  });

  it('usa ingles quando navigator.language esta vazio', () => {
    setNavigatorLanguage('');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe('en');
  });

  it('ignora valor salvo invalido e recorre ao navegador', () => {
    localStorage.setItem('language', 'klingon');
    setNavigatorLanguage('pt-BR');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe('pt');
  });
});

describe('LanguageProvider - persistencia e atributo lang', () => {
  it('persiste o idioma inicial e atualiza <html lang>', () => {
    setNavigatorLanguage('es-ES');
    renderHook(() => useLanguage(), { wrapper });
    expect(localStorage.getItem('language')).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('setLanguage troca o idioma, persiste e atualiza <html lang>', () => {
    setNavigatorLanguage('en-US');
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(document.documentElement.lang).toBe('en');

    act(() => result.current.setLanguage('pt'));

    expect(result.current.language).toBe('pt');
    expect(localStorage.getItem('language')).toBe('pt');
    expect(document.documentElement.lang).toBe('pt');
  });

  it('um novo provider le o idioma persistido pelo anterior', () => {
    setNavigatorLanguage('en-US');
    const first = renderHook(() => useLanguage(), { wrapper });
    act(() => first.result.current.setLanguage('es'));
    first.unmount();

    const second = renderHook(() => useLanguage(), { wrapper });
    expect(second.result.current.language).toBe('es');
  });

  it('renderiza os filhos e reage a mudancas via interface', async () => {
    setNavigatorLanguage('en-US');
    function Probe() {
      const { language, setLanguage, t } = useLanguage();
      return (
        <div>
          <span data-testid="lang">{language}</span>
          <span data-testid="text">{t('ach_first_game')}</span>
          <button onClick={() => setLanguage('pt')}>pt</button>
        </div>
      );
    }
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <Probe />
      </LanguageProvider>
    );
    expect(screen.getByTestId('text')).toHaveTextContent('First Notes');
    await user.click(screen.getByRole('button', { name: 'pt' }));
    expect(screen.getByTestId('lang')).toHaveTextContent('pt');
    expect(screen.getByTestId('text')).toHaveTextContent('Primeiras Notas');
  });
});

describe('LanguageProvider - t()', () => {
  function setup(language: 'en' | 'pt' | 'es') {
    localStorage.setItem('language', language);
    return renderHook(() => useLanguage(), { wrapper }).result;
  }

  it('traduz conforme o idioma ativo', () => {
    expect(setup('en').current.t('ach_first_game')).toBe('First Notes');
    expect(setup('pt').current.t('ach_first_game')).toBe('Primeiras Notas');
    expect(setup('es').current.t('ach_first_game')).toBe('Primeras Notas');
  });

  it('interpola parametros textuais e numericos', () => {
    const { t } = setup('en').current;
    expect(t('questionOf', { n: 3, total: 10 })).toBe('Question 3 of 10');
    expect(t('winnerIs', { name: 'Ana' })).toBe('Ana wins!');
  });

  it('interpola todas as ocorrencias do mesmo placeholder', () => {
    const original = translations.en.roundNumber;
    (translations.en as Record<string, string>).roundNumber = '{n}-{n}';
    try {
      expect(setup('en').current.t('roundNumber', { n: 4 })).toBe('4-4');
    } finally {
      (translations.en as Record<string, string>).roundNumber = original;
    }
  });

  it('interpola 0 e string vazia como valores validos', () => {
    const { t } = setup('en').current;
    expect(t('questionOf', { n: 0, total: '' })).toBe('Question 0 of ');
  });

  it('mantem o placeholder quando o parametro nao foi informado', () => {
    const { t } = setup('en').current;
    expect(t('questionOf', { n: 2 })).toBe('Question 2 of {total}');
    expect(t('questionOf', {})).toBe('Question {n} of {total}');
  });

  it('sem params devolve o texto cru com os placeholders', () => {
    expect(setup('pt').current.t('questionOf')).toBe(translations.pt.questionOf);
  });

  it('ignora parametros extras e nao altera textos sem placeholders', () => {
    const { t } = setup('en').current;
    expect(t('ach_first_game', { n: 1 })).toBe('First Notes');
  });

  it('recorre ao ingles quando a chave falta no idioma ativo', () => {
    const dict = translations.pt as Record<string, string>;
    const original = dict.ach_first_game;
    delete dict.ach_first_game;
    try {
      expect(setup('pt').current.t('ach_first_game')).toBe('First Notes');
    } finally {
      dict.ach_first_game = original;
    }
  });

  it('devolve a propria chave quando ela nao existe em nenhum idioma', () => {
    const { t } = setup('pt').current;
    expect(t('chave_inexistente' as TranslationKey)).toBe('chave_inexistente');
    expect(t('chave_{n}' as TranslationKey, { n: 1 })).toBe('chave_1');
  });
});

describe('useLanguage fora do provider', () => {
  it('lanca erro explicativo', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useLanguage())).toThrow('useLanguage must be used within a LanguageProvider');
    spy.mockRestore();
  });
});
