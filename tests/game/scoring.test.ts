import {
  MAX_COMBO_STREAK,
  PERFECT_BONUS,
  ScoreInput,
  levelFromScore,
  reactionFor,
  scoreAnswer,
} from '../../src/game/scoring';

const base: ScoreInput = {
  timeLeftMs: 10000,
  timeLimitMs: 10000,
  mode: 'classic',
  difficulty: 'medium',
  stageIndex: 0,
  doubled: false,
  attemptsUsed: 0,
};

describe('constantes de pontuacao', () => {
  it('mantem a sequencia maxima e o bonus perfeito (sem tabela de combo)', () => {
    expect(MAX_COMBO_STREAK).toBe(6);
    expect(PERFECT_BONUS).toBe(500);
  });
});

describe('scoreAnswer', () => {
  it('da 300 pontos base para resposta instantanea no medio/classico', () => {
    expect(scoreAnswer(base)).toEqual({ points: 300, multiplier: 1 });
  });

  it('da 100 pontos quando o tempo acabou (ratio 0) e 166 na metade do tempo', () => {
    expect(scoreAnswer({ ...base, timeLeftMs: 0 }).points).toBe(100);
    expect(scoreAnswer({ ...base, timeLeftMs: 5000 }).points).toBe(166);
  });

  it('limita o ratio entre 0 e 1', () => {
    expect(scoreAnswer({ ...base, timeLeftMs: 99999 }).points).toBe(300);
    expect(scoreAnswer({ ...base, timeLeftMs: -500 }).points).toBe(100);
  });

  it('usa limite 1 quando timeLimitMs nao e positivo (evita divisao por zero)', () => {
    expect(scoreAnswer({ ...base, timeLimitMs: 0, timeLeftMs: 0 }).points).toBe(100);
    expect(scoreAnswer({ ...base, timeLimitMs: 0, timeLeftMs: 1 }).points).toBe(300);
    expect(scoreAnswer({ ...base, timeLimitMs: -10, timeLeftMs: 1 }).points).toBe(300);
  });

  it('aplica o fator de dificuldade', () => {
    expect(scoreAnswer({ ...base, difficulty: 'easy' }).points).toBe(240);
    expect(scoreAnswer({ ...base, difficulty: 'medium' }).points).toBe(300);
    expect(scoreAnswer({ ...base, difficulty: 'hard' }).points).toBe(420);
  });

  it('aplica o fator de modo (complete 1.5x; demais 1x)', () => {
    expect(scoreAnswer({ ...base, mode: 'complete' }).points).toBe(450);
    expect(scoreAnswer({ ...base, mode: 'artist' }).points).toBe(300);
    expect(scoreAnswer({ ...base, mode: 'survival' }).points).toBe(300);
  });

  it.each([
    [0, 600],
    [1, 450],
    [2, 360],
    [3, 300],
    [4, 300],
    [99, 300],
  ])('modo snippets no estagio %i => %i pontos (estagio alem do ultimo usa o ultimo)', (stageIndex, points) => {
    expect(scoreAnswer({ ...base, mode: 'snippets', stageIndex }).points).toBe(points);
  });

  it('reduz pontos por tentativas usadas com piso de 25%', () => {
    expect(scoreAnswer({ ...base, mode: 'complete', attemptsUsed: 0 }).points).toBe(450);
    expect(scoreAnswer({ ...base, mode: 'complete', attemptsUsed: 1 }).points).toBe(338);
    expect(scoreAnswer({ ...base, mode: 'complete', attemptsUsed: 2 }).points).toBe(225);
    expect(scoreAnswer({ ...base, mode: 'complete', attemptsUsed: 3 }).points).toBe(113);
    expect(scoreAnswer({ ...base, mode: 'complete', attemptsUsed: 50 }).points).toBe(113);
  });

  it('nao ha multiplicador de combo: so tempo, dificuldade e modo contam (multiplier fixo em 1)', () => {
    const input = { ...base, streak: 6 } as ScoreInput;
    expect(scoreAnswer(input)).toEqual({ points: 300, multiplier: 1 });
    expect(scoreAnswer(base)).toEqual(scoreAnswer(input));
  });

  it('dobra os pontos quando o power-up double esta ativo', () => {
    expect(scoreAnswer({ ...base, doubled: true }).points).toBe(600);
  });

  it('combina todos os fatores', () => {
    const result = scoreAnswer({
      timeLeftMs: 10000,
      timeLimitMs: 10000,
      mode: 'complete',
      difficulty: 'hard',
      stageIndex: 0,
      doubled: true,
      attemptsUsed: 1,
    });
    // 300 * 1.5 * 1.4 * 0.75 * 2
    expect(result).toEqual({ points: 945, multiplier: 1 });
  });
});

describe('reactionFor', () => {
  it('prioriza timeout sobre qualquer outra condicao', () => {
    expect(reactionFor(true, true, 5000, 10000, 6)).toBe('reactTimeUp');
    expect(reactionFor(false, true, 0, 10000, 0)).toBe('reactTimeUp');
  });

  it('retorna reactWrong para respostas erradas sem timeout', () => {
    expect(reactionFor(false, false, 5000, 10000, 0)).toBe('reactWrong');
  });

  it('retorna reactAmazing quando a sequencia atinge o maximo', () => {
    expect(reactionFor(true, false, 100, 10000, 6)).toBe('reactAmazing');
    expect(reactionFor(true, false, 100, 10000, 9)).toBe('reactAmazing');
  });

  it('retorna reactFast com 75% ou mais do tempo restante', () => {
    expect(reactionFor(true, false, 7500, 10000, 1)).toBe('reactFast');
    expect(reactionFor(true, false, 10000, 10000, 1)).toBe('reactFast');
  });

  it('retorna reactGood abaixo de 75% do tempo restante', () => {
    expect(reactionFor(true, false, 7499, 10000, 1)).toBe('reactGood');
  });

  it('trata limite de tempo nao positivo como ratio 0 (reactGood)', () => {
    expect(reactionFor(true, false, 5000, 0, 1)).toBe('reactGood');
  });
});

describe('levelFromScore', () => {
  it('comeca no nivel 1 com 0 de XP', () => {
    expect(levelFromScore(0)).toEqual({ level: 1, currentXp: 0, nextLevelXp: 2000, progress: 0 });
  });

  it('calcula progresso dentro do nivel', () => {
    expect(levelFromScore(1000)).toEqual({ level: 1, currentXp: 1000, nextLevelXp: 2000, progress: 0.5 });
    expect(levelFromScore(1999).level).toBe(1);
  });

  it('sobe de nivel a cada 2000 pontos', () => {
    expect(levelFromScore(2000)).toEqual({ level: 2, currentXp: 0, nextLevelXp: 2000, progress: 0 });
    expect(levelFromScore(8500)).toEqual({ level: 5, currentXp: 500, nextLevelXp: 2000, progress: 0.25 });
  });
});
