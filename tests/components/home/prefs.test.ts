import { PREFS_KEY, QUESTION_OPTIONS, loadPrefs, roomSettingsFromPrefs } from '../../../src/components/home/prefs';

const DEFAULTS = {
  arena: 'local',
  onlineQueue: 'duel_1v1',
  onlineTab: 'ranked',
  casualMaxPlayers: 4,
  rankedMode: 'classic',
  rankedPlaylist: 'duel_1v1',
  regions: ['EU'],
  mode: 'classic',
  difficulty: 'easy',
  questionsCount: 10,
  marathonSeconds: 90,
  multiplayer: 'solo',
  names: ['', ''],
  powerUps: false,
  hideCover: false,
  choices: 4,
  snippetStart: 'chorus',
  settingsV: 3,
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
    localStorage.setItem(PREFS_KEY, JSON.stringify({ difficulty: 'hard', settingsV: 3 }));
    expect(loadPrefs('EU')).toEqual({ ...DEFAULTS, difficulty: 'hard' });
  });

  it('preferencias antigas adotam as pre-configuracoes novas uma vez e perdem pulo e ordem', () => {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ difficulty: 'hard', questionsCount: 15, choices: 3, powerUps: true, hideCover: true, snippetStart: 'start', allowSkip: true, order: 'popular', mode: 'artist' })
    );
    const loaded = loadPrefs('EU');
    expect(loaded).toMatchObject({ difficulty: 'easy', questionsCount: 10, choices: 4, powerUps: false, hideCover: false, snippetStart: 'chorus', settingsV: 3, mode: 'artist' });
    expect(loaded).not.toHaveProperty('allowSkip');
    expect(loaded).not.toHaveProperty('order');
  });

  it('depois da versao nova as escolhas valem, inclusive 5 alternativas', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ settingsV: 3, choices: 5, snippetStart: 'random', powerUps: true }));
    expect(loadPrefs('EU')).toMatchObject({ choices: 5, snippetStart: 'random', powerUps: true });
    localStorage.setItem(PREFS_KEY, JSON.stringify({ settingsV: 3, choices: 9, snippetStart: 'middle' }));
    expect(loadPrefs('EU')).toMatchObject({ choices: 4, snippetStart: 'chorus' });
  });

  it('playlist ranqueada salva vale; valor invalido volta para duelo 1v1', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ settingsV: 3, rankedPlaylist: 'arena_ffa' }));
    expect(loadPrefs('EU').rankedPlaylist).toBe('arena_ffa');
    localStorage.setItem(PREFS_KEY, JSON.stringify({ settingsV: 3, rankedPlaylist: 'casual' }));
    expect(loadPrefs('EU').rankedPlaylist).toBe('duel_1v1');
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

  it('roomSettingsFromPrefs so leva o que muda o padrao da sala', () => {
    const base = loadPrefs('EU');
    expect(roomSettingsFromPrefs({ ...base, snippetStart: 'start' })).toEqual({});
    expect(roomSettingsFromPrefs(base)).toEqual({ snippetStart: 'chorus' });
    expect(
      roomSettingsFromPrefs({ ...base, choices: 5, hideCover: true, snippetStart: 'random', mode: 'marathon', marathonSeconds: 120 })
    ).toEqual({ choices: 5, hideCover: true, snippetStart: 'random', marathonSeconds: 120 });
    expect(roomSettingsFromPrefs({ ...base, snippetStart: 'start', mode: 'artist', marathonSeconds: 120 })).toEqual({});
  });

  it('JSON invalido volta aos padroes', () => {
    localStorage.setItem(PREFS_KEY, '{quebrado');
    expect(loadPrefs('EU')).toEqual(DEFAULTS);
  });
});
