import { DIFFICULTIES, GAME_MODES, POWER_UP_TYPES } from '../../src/types/game';

describe('constantes de tipos de jogo', () => {
  it('lista os modos de jogo na ordem de exibicao', () => {
    expect(GAME_MODES).toEqual(['classic', 'artist', 'year', 'survival', 'snippets', 'marathon']);
  });

  it('lista as dificuldades da mais facil a mais dificil', () => {
    expect(DIFFICULTIES).toEqual(['easy', 'medium', 'hard']);
  });

  it('lista os power-ups (a ordem define a concessao no survival)', () => {
    expect(POWER_UP_TYPES).toEqual(['fifty', 'skip', 'time', 'double']);
  });
});
