import { HISTORY_KINDS, HISTORY_RESULTS } from '../../src/types/history';

describe('constantes de tipos de historico', () => {
  it('lista os tipos de partida', () => {
    expect(HISTORY_KINDS).toEqual(['solo', 'local_versus', 'online']);
  });

  it('lista os resultados possiveis', () => {
    expect(HISTORY_RESULTS).toEqual(['win', 'loss', 'draw']);
  });
});
