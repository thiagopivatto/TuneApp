import { GENRE_FAMILIES, QUICK_PICKS, genreSource, genreStrategy, searchGenreCatalog } from '../../src/services/genres';

describe('catalogo de generos', () => {
  it('genreSource monta a fonte do tipo genre', () => {
    expect(genreSource({ id: 'rock', name: 'Rock', emoji: '🎸' })).toEqual({
      id: 'rock',
      type: 'genre',
      name: 'Rock',
      emoji: '🎸',
    });
  });

  it('genreStrategy devolve a regra do id ou undefined', () => {
    expect(genreStrategy('rock')).toEqual({ deezerId: 152 });
    expect(genreStrategy('missing')).toBeUndefined();
  });

  it('os atalhos rapidos sao generos', () => {
    expect(QUICK_PICKS.map((item) => item.id)).toEqual(['rock', 'brasil', 'electronic']);
  });

  it('busca vazia devolve lista vazia', () => {
    expect(searchGenreCatalog('')).toEqual([]);
    expect(searchGenreCatalog('   ')).toEqual([]);
  });

  it('busca pelo nome da familia inclui os subgeneros', () => {
    const found = searchGenreCatalog('rock');
    expect(found.map((item) => item.id)).toEqual(expect.arrayContaining(['rock', 'metal', 'indie-rock']));
  });

  it('busca so pelo subgenero nao puxa a familia inteira', () => {
    const found = searchGenreCatalog('metal');
    expect(found.map((item) => item.id)).toEqual(['metal']);
  });

  it('nao repete o mesmo id', () => {
    const ids = searchGenreCatalog('a').map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(GENRE_FAMILIES.length).toBeGreaterThan(3);
  });

  it('id repetido em outra familia e ignorado', () => {
    const family = GENRE_FAMILIES[0];
    const copy = { ...family.subs[0] };
    family.subs.push(copy);
    try {
      const found = searchGenreCatalog(family.name);
      expect(found.filter((item) => item.id === copy.id)).toHaveLength(1);
    } finally {
      family.subs.pop();
    }
  });
});

