import { PREFS_KEY, QUESTION_OPTIONS, loadPrefs } from '../../../src/components/home/prefs';

const DEFAULTS = {
  arena: 'local',
  onlineQueue: 'duel_1v1',
  onlineTab: 'ranked',
  casualMaxPlayers: 4,
  rankedMode: 'classic',
  regions: ['EU'],
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 10,
  marathonSeconds: 90,
  multiplayer: 'solo',
  names: ['', ''],
};

describe('home/prefs', () => {
  it('exporta a chave persistida e as opcoes de rodadas', () => {
    expect(PREFS_KEY).toBe('tuneapp.prefs.v2');
    expect(QUESTION_OPTIONS).toEqual([5, 10, 15]);
  });

  it('sem nada salvo usa os padroes com a regiao do jogador', () => {
    expect(loadPrefs('EU')).toEqual(DEFAULTS);
  });

  it('restaura preferencias salvas validas', () => {
    const saved = { ...DEFAULTS, mode: 'artist', multiplayer: 'duel', regions: ['NA', 'EU'], names: ['Ana', 'Beto'] };
    localStorage.setItem(PREFS_KEY, JSON.stringify(saved));
    expect(loadPrefs('SA')).toEqual(saved);
  });

  it('mescla preferencias parciais com os padroes', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ difficulty: 'easy' }));
    expect(loadPrefs('EU')).toEqual({ ...DEFAULTS, difficulty: 'easy' });
  });

  it('modo complete salvo volta para classico', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ mode: 'complete', multiplayer: 'turns' }));
    expect(loadPrefs('EU')).toMatchObject({ mode: 'classic', multiplayer: 'turns' });
  });

  it('modo incompativel com o multijogador salvo volta para classico', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ mode: 'survival', multiplayer: 'duel' }));
    expect(loadPrefs('EU')).toMatchObject({ mode: 'classic', multiplayer: 'duel' });
  });

  it('regioes vazias ou invalidas usam a regiao padrao', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ regions: [] }));
    expect(loadPrefs('ASIA').regions).toEqual(['ASIA']);
    localStorage.setItem(PREFS_KEY, JSON.stringify({ regions: 'EU' }));
    expect(loadPrefs('ASIA').regions).toEqual(['ASIA']);
  });

  it('tempo de maratona invalido volta para 90 segundos', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ marathonSeconds: 45 }));
    expect(loadPrefs('EU').marathonSeconds).toBe(90);
  });

  it('JSON invalido volta aos padroes', () => {
    localStorage.setItem(PREFS_KEY, '{quebrado');
    expect(loadPrefs('EU')).toEqual(DEFAULTS);
  });
});
