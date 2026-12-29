import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { contrast, ensureContrast, hexToRgb, mix, readableOn, rgbToHex, triplet } from '../../src/themes/color';
import { fontsUrl, resolveTheme, worstContrast } from '../../src/themes/resolve';
import { DEFAULT_THEME, THEMES, THEME_IDS, THEME_LIST, isThemeId } from '../../src/themes/themes';
import { translations } from '../../src/i18n/translations';
import { themeLayers } from '../../src/themes/ThemeDecor';

const REQUESTED = [
  'vinyl', 'cassette', 'jukebox', 'fm_radio', 'studio', 'stage', 'neon', 'minimal', 'glass', 'elegant',
  'equalizer', 'scifi', 'cartoon', 'doodle', 'pixel', 'comic', 'kawaii', 'zine', 'metal', 'medieval',
  'steampunk', 'graffiti', 'gothic', 'vaporwave', 'lofi', 'tropical', 'boho', 'watercolor', 'brutalism', 'casino',
];

describe('cores', () => {
  it('converte hex, mistura e mede contraste', () => {
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(hexToRgb('#1d1147')).toEqual([29, 17, 71]);
    expect(rgbToHex([255, 0, 128])).toBe('#ff0080');
    expect(triplet('#ff5c9a')).toBe('255 92 154');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrast('#777777', '#777777')).toBe(1);
  });

  it('ensureContrast corrige para os dois lados e nao mexe no que ja serve', () => {
    expect(ensureContrast('#000000', '#ffffff', 7)).toBe('#000000');
    expect(contrast(ensureContrast('#bbbbbb', '#ffffff', 4.5), '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ensureContrast('#444444', '#111111', 4.5), '#111111')).toBeGreaterThanOrEqual(4.5);
    expect(ensureContrast('#777777', '#777777', 21)).toMatch(/^#(0{6}|f{6})$/);
  });

  it('readableOn escolhe texto claro ou escuro', () => {
    expect(readableOn('#111111')).toBe('#ffffff');
    expect(readableOn('#ffffff')).not.toBe('#ffffff');
  });
});

describe('catalogo de temas', () => {
  it('tem o arcade e os 30 temas pedidos, sem repetir', () => {
    expect(THEME_IDS).toHaveLength(31);
    expect(new Set(THEME_IDS).size).toBe(31);
    expect(DEFAULT_THEME).toBe('arcade');
    for (const id of REQUESTED) expect(THEME_IDS).toContain(id);
    expect(THEME_LIST.map((theme) => theme.id)).toEqual([...THEME_IDS]);
    for (const id of THEME_IDS) expect(THEMES[id].id).toBe(id);
  });

  it('isThemeId valida', () => {
    expect(isThemeId('neon')).toBe(true);
    expect(isThemeId('nope')).toBe(false);
    expect(isThemeId(null)).toBe(false);
  });

  it('todo tema tem nome e descricao em en, pt e es', () => {
    for (const lang of ['en', 'pt', 'es'] as const) {
      const dict = translations[lang] as Record<string, string>;
      for (const id of THEME_IDS) {
        expect(dict[`theme_${id}`], `${lang} theme_${id}`).toBeTruthy();
        expect(dict[`themeDesc_${id}`], `${lang} themeDesc_${id}`).toBeTruthy();
      }
    }
  });

  it('todo tema (menos arcade e minimalista) tem decoracao propria', () => {
    for (const id of THEME_IDS) {
      if (id === 'arcade' || id === 'minimal') {
        expect(themeLayers(id)).toHaveLength(0);
      } else {
        expect(themeLayers(id).length, id).toBeGreaterThan(0);
      }
    }
  });

  it('as fontes de cada tema vem do Google Fonts', () => {
    for (const def of THEME_LIST) {
      const url = fontsUrl(def) as string;
      expect(url).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?family=/);
      expect(url).toContain(def.display.family.replace(/ /g, '+'));
      expect(url).toContain(def.body.family.replace(/ /g, '+'));
      expect(url.endsWith('&display=swap')).toBe(true);
    }
  });
});

describe('contraste e variaveis de cada tema', () => {
  const base = Object.keys(resolveTheme(THEMES.arcade).vars).sort();

  for (const id of THEME_IDS) {
    describe(id, () => {
      const { vars, colors } = resolveTheme(THEMES[id]);

      it('define as mesmas variaveis do arcade', () => {
        expect(Object.keys(vars).sort()).toEqual(base);
        for (const value of Object.values(vars)) expect(value).toBeTruthy();
      });

      it('texto do fundo legivel em todo o degrade (4.5:1)', () => {
        for (const stop of colors.page) expect(contrast(colors.fg, stop)).toBeGreaterThanOrEqual(4.5);
        for (const step of [500, 600, 700, 800, 900]) {
          expect(contrast(colors.fg, colors.bg[step]), `grape-${step}`).toBeGreaterThanOrEqual(4.5);
        }
      });

      it('texto dos cartoes legivel (7:1) e a rampa de texto forte tambem (4.5:1)', () => {
        expect(contrast(colors.ink, colors.surfaceOnPage)).toBeGreaterThanOrEqual(7);
        for (const step of [500, 600, 700, 800, 900]) {
          expect(contrast(colors.text[step], colors.surfaceOnPage), `text-grape-${step}`).toBeGreaterThanOrEqual(4.5);
        }
      });

      it('texto sobre cada cor de destaque tem contraste', () => {
        const minimum = id === 'arcade' ? 2.8 : 4.5;
        for (const [name, color] of Object.entries(colors.accents)) {
          expect(contrast(colors.on[name], color), `${id} ${name}`).toBeGreaterThanOrEqual(minimum);
        }
      });
    });
  }

  it('o vidro fosco mede o contraste pelo pior fundo possivel', () => {
    const { colors } = resolveTheme(THEMES.glass);
    for (const stop of THEMES.glass.page) {
      const composite = mix(stop, THEMES.glass.surface, THEMES.glass.surfaceAlpha ?? 1);
      expect(contrast(colors.ink, composite)).toBeGreaterThanOrEqual(7);
    }
  });

  it('o arcade resolve exatamente os valores padrao do index.css', () => {
    const css = readFileSync(resolve(__dirname, '../../src/index.css'), 'utf8');
    const rootBlocks = [...css.matchAll(/:root\s*\{([\s\S]*?)\n\}/g)].map((match) => match[1]);
    const declared = new Map<string, string>();
    for (const block of rootBlocks) {
      for (const line of block.split('\n')) {
        const match = line.trim().match(/^(--[\w-]+):\s*(.+);$/);
        if (match) declared.set(match[1], match[2].trim());
      }
    }
    const { vars } = resolveTheme(THEMES.arcade);
    expect(declared.size).toBeGreaterThan(50);
    for (const [name, value] of Object.entries(vars)) expect(declared.get(name), name).toBe(value);
  });

  it('sem fg usa branco no escuro e quase preto no claro', () => {
    const dark = resolveTheme({ ...THEMES.arcade, fg: undefined });
    expect(dark.colors.fg).toBe('#ffffff');
    const light = resolveTheme({ ...THEMES.minimal, fg: undefined });
    expect(light.colors.fg).toBe('#111111');
  });

  it('tema claro com vidro mistura o cartao com a ultima parada do fundo', () => {
    const { colors } = resolveTheme({ ...THEMES.minimal, surfaceAlpha: 0.5 });
    expect(contrast(colors.ink, colors.surfaceOnPage)).toBeGreaterThanOrEqual(7);
  });

  it('worstContrast devolve o menor contraste da lista de fundos', () => {
    expect(worstContrast('#000000', ['#ffffff', '#000000'])).toBe(1);
    expect(worstContrast('#000000', ['#ffffff'])).toBeCloseTo(21, 0);
  });

  it('temas claros usam texto escuro no fundo e os escuros, texto claro', () => {
    for (const def of THEME_LIST) {
      const { colors } = resolveTheme(def);
      if (def.tone === 'light') expect(contrast(colors.fg, '#000000')).toBeLessThan(contrast(colors.fg, '#ffffff'));
      else expect(contrast(colors.fg, '#ffffff')).toBeLessThan(contrast(colors.fg, '#000000'));
    }
  });
});
