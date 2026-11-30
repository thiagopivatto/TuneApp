/** Utilitários de cor dos temas: misturar, medir contraste e corrigir quando faltar. */

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  const part = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Tripla "r g b" usada nas variáveis CSS (`rgb(var(--c-x) / <alpha>)`). */
export function triplet(hex: string): string {
  return hexToRgb(hex).join(' ');
}

export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste WCAG (1 a 21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** Escurece (ou clareia) `color` ate ter `min` de contraste com `against`. */
export function ensureContrast(color: string, against: string, min: number): string {
  if (contrast(color, against) >= min) return color;
  // Anda para o lado que se afasta do fundo.
  const target = luminance(against) > 0.4 ? '#000000' : '#ffffff';
  for (let step = 1; step <= 20; step++) {
    const next = mix(color, target, step / 20);
    if (contrast(next, against) >= min) return next;
  }
  return target;
}

const DARK_TEXT = '#14101f';
const LIGHT_TEXT = '#ffffff';

/** Texto que fica legível em cima de `bg`: o escuro ou o claro, o que contrastar mais. */
export function readableOn(bg: string): string {
  return contrast(DARK_TEXT, bg) >= contrast(LIGHT_TEXT, bg) ? DARK_TEXT : LIGHT_TEXT;
}
