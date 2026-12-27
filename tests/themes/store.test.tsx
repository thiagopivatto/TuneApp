import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { LanguageProvider } from '../../src/context/LanguageContext';
import ThemeDecor, { themeLayers, type Layer } from '../../src/themes/ThemeDecor';
import ThemePicker from '../../src/themes/ThemePicker';
import {
  THEME_KEY,
  accentColor,
  applyTheme,
  foregroundColor,
  readThemeId,
  setTheme,
  useTheme,
} from '../../src/themes/store';
import { THEME_IDS } from '../../src/themes/themes';

const root = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('language', 'pt');
  document.querySelectorAll('link[id^="theme-fonts-"]').forEach((link) => link.remove());
  act(() => setTheme('arcade'));
  localStorage.removeItem(THEME_KEY);
});

describe('store de tema', () => {
  it('sem nada salvo (ou com valor invalido) o tema e o arcade', () => {
    expect(readThemeId()).toBe('arcade');
    localStorage.setItem(THEME_KEY, 'inexistente');
    expect(readThemeId()).toBe('arcade');
  });

  it('setTheme salva, marca o <html> e troca as variaveis', () => {
    act(() => setTheme('neon'));
    expect(localStorage.getItem(THEME_KEY)).toBe('neon');
    expect(readThemeId()).toBe('neon');
    expect(root.dataset.theme).toBe('neon');
    expect(root.dataset.tone).toBe('dark');
    expect(root.style.getPropertyValue('--c-line')).toBe('0 229 255');
    expect(root.style.getPropertyValue('--k-yellow')).toBe('255 242 0');

    act(() => setTheme('minimal'));
    expect(root.dataset.tone).toBe('light');
    expect(root.style.getPropertyValue('--bw')).toBe('1px');
  });

  it('o tema salvo e aplicado no carregamento', () => {
    localStorage.setItem(THEME_KEY, 'casino');
    applyTheme();
    expect(root.dataset.theme).toBe('casino');
  });

  it('carrega as fontes do tema uma unica vez e nao pede as do arcade', () => {
    act(() => setTheme('doodle'));
    act(() => setTheme('doodle'));
    const links = document.querySelectorAll('link[id="theme-fonts-doodle"]');
    expect(links).toHaveLength(1);
    expect((links[0] as HTMLLinkElement).href).toContain('Gochi+Hand');
    expect(document.getElementById('theme-fonts-arcade')).toBeNull();
  });

  it('atualiza a cor da barra do navegador', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#000000';
    document.head.appendChild(meta);
    act(() => setTheme('vinyl'));
    expect(meta.content).not.toBe('#000000');
    meta.remove();
  });

  it('entrega as cores do tema ativo para canvas', () => {
    expect(accentColor('pink')).toBe('#ff5c9a');
    expect(foregroundColor()).toBe('#ffffff');
    act(() => setTheme('tropical'));
    expect(accentColor('yellow')).toBe('#ffd60a');
    expect(foregroundColor()).not.toBe('#ffffff');
  });

  it('sem armazenamento o tema padrao vale e a troca nao quebra', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('sem armazenamento');
    });
    expect(readThemeId()).toBe('arcade');
    getItem.mockRestore();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('sem armazenamento');
    });
    expect(() => setTheme('neon')).not.toThrow();
    expect(root.dataset.theme).toBe('neon');
    setItem.mockRestore();
  });

  it('useTheme reage a troca', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.themeId).toBe('arcade');
    act(() => result.current.setTheme('lofi'));
    expect(result.current.themeId).toBe('lofi');
    expect(result.current.theme.id).toBe('lofi');
  });
});

describe('ThemePicker', () => {
  const renderPicker = () =>
    render(
      <LanguageProvider>
        <ThemePicker />
      </LanguageProvider>
    );

  it('lista os 31 temas e marca o atual', () => {
    renderPicker();
    const group = screen.getByRole('radiogroup', { name: 'Tema do aplicativo' });
    const options = within(group).getAllByRole('radio');
    expect(options).toHaveLength(31);
    expect(options.map((option) => option.getAttribute('data-theme-option'))).toEqual([...THEME_IDS]);
    expect(screen.getByRole('radio', { name: /Arcade/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('clicar troca o tema do app na hora', () => {
    renderPicker();
    fireEvent.click(screen.getByRole('radio', { name: /Vinil Clássico/ }));
    expect(root.dataset.theme).toBe('vinyl');
    expect(screen.getByRole('radio', { name: /Vinil Clássico/ })).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem(THEME_KEY)).toBe('vinyl');
  });

  it('cada item mostra so o titulo: sem bolinhas de cor, emoji ou descricao', () => {
    renderPicker();
    const group = screen.getByRole('radiogroup', { name: 'Tema do aplicativo' });
    for (const option of within(group).getAllByRole('radio')) {
      expect(option.querySelector('i, [aria-hidden="true"]')).toBeNull();
      expect(option.children).toHaveLength(0);
    }
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('ThemeDecor', () => {
  it('arcade e minimalista nao desenham nada extra', () => {
    expect(render(<ThemeDecor themeId="arcade" animated />).container).toBeEmptyDOMElement();
    expect(render(<ThemeDecor themeId="minimal" animated />).container).toBeEmptyDOMElement();
  });

  it('todos os outros temas desenham a decoracao escondida dos leitores de tela', () => {
    for (const id of THEME_IDS.filter((item) => item !== 'arcade' && item !== 'minimal')) {
      const { container, unmount } = render(<ThemeDecor themeId={id} animated />);
      const decor = container.querySelector('[data-testid="theme-decor"]');
      expect(decor, id).not.toBeNull();
      expect(decor).toHaveAttribute('aria-hidden', 'true');
      expect(decor).toHaveClass(`decor-${id}`, 'decor-anim');
      expect(decor!.children.length, id).toBeGreaterThan(0);
      unmount();
    }
  });

  it('sem animacao nao recebe a classe que liga o movimento', () => {
    const { container } = render(<ThemeDecor themeId="vinyl" animated={false} />);
    expect(container.querySelector('.theme-decor')).not.toHaveClass('decor-anim');
  });

  it('equalizador e estudio desenham barras que reagem aos graves', () => {
    const eq = render(<ThemeDecor themeId="equalizer" animated />);
    expect(eq.container.querySelectorAll('.decor-bars i').length).toBeGreaterThanOrEqual(40);
    eq.unmount();
    const studio = render(<ThemeDecor themeId="studio" animated />);
    expect(studio.container.querySelectorAll('.decor-bars.vu i').length).toBeGreaterThan(10);
  });

  it('camada ou svg desconhecido nao desenha nada', () => {
    const vinyl = themeLayers('vinyl');
    const snapshot = vinyl.slice();
    vinyl.push({ k: 'ghost' } as unknown as Layer);
    vinyl.push({ k: 'svg', n: 'ghost', x: 0, y: 0, s: 10 } as unknown as Layer);
    const { container } = render(<ThemeDecor themeId="vinyl" animated />);
    expect(container.querySelector('[data-testid="theme-decor"]')).not.toBeNull();
    vinyl.splice(0, vinyl.length, ...snapshot);
  });

  it('tema sem camadas nao desenha decoracao', () => {
    expect(themeLayers('desconhecido' as never)).toEqual([]);
  });

  it('camadas sem campos opcionais ainda desenham', () => {
    const vinyl = themeLayers('vinyl');
    const snapshot = vinyl.slice();
    vinyl.push(
      { k: 'glyph', g: '★', x: 10, y: 10, s: 4 },
      { k: 'text', t: 'Hi', x: 20, y: 20, s: 3 },
      { k: 'box', c: 'plain' },
      { k: 'bars', n: 3 },
      { k: 'svg', n: 'disc', x: 1, y: 1, s: 8 },
      { k: 'svg', n: 'wave', x: 0, y: 10, s: 20 }
    );
    const { container } = render(<ThemeDecor themeId="vinyl" animated />);
    expect(container.querySelectorAll('.decor-item').length).toBeGreaterThan(0);
    vinyl.splice(0, vinyl.length, ...snapshot);
  });
});

describe('store sem document', () => {
  it('applyTheme nao quebra quando document nao existe', () => {
    const saved = globalThis.document;
    vi.stubGlobal('document', undefined);
    expect(() => applyTheme('neon')).not.toThrow();
    vi.stubGlobal('document', saved);
  });
});

