import { LANGUAGES, SCREEN_KINDS, originQueries } from '../../src/data/origins';

describe('originQueries', () => {
  it('devolve as buscas de trilha de tela', () => {
    expect(originQueries('screen:movie')).toEqual(SCREEN_KINDS[0].queries);
    expect(originQueries('screen:series')).toEqual(SCREEN_KINDS[1].queries);
    expect(originQueries('screen:game')).toEqual(SCREEN_KINDS[2].queries);
  });

  it('tela desconhecida nao tem consultas', () => {
    expect(originQueries('screen:podcast')).toBeNull();
  });

  it('devolve as buscas do idioma', () => {
    expect(originQueries('lang:en')).toEqual([`${LANGUAGES[0].en} hits`, `${LANGUAGES[0].en} songs`]);
    expect(originQueries('lang:pt')).toEqual(['portuguese hits', 'portuguese songs']);
  });

  it('idioma desconhecido nao tem consultas', () => {
    expect(originQueries('lang:xx')).toBeNull();
  });

  it('id que nao e tela nem idioma devolve null', () => {
    expect(originQueries('genre:rock')).toBeNull();
    expect(originQueries('')).toBeNull();
  });
});
