import { contrast, ensureContrast, mix, readableOn, triplet } from './color';
import { ThemeAccents, ThemeDef, ThemeFont, ThemeRadius, ThemeShadow } from './themes';

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
/** Quanto cada degrau da rampa de texto se aproxima da cor do texto. */
const TEXT_MIX: Record<number, number> = { 50: 0.06, 100: 0.12, 200: 0.25, 300: 0.4, 400: 0.55, 500: 0.7, 600: 0.8, 700: 0.88, 800: 0.94, 900: 1 };
const BG_MIX: Record<number, number> = { 50: 0.05, 100: 0.12, 200: 0.26, 300: 0.42, 400: 0.6 };

const RADIUS: Record<ThemeRadius, [string, string, string]> = {
  square: ['0px', '0px', '0px'],
  sharp: ['0.375rem', '0.3rem', '0.25rem'],
  soft: ['1.5rem', '1rem', '0.75rem'],
  round: ['2rem', '1.4rem', '1rem'],
  bubble: ['2.4rem', '1.8rem', '1.25rem'],
};

const SHADOW = (kind: ThemeShadow): [string, string, string] => {
  switch (kind) {
    case 'hard':
      return ['0 5px 0 0 rgb(var(--c-shadow))', '0 3px 0 0 rgb(var(--c-shadow))', '0 8px 0 0 rgb(var(--c-shadow))'];
    case 'offset':
      return ['5px 5px 0 0 rgb(var(--c-shadow))', '3px 3px 0 0 rgb(var(--c-shadow))', '8px 8px 0 0 rgb(var(--c-shadow))'];
    case 'soft':
      return [
        '0 10px 28px -8px rgb(var(--c-shadow) / 0.45)',
        '0 5px 16px -6px rgb(var(--c-shadow) / 0.4)',
        '0 18px 44px -10px rgb(var(--c-shadow) / 0.5)',
      ];
    case 'glow':
      return [
        '0 0 14px 1px rgb(var(--c-glow) / 0.55)',
        '0 0 8px 0 rgb(var(--c-glow) / 0.5)',
        '0 0 28px 3px rgb(var(--c-glow) / 0.6)',
      ];
    default:
      return ['0 1px 2px 0 rgb(var(--c-shadow) / 0.12)', '0 1px 1px 0 rgb(var(--c-shadow) / 0.1)', '0 4px 14px 0 rgb(var(--c-shadow) / 0.1)'];
  }
};

function fontStack(font: ThemeFont, kind: 'display' | 'body'): string {
  return `'${font.family}', ${kind === 'display' ? "'Nunito', " : ''}system-ui, sans-serif`;
}

/** Endereco do Google Fonts com as duas familias do tema. */
export function fontsUrl(def: ThemeDef): string | null {
  const families = new Map<string, string>();
  for (const font of [def.display, def.body]) {
    const previous = families.get(font.family);
    families.set(font.family, previous ?? font.weights ?? '');
  }
  const parts = [...families.entries()].map(([name, weights]) => {
    const family = name.replace(/ /g, '+');
    return weights ? `family=${family}:wght@${weights}` : `family=${family}`;
  });
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
}

export interface ResolvedTheme {
  vars: Record<string, string>;
  /** Cores finais (ja corrigidas) usadas nos testes e na previa. */
  colors: {
    page: [string, string, string];
    surface: string;
    surfaceOnPage: string;
    ink: string;
    fg: string;
    line: string;
    accents: Record<string, string>;
    bg: Record<number, string>;
    text: Record<number, string>;
    on: Record<string, string>;
  };
}

/**
 * Converte o tema em variaveis CSS. O contraste e garantido aqui: texto sobre o fundo,
 * texto sobre os cartoes e texto sobre cada cor de destaque nunca ficam abaixo do minimo.
 */
export function resolveTheme(def: ThemeDef): ResolvedTheme {
  const dark = def.tone === 'dark';
  const rawFg = def.fg ?? (dark ? '#ffffff' : '#111111');

  // Fundo: cada parada do degrade precisa contrastar com o texto do fundo.
  const page = def.page.map((stop) => ensureContrast(stop, rawFg, 4.5)) as [string, string, string];
  const fg = rawFg;

  // Cartoes (com vidro, vale a cor que aparece depois de misturar com o fundo).
  const alpha = def.surfaceAlpha ?? 1;
  const surface = def.surface;
  const surfaceOnPage = alpha < 1 ? mix(page[1], surface, alpha) : surface;
  const surfaceWorst = alpha < 1 ? (dark ? mix(page[0], surface, alpha) : mix(page[2], surface, alpha)) : surface;
  const ink = ensureContrast(ensureContrast(def.ink, surfaceOnPage, 7), surfaceWorst, 7);
  const paper = def.paper ?? mix(surface, page[0], 0.06);

  // Rampa de fundo: do tom do cartao ao tom mais profundo da pagina.
  const bg: Record<number, string> = {};
  if (def.ramp) {
    for (const step of STEPS) bg[step] = def.ramp[step];
  } else {
    for (const step of [50, 100, 200, 300, 400]) bg[step] = mix(surfaceOnPage, page[0], BG_MIX[step]);
    bg[500] = page[0];
    bg[600] = page[1];
    bg[700] = mix(page[1], page[2], 0.5);
    bg[800] = page[2];
    bg[900] = ensureContrast(mix(page[2], dark ? '#000000' : ink, dark ? 0.4 : 0.12), fg, 4.5);
  }

  // Rampa de texto: do tom do cartao ao da tinta, sempre legivel nos degraus fortes.
  const text: Record<number, string> = {};
  for (const step of STEPS) {
    if (def.ramp) {
      text[step] = def.ramp[step];
      continue;
    }
    let color = mix(surfaceOnPage, ink, TEXT_MIX[step]);
    if (step >= 500) color = ensureContrast(color, surfaceOnPage, 4.5);
    text[step] = color;
  }

  const accents = { ...def.accents } as Record<string, string>;
  const on: Record<string, string> = {};
  for (const [name, color] of Object.entries(accents)) {
    const forced = def.on?.[name as keyof ThemeAccents];
    if (forced) {
      on[name] = forced;
      continue;
    }
    // Cor de meio-tom: escolhe o texto e ajusta o destaque ate dar 4.5:1.
    const text = readableOn(color);
    on[name] = text;
    accents[name] = ensureContrast(color, text, 4.5);
  }

  const radius = RADIUS[def.radius];
  const shadows = SHADOW(def.shadow);
  const glow = def.glow ?? accents.pink;
  const shadowColor = def.shadowColor ?? (def.line === def.ink ? ink : def.line);

  const vars: Record<string, string> = {
    '--c-ink': triplet(ink),
    '--c-line': triplet(def.line),
    '--c-shadow': triplet(shadowColor),
    '--c-glow': triplet(glow),
    '--c-paper': triplet(paper),
    '--c-surface': triplet(surface),
    '--surface-a': String(alpha),
    '--c-fg': triplet(fg),
    '--c-scrim': triplet(def.scrim ?? (dark ? ensureContrast(page[2], '#ffffff', 12) : '#1d1147')),
    '--page-1': triplet(page[0]),
    '--page-2': triplet(page[1]),
    '--page-3': triplet(page[2]),
    '--dots': triplet(fg),
    '--dots-o': def.plainBackground ? '0' : '0.12',
    '--orb-o': def.plainBackground ? '0' : '1',
    '--sh-pop': shadows[0],
    '--sh-pop-sm': shadows[1],
    '--sh-pop-lg': shadows[2],
    '--r-3xl': radius[0],
    '--r-2xl': radius[1],
    '--r-xl': radius[2],
    '--bw': `${def.border}px`,
    '--font-display': fontStack(def.display, 'display'),
    '--font-body': fontStack(def.body, 'body'),
  };
  for (const step of STEPS) {
    vars[`--g-${step}`] = triplet(bg[step]);
    vars[`--t-${step}`] = triplet(text[step]);
  }
  for (const [name, color] of Object.entries(accents)) {
    vars[`--k-${name}`] = triplet(color);
    vars[`--on-${name}`] = triplet(on[name]);
  }

  return {
    vars,
    colors: { page, surface, surfaceOnPage, ink, fg, line: def.line, accents, bg, text, on },
  };
}

/** Menor contraste entre o texto e uma lista de fundos (usado nos testes). */
export function worstContrast(text: string, backgrounds: string[]): number {
  return Math.min(...backgrounds.map((color) => contrast(text, color)));
}
