export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

/** Compara a resposta digitada com o titulo, tolerando acentos, caixa, pontuacao e pequenos erros. */
export function isCloseEnough(input: string, target: string): boolean {
  const a = normalizeText(input).replace(/ /g, '');
  const b = normalizeText(target).replace(/ /g, '');
  if (!a || !b) return false;
  if (a === b) return true;

  const tolerance = b.length <= 4 ? 0 : b.length <= 9 ? 1 : b.length <= 16 ? 2 : 3;
  return levenshtein(a, b) <= tolerance;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seedKey: string): T[] {
  const random = mulberry32(hashString(seedKey));
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface MaskedChar {
  char: string;
  hidden: boolean;
}

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

export function countLetters(title: string): number {
  return Array.from(title).filter((c) => LETTER_OR_DIGIT.test(c)).length;
}

/**
 * Mascara o titulo mantendo sempre a primeira letra de cada palavra.
 * `progress` (0..1) revela gradualmente ate 60% das letras restantes.
 */
export function maskTitle(title: string, progress: number, seedKey: string): MaskedChar[] {
  const chars = Array.from(title);
  const hideable: number[] = [];

  chars.forEach((char, index) => {
    const isLetter = LETTER_OR_DIGIT.test(char);
    const startsWord = index === 0 || !LETTER_OR_DIGIT.test(chars[index - 1]);
    if (isLetter && !startsWord) hideable.push(index);
  });

  const order = seededShuffle(hideable, seedKey);
  const clamped = Math.max(0, Math.min(1, progress));
  const revealCount = Math.floor(clamped * 0.6 * order.length);
  const revealed = new Set(order.slice(0, revealCount));
  const hiddenSet = new Set(hideable);

  return chars.map((char, index) => ({
    char,
    hidden: hiddenSet.has(index) && !revealed.has(index),
  }));
}
