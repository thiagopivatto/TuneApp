import { countLetters, isCloseEnough, levenshtein, maskTitle, normalizeText } from '../../src/game/text';

describe('normalizeText', () => {
  it('remove acentos e converte para minusculas', () => {
    expect(normalizeText('Beyoncé')).toBe('beyonce');
    expect(normalizeText('ÁÉÍÓÚ ção')).toBe('aeiou cao');
  });

  it('troca & por "and" e colapsa pontuacao em espacos simples', () => {
    expect(normalizeText('Simon & Garfunkel')).toBe('simon and garfunkel');
    expect(normalizeText('Jay-Z!!!  (Remix)')).toBe('jay z remix');
  });

  it('remove espacos nas pontas e preserva digitos', () => {
    expect(normalizeText('  7 Rings  ')).toBe('7 rings');
  });

  it('retorna string vazia quando so ha simbolos', () => {
    expect(normalizeText('?!...')).toBe('');
    expect(normalizeText('')).toBe('');
  });
});

describe('levenshtein', () => {
  it('retorna 0 para strings iguais', () => {
    expect(levenshtein('abc', 'abc')).toBe(0);
    expect(levenshtein('', '')).toBe(0);
  });

  it('retorna o tamanho da outra string quando uma delas e vazia', () => {
    expect(levenshtein('', 'abcd')).toBe(4);
    expect(levenshtein('abc', '')).toBe(3);
  });

  it('conta insercao, remocao e substituicao', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('abc', 'abcd')).toBe(1);
    expect(levenshtein('abcd', 'abc')).toBe(1);
    expect(levenshtein('abc', 'axc')).toBe(1);
  });

  it('e simetrica', () => {
    expect(levenshtein('flaw', 'lawn')).toBe(levenshtein('lawn', 'flaw'));
  });
});

describe('isCloseEnough', () => {
  it('aceita resposta identica ignorando caixa, acentos, espacos e pontuacao', () => {
    expect(isCloseEnough('Beyoncé', 'beyonce')).toBe(true);
    expect(isCloseEnough('jay z', 'Jay-Z')).toBe(true);
    expect(isCloseEnough('simon and garfunkel', 'Simon & Garfunkel')).toBe(true);
  });

  it('rejeita entrada ou alvo vazios (apos normalizar)', () => {
    expect(isCloseEnough('', 'abc')).toBe(false);
    expect(isCloseEnough('abc', '')).toBe(false);
    expect(isCloseEnough('???', 'abc')).toBe(false);
    expect(isCloseEnough('abc', '!!!')).toBe(false);
  });

  it('nao tolera erros em alvos de ate 4 caracteres', () => {
    expect(isCloseEnough('abcd', 'abcd')).toBe(true);
    expect(isCloseEnough('abce', 'abcd')).toBe(false);
  });

  it('tolera 1 erro em alvos de 5 a 9 caracteres', () => {
    expect(isCloseEnough('abcdx', 'abcde')).toBe(true);
    expect(isCloseEnough('abcxx', 'abcde')).toBe(false);
    expect(isCloseEnough('abcdefghx', 'abcdefghi')).toBe(true);
    expect(isCloseEnough('abcdefgxx', 'abcdefghi')).toBe(false);
  });

  it('tolera 2 erros em alvos de 10 a 16 caracteres', () => {
    expect(isCloseEnough('abcdefghxx', 'abcdefghij')).toBe(true);
    expect(isCloseEnough('abcdefgxxx', 'abcdefghij')).toBe(false);
    expect(isCloseEnough('abcdefghijklmnxx', 'abcdefghijklmnop')).toBe(true);
    expect(isCloseEnough('abcdefghijklmxxx', 'abcdefghijklmnop')).toBe(false);
  });

  it('tolera 3 erros em alvos acima de 16 caracteres', () => {
    expect(isCloseEnough('abcdefghijklmnopqxxx', 'abcdefghijklmnopqrs')).toBe(true);
    expect(isCloseEnough('abcdefghijklmnopxxxx', 'abcdefghijklmnopqrs')).toBe(false);
  });
});

describe('countLetters', () => {
  it('conta apenas letras e digitos (inclusive acentuados)', () => {
    expect(countLetters('Hello, World! 123')).toBe(13);
    expect(countLetters('Ação')).toBe(4);
  });

  it('retorna 0 para vazio ou so pontuacao', () => {
    expect(countLetters('')).toBe(0);
    expect(countLetters(' - ! ')).toBe(0);
  });
});

describe('maskTitle', () => {
  const title = 'Bohemian Rhapsody - Remastered 2011';

  it('retorna um item por caractere preservando o texto original', () => {
    const masked = maskTitle(title, 0, 'seed');
    expect(masked).toHaveLength(Array.from(title).length);
    expect(masked.map((m) => m.char).join('')).toBe(title);
  });

  it('nunca oculta a primeira letra de cada palavra nem simbolos/espacos', () => {
    const masked = maskTitle(title, 0, 'seed');
    const hiddenChars = masked.filter((m) => m.hidden).map((m) => m.char);
    expect(hiddenChars.every((c) => /[\p{L}\p{N}]/u.test(c))).toBe(true);
    // Primeiras letras: B, R, R, 2
    [0, 9, 20, 31].forEach((i) => expect(masked[i].hidden).toBe(false));
    expect(masked[title.indexOf('-')].hidden).toBe(false);
    expect(masked[title.indexOf(' ')].hidden).toBe(false);
  });

  it('com progresso 0 oculta todas as letras ocultaveis', () => {
    const masked = maskTitle(title, 0, 'seed');
    // Total de letras/digitos menos 4 primeiras letras de palavra
    expect(masked.filter((m) => m.hidden)).toHaveLength(countLetters(title) - 4);
  });

  it('com progresso 1 revela no maximo 60% das letras ocultaveis', () => {
    const total = countLetters(title) - 4;
    const masked = maskTitle(title, 1, 'seed');
    const hidden = masked.filter((m) => m.hidden).length;
    expect(hidden).toBe(total - Math.floor(0.6 * total));
  });

  it('revela progressivamente (mais progresso => menos letras ocultas)', () => {
    const hidden = (p: number) => maskTitle(title, p, 'seed').filter((m) => m.hidden).length;
    expect(hidden(0.25)).toBeLessThanOrEqual(hidden(0));
    expect(hidden(0.5)).toBeLessThanOrEqual(hidden(0.25));
    expect(hidden(1)).toBeLessThan(hidden(0));
  });

  it('limita o progresso ao intervalo 0..1', () => {
    expect(maskTitle(title, -5, 'seed')).toEqual(maskTitle(title, 0, 'seed'));
    expect(maskTitle(title, 99, 'seed')).toEqual(maskTitle(title, 1, 'seed'));
  });

  it('e deterministico para a mesma semente e varia entre sementes', () => {
    const a = maskTitle(title, 0.8, 'seed-a');
    expect(maskTitle(title, 0.8, 'seed-a')).toEqual(a);
    const hiddenPositions = (seed: string) =>
      maskTitle(title, 0.8, seed)
        .map((m, i) => (m.hidden ? i : -1))
        .filter((i) => i >= 0)
        .join(',');
    const variants = new Set(['s1', 's2', 's3', 's4', 's5'].map(hiddenPositions));
    expect(variants.size).toBeGreaterThan(1);
  });

  it('lida com titulo vazio e titulos sem letras ocultaveis', () => {
    expect(maskTitle('', 0.5, 'x')).toEqual([]);
    expect(maskTitle('A', 0, 'x')).toEqual([{ char: 'A', hidden: false }]);
    expect(maskTitle('Ab', 0, 'x')).toEqual([
      { char: 'A', hidden: false },
      { char: 'b', hidden: true },
    ]);
  });

  it('trata pares substitutos (emoji) como um caractere unico', () => {
    const masked = maskTitle('Hi 🎵', 0, 'x');
    expect(masked.map((m) => m.char)).toEqual(['H', 'i', ' ', '🎵']);
    expect(masked[3].hidden).toBe(false);
  });
});
