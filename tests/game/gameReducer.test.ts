import {
  GameAction,
  GameState,
  PlayerState,
  createInitialState,
  gameReducer,
} from '../../src/game/gameReducer';
import { PERFECT_BONUS } from '../../src/game/scoring';
import {
  COUNTDOWN_START,
  DOUBLE_PENALTY,
  MARATHON_MIN_ROUND_MS,
  MARATHON_MS,
  REVEAL_MS,
  SURVIVAL_LIVES,
  TIME_BONUS_MS,
  getRoundTimeLimit,
} from '../../src/game/rules';
import type { GameSettings, PowerUpType, Question } from '../../src/types/game';
import { makeQuestion, makeQuestions, makeSettings } from '../helpers/g1-fixtures';

type AnswerAction = Extract<GameAction, { type: 'ANSWER' }>;

function answer(overrides: Partial<AnswerAction> = {}): AnswerAction {
  return {
    type: 'ANSWER',
    playerId: 0,
    answer: 'Title q0',
    correct: true,
    timeLeftMs: 10000,
    elapsedMs: 0,
    stageIndex: 0,
    attemptsUsed: 0,
    ...overrides,
  };
}

/** Cria um estado ja na fase de pergunta. */
function started(settings: GameSettings, questionCount = 3, spareCount = 0): GameState {
  const initial = createInitialState(settings, makeQuestions(questionCount), makeQuestions(spareCount, 'sp'));
  return gameReducer(initial, { type: 'START_QUESTIONS' });
}

function withPlayer(state: GameState, id: number, patch: Partial<PlayerState>): GameState {
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) };
}

const solo = (overrides: Partial<GameSettings> = {}) => makeSettings(overrides);
const duel = (overrides: Partial<GameSettings> = {}) =>
  makeSettings({ multiplayer: 'duel', playerNames: ['Alice', 'Bob'], ...overrides });
const turns = (overrides: Partial<GameSettings> = {}) =>
  makeSettings({ multiplayer: 'turns', playerNames: ['Alice', 'Bob'], ...overrides });
const survival = (overrides: Partial<GameSettings> = {}) => makeSettings({ mode: 'survival', ...overrides });

describe('createInitialState', () => {
  it('cria o estado inicial solo em contagem regressiva', () => {
    const questions = makeQuestions(3);
    const spares = makeQuestions(2, 'sp');
    const state = createInitialState(solo(), questions, spares);

    expect(state).toMatchObject({
      phase: 'countdown',
      countdown: COUNTDOWN_START,
      index: 0,
      roundKey: '0',
      skipCount: 0,
      roundLimitMs: 10000,
      bonusMs: 0,
      activePlayer: 0,
      answers: [],
      history: [],
      eliminated: [],
      lastResult: null,
      resultSeq: 0,
      perfect: false,
      perfectBonus: 0,
    });
    expect(state.questions).toBe(questions);
    expect(state.spares).toBe(spares);
    expect(state.players).toEqual([
      {
        id: 0,
        name: 'Alice',
        score: 0,
        combo: 0,
        bestCombo: 0,
        correct: 0,
        wrong: 0,
        answered: 0,
        lives: 0,
        powerUps: { fifty: 0, skip: 0, time: 0, double: 0 },
        doubleNext: false,
        fastestMs: null,
      },
    ]);
  });

  it('cria um jogador por nome com ids sequenciais', () => {
    const state = createInitialState(turns(), makeQuestions(2), []);
    expect(state.players.map((p) => [p.id, p.name])).toEqual([
      [0, 'Alice'],
      [1, 'Bob'],
    ]);
    expect(state.players[0].powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 });
  });

  it('duelo comeca sem power-ups', () => {
    const state = createInitialState(duel(), makeQuestions(2), []);
    state.players.forEach((p) => expect(p.powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 }));
  });

  it('survival comeca com 3 vidas e o tempo base do modo', () => {
    const state = createInitialState(survival(), makeQuestions(2), []);
    expect(state.players[0].lives).toBe(SURVIVAL_LIVES);
    expect(state.roundLimitMs).toBe(getRoundTimeLimit(survival(), 0));
  });

  it('o limite de tempo inicial segue modo e dificuldade', () => {
    const state = createInitialState(solo({ mode: 'complete', difficulty: 'hard' }), makeQuestions(1), []);
    expect(state.roundLimitMs).toBe(22000);
  });
});

describe('COUNTDOWN_TICK e START_QUESTIONS', () => {
  it('decrementa a contagem durante o countdown', () => {
    const state = createInitialState(solo(), makeQuestions(1), []);
    const next = gameReducer(state, { type: 'COUNTDOWN_TICK' });
    expect(next.countdown).toBe(COUNTDOWN_START - 1);
    expect(next.phase).toBe('countdown');
  });

  it('nunca fica abaixo de zero', () => {
    let state = createInitialState(solo(), makeQuestions(1), []);
    for (let i = 0; i < COUNTDOWN_START + 3; i++) state = gameReducer(state, { type: 'COUNTDOWN_TICK' });
    expect(state.countdown).toBe(0);
  });

  it('ignora tick fora do countdown', () => {
    const state = started(solo());
    expect(gameReducer(state, { type: 'COUNTDOWN_TICK' })).toBe(state);
  });

  it('START_QUESTIONS muda para a fase de pergunta', () => {
    const state = createInitialState(solo(), makeQuestions(1), []);
    expect(gameReducer(state, { type: 'START_QUESTIONS' }).phase).toBe('question');
  });

  it('START_QUESTIONS e ignorado fora do countdown', () => {
    const state = started(solo());
    expect(gameReducer(state, { type: 'START_QUESTIONS' })).toBe(state);
  });
});

describe('ANSWER - validacoes', () => {
  it('ignora respostas fora da fase de pergunta', () => {
    const state = createInitialState(solo(), makeQuestions(1), []);
    expect(gameReducer(state, answer())).toBe(state);
  });

  it('ignora segunda resposta do mesmo jogador', () => {
    const duelState = started(duel());
    const afterFirst = gameReducer(duelState, answer({ correct: false }));
    expect(afterFirst.phase).toBe('question');
    expect(gameReducer(afterFirst, answer({ correct: true }))).toBe(afterFirst);
  });

  it('em turnos ignora resposta de quem nao e o jogador ativo', () => {
    const state = started(turns());
    expect(state.activePlayer).toBe(0);
    expect(gameReducer(state, answer({ playerId: 1 }))).toBe(state);
  });

  it('ignora jogador inexistente', () => {
    const state = started(solo());
    expect(gameReducer(state, answer({ playerId: 7 }))).toBe(state);
  });
});

describe('ANSWER - pontuacao e estatisticas', () => {
  it('resposta correta pontua, soma combo e vai para a revelacao', () => {
    const state = started(solo());
    const next = gameReducer(state, answer({ elapsedMs: 1234 }));

    expect(next.phase).toBe('reveal');
    expect(next.resultSeq).toBe(1);
    expect(next.players[0]).toMatchObject({
      score: 300,
      combo: 1,
      bestCombo: 1,
      correct: 1,
      wrong: 0,
      answered: 1,
      doubleNext: false,
      fastestMs: 1234,
    });
    expect(next.answers).toEqual([
      {
        playerId: 0,
        answer: 'Title q0',
        correct: true,
        timedOut: false,
        points: 300,
        multiplier: 1,
        timeLeftMs: 10000,
        elapsedMs: 1234,
      },
    ]);
    expect(next.lastResult).toEqual({
      id: 1,
      playerId: 0,
      correct: true,
      timedOut: false,
      points: 300,
      multiplier: 1,
      combo: 1,
      reaction: 'reactFast',
    });
  });

  it('nao muta o estado anterior', () => {
    const state = started(solo());
    const snapshot = JSON.parse(JSON.stringify(state));
    gameReducer(state, answer());
    expect(JSON.parse(JSON.stringify(state))).toEqual(snapshot);
  });

  it('usa o bonus de tempo ao calcular a razao de tempo restante', () => {
    const state = { ...started(solo()), bonusMs: 10000 };
    // limite = 10000 + 10000 = 20000; sobrando 10000 => ratio 0.5 => 166 pontos e reacao "good"
    const next = gameReducer(state, answer({ timeLeftMs: 10000 }));
    expect(next.answers[0].points).toBe(166);
    expect(next.lastResult?.reaction).toBe('reactGood');
  });

  it('repassa estagio e tentativas para o calculo de pontos', () => {
    const state = started(solo({ mode: 'snippets' }));
    // Limite de snippets = 24000ms em qualquer dificuldade; tempo restante cheio => ratio 1.
    const next = gameReducer(state, answer({ timeLeftMs: 24000, stageIndex: 0, attemptsUsed: 1 }));
    // 300 * 2 (estagio 0) * 0.75 (1 tentativa)
    expect(next.answers[0].points).toBe(450);
  });

  it('a sequencia sobe a estatistica, mas nao multiplica os pontos', () => {
    let state = withPlayer(started(solo()), 0, { combo: 1, bestCombo: 1, correct: 1, answered: 1 });
    state = gameReducer(state, answer());
    expect(state.players[0].combo).toBe(2);
    expect(state.answers[0].multiplier).toBe(1);
    expect(state.answers[0].points).toBe(300);
    expect(state.players[0].bestCombo).toBe(2);
  });

  it('streak maximo gera a reacao reactAmazing', () => {
    const state = withPlayer(started(solo()), 0, { combo: 5, bestCombo: 5 });
    const next = gameReducer(state, answer());
    expect(next.lastResult?.reaction).toBe('reactAmazing');
    expect(next.lastResult?.multiplier).toBe(1);
    expect(next.lastResult?.points).toBe(300);
  });

  it('bestCombo nao diminui quando o combo e quebrado', () => {
    const state = withPlayer(started(solo()), 0, { combo: 4, bestCombo: 4 });
    const next = gameReducer(state, answer({ correct: false }));
    expect(next.players[0].combo).toBe(0);
    expect(next.players[0].bestCombo).toBe(4);
  });

  it('resposta errada: zero pontos, sem multiplicador e reacao reactWrong', () => {
    const state = withPlayer(started(solo()), 0, { score: 500 });
    const next = gameReducer(state, answer({ correct: false, answer: 'errado', elapsedMs: 900 }));

    expect(next.players[0]).toMatchObject({
      score: 500,
      combo: 0,
      correct: 0,
      wrong: 1,
      answered: 1,
      fastestMs: null,
    });
    expect(next.answers[0]).toMatchObject({ correct: false, points: 0, multiplier: 1, answer: 'errado' });
    expect(next.lastResult).toMatchObject({
      correct: false,
      timedOut: false,
      points: 0,
      multiplier: 1,
      combo: 0,
      reaction: 'reactWrong',
    });
    expect(next.phase).toBe('reveal');
  });

  it('fastestMs guarda apenas o menor tempo entre acertos', () => {
    const base = started(solo());
    const first = withPlayer(base, 0, { fastestMs: 2000 });
    expect(gameReducer(first, answer({ elapsedMs: 3000 })).players[0].fastestMs).toBe(2000);
    expect(gameReducer(first, answer({ elapsedMs: 1500 })).players[0].fastestMs).toBe(1500);
    expect(gameReducer(first, answer({ elapsedMs: 2000 })).players[0].fastestMs).toBe(2000);
  });

  it('resposta errada nao altera fastestMs existente', () => {
    const state = withPlayer(started(solo()), 0, { fastestMs: 2500 });
    expect(gameReducer(state, answer({ correct: false, elapsedMs: 100 })).players[0].fastestMs).toBe(2500);
  });
});

describe('ANSWER - power-up double', () => {
  it('dobra os pontos de um acerto e consome a flag', () => {
    const state = withPlayer(started(solo()), 0, { doubleNext: true });
    const next = gameReducer(state, answer());
    expect(next.answers[0].points).toBe(600);
    expect(next.players[0].score).toBe(600);
    expect(next.players[0].doubleNext).toBe(false);
  });

  it('penaliza 100 pontos em um erro com double ativo', () => {
    const state = withPlayer(started(solo()), 0, { doubleNext: true, score: 450 });
    const next = gameReducer(state, answer({ correct: false }));
    expect(next.players[0].score).toBe(450 - DOUBLE_PENALTY);
    expect(next.players[0].doubleNext).toBe(false);
  });

  it('a penalidade nao deixa o placar negativo', () => {
    const state = withPlayer(started(solo()), 0, { doubleNext: true, score: 40 });
    expect(gameReducer(state, answer({ correct: false })).players[0].score).toBe(0);
  });
});

describe('ANSWER - modo survival', () => {
  it('erro custa uma vida e nunca deixa negativo', () => {
    const state = started(survival());
    const next = gameReducer(state, answer({ correct: false }));
    expect(next.players[0].lives).toBe(SURVIVAL_LIVES - 1);

    const dead = withPlayer(state, 0, { lives: 0 });
    expect(gameReducer(dead, answer({ correct: false })).players[0].lives).toBe(0);
  });

  it('acerto nao tira vida', () => {
    const next = gameReducer(started(survival()), answer());
    expect(next.players[0].lives).toBe(SURVIVAL_LIVES);
  });

  it('ganha uma vida a cada 10 acertos seguidos', () => {
    const state = withPlayer(started(survival()), 0, { combo: 9, bestCombo: 9, correct: 9 });
    const next = gameReducer(state, answer());
    expect(next.players[0].combo).toBe(10);
    expect(next.players[0].lives).toBe(SURVIVAL_LIVES + 1);
  });

  it('nao ganha vida em sequencias que nao sao multiplos de 10', () => {
    const state = withPlayer(started(survival()), 0, { combo: 8, correct: 8 });
    expect(gameReducer(state, answer()).players[0].lives).toBe(SURVIVAL_LIVES);
  });

  it.each([4, 9, 14, 19, 24])('com %i acertos previos, o proximo acerto nao concede power-up', (previousCorrect) => {
    const state = withPlayer(started(survival()), 0, { correct: previousCorrect, combo: 0 });
    const next = gameReducer(state, answer());
    expect(next.players[0].powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 });
  });

  it('nao concede power-up quando o total de acertos nao e multiplo de 5', () => {
    const state = withPlayer(started(survival()), 0, { correct: 2 });
    expect(gameReducer(state, answer()).players[0].powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 });
  });

  it('modos que nao sao survival nao alteram vidas nem concedem power-ups', () => {
    const state = withPlayer(started(solo()), 0, { correct: 4, combo: 9 });
    const next = gameReducer(state, answer());
    expect(next.players[0].lives).toBe(0);
    expect(next.players[0].powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 });
  });
});

describe('ANSWER - duelo', () => {
  it('um erro mantem a rodada aberta para o oponente', () => {
    const state = withPlayer(started(duel()), 1, { combo: 3 });
    const next = gameReducer(state, answer({ playerId: 0, correct: false }));
    expect(next.phase).toBe('question');
    expect(next.answers).toHaveLength(1);
    expect(next.resultSeq).toBe(1);
    expect(next.lastResult?.playerId).toBe(0);
    // O combo do oponente so e zerado ao fim da rodada.
    expect(next.players[1].combo).toBe(3);
  });

  it('um acerto encerra a rodada e zera o combo de quem nao acertou', () => {
    const state = withPlayer(started(duel()), 1, { combo: 3 });
    const next = gameReducer(state, answer({ playerId: 0, correct: true }));
    expect(next.phase).toBe('reveal');
    expect(next.players[0].combo).toBe(1);
    expect(next.players[1].combo).toBe(0);
  });

  it('segundo jogador acerta apos erro do primeiro: encerra e preserva o combo de quem acertou', () => {
    let state = withPlayer(started(duel()), 1, { combo: 2, bestCombo: 2 });
    state = withPlayer(state, 0, { combo: 4 });
    state = gameReducer(state, answer({ playerId: 0, correct: false }));
    state = gameReducer(state, answer({ playerId: 1, correct: true }));

    expect(state.phase).toBe('reveal');
    expect(state.answers.map((a) => a.playerId)).toEqual([0, 1]);
    expect(state.players[0].combo).toBe(0);
    expect(state.players[1].combo).toBe(3);
    expect(state.resultSeq).toBe(2);
    expect(state.lastResult?.id).toBe(2);
  });

  it('os dois erram: rodada encerra e todos ficam sem combo', () => {
    let state = withPlayer(started(duel()), 1, { combo: 5 });
    state = gameReducer(state, answer({ playerId: 0, correct: false }));
    expect(state.phase).toBe('question');
    state = gameReducer(state, answer({ playerId: 1, correct: false }));
    expect(state.phase).toBe('reveal');
    expect(state.players.map((p) => p.combo)).toEqual([0, 0]);
    expect(state.players.map((p) => p.wrong)).toEqual([1, 1]);
  });
});

describe('ANSWER - turnos', () => {
  it('o jogador ativo encerra a rodada ao responder, mesmo errando', () => {
    const state = started(turns());
    const next = gameReducer(state, answer({ playerId: 0, correct: false }));
    expect(next.phase).toBe('reveal');
    expect(next.players[1].combo).toBe(0);
    expect(next.players[1].answered).toBe(0);
  });

  it('nao zera o combo de quem nao jogou a rodada (fora do duelo)', () => {
    const state = withPlayer(started(turns()), 1, { combo: 3 });
    const next = gameReducer(state, answer({ playerId: 0, correct: true }));
    expect(next.players[1].combo).toBe(3);
  });
});

describe('TIMEOUT', () => {
  it('ignora timeout fora da fase de pergunta', () => {
    const state = createInitialState(solo(), makeQuestions(1), []);
    expect(gameReducer(state, { type: 'TIMEOUT' })).toBe(state);
  });

  it('registra o estouro de tempo do jogador solo', () => {
    const state = withPlayer(started(solo()), 0, { score: 700, combo: 3, bestCombo: 3 });
    const next = gameReducer(state, { type: 'TIMEOUT' });

    expect(next.phase).toBe('reveal');
    expect(next.resultSeq).toBe(1);
    expect(next.players[0]).toMatchObject({ score: 700, combo: 0, bestCombo: 3, wrong: 1, answered: 1, lives: 0 });
    expect(next.answers).toEqual([
      {
        playerId: 0,
        answer: null,
        correct: false,
        timedOut: true,
        points: 0,
        multiplier: 1,
        timeLeftMs: 0,
        elapsedMs: 10000,
      },
    ]);
    expect(next.lastResult).toEqual({
      id: 1,
      playerId: 0,
      correct: false,
      timedOut: true,
      points: 0,
      multiplier: 1,
      combo: 0,
      reaction: 'reactTimeUp',
    });
  });

  it('elapsedMs inclui o bonus de tempo', () => {
    const state = { ...started(solo()), bonusMs: TIME_BONUS_MS };
    expect(gameReducer(state, { type: 'TIMEOUT' }).answers[0].elapsedMs).toBe(15000);
  });

  it('com double ativo desconta a penalidade (sem ficar negativo) e consome a flag', () => {
    const rich = withPlayer(started(solo()), 0, { score: 450, doubleNext: true });
    const afterRich = gameReducer(rich, { type: 'TIMEOUT' });
    expect(afterRich.players[0].score).toBe(450 - DOUBLE_PENALTY);
    expect(afterRich.players[0].doubleNext).toBe(false);

    const poor = withPlayer(started(solo()), 0, { score: 30, doubleNext: true });
    expect(gameReducer(poor, { type: 'TIMEOUT' }).players[0].score).toBe(0);
  });

  it('em survival perde uma vida (minimo zero)', () => {
    expect(gameReducer(started(survival()), { type: 'TIMEOUT' }).players[0].lives).toBe(SURVIVAL_LIVES - 1);
    const dead = withPlayer(started(survival()), 0, { lives: 0 });
    expect(gameReducer(dead, { type: 'TIMEOUT' }).players[0].lives).toBe(0);
  });

  it('no duelo penaliza todos que ainda nao responderam', () => {
    const state = started(duel());
    const next = gameReducer(state, { type: 'TIMEOUT' });
    expect(next.answers.map((a) => [a.playerId, a.timedOut])).toEqual([
      [0, true],
      [1, true],
    ]);
    expect(next.players.map((p) => p.wrong)).toEqual([1, 1]);
    expect(next.lastResult?.playerId).toBe(0);
  });

  it('no duelo penaliza apenas quem ainda nao respondeu e destaca esse jogador no resultado', () => {
    let state = started(duel());
    state = gameReducer(state, answer({ playerId: 0, correct: false }));
    const next = gameReducer(state, { type: 'TIMEOUT' });

    expect(next.answers).toHaveLength(2);
    expect(next.answers[0].timedOut).toBe(false);
    expect(next.answers[1]).toMatchObject({ playerId: 1, timedOut: true });
    expect(next.players[0].wrong).toBe(1);
    expect(next.players[1].wrong).toBe(1);
    expect(next.lastResult?.playerId).toBe(1);
    expect(next.resultSeq).toBe(2);
  });

  it('em turnos penaliza apenas o jogador ativo', () => {
    const state = { ...started(turns()), activePlayer: 1 };
    const next = gameReducer(state, { type: 'TIMEOUT' });
    expect(next.answers.map((a) => a.playerId)).toEqual([1]);
    expect(next.players[0].wrong).toBe(0);
    expect(next.players[1].wrong).toBe(1);
    expect(next.lastResult?.playerId).toBe(1);
  });

  it('sem ninguem aguardando mantem o ultimo resultado e vai para a revelacao', () => {
    const answered = gameReducer(started(solo()), answer());
    const stuck: GameState = { ...answered, phase: 'question' };
    const next = gameReducer(stuck, { type: 'TIMEOUT' });
    expect(next.phase).toBe('reveal');
    expect(next.lastResult).toBe(answered.lastResult);
    expect(next.answers).toEqual(answered.answers);
    expect(next.resultSeq).toBe(answered.resultSeq + 1);
  });
});

describe('NEXT', () => {
  it('ignora fora da revelacao', () => {
    const state = started(solo());
    expect(gameReducer(state, { type: 'NEXT' })).toBe(state);
  });

  it('avanca para a proxima pergunta registrando o historico', () => {
    const answered = gameReducer(started(solo(), 3), answer());
    const next = gameReducer(answered, { type: 'NEXT' });

    expect(next).toMatchObject({
      phase: 'question',
      index: 1,
      roundKey: '1',
      skipCount: 0,
      answers: [],
      eliminated: [],
      bonusMs: 0,
      activePlayer: 0,
      roundLimitMs: 10000,
    });
    expect(next.history).toHaveLength(1);
    expect(next.history[0].question.id).toBe('q0');
    expect(next.history[0].answers).toEqual(answered.answers);
  });

  it('limpa eliminacoes, bonus e contador de skip ao avancar', () => {
    const answered = {
      ...gameReducer(started(solo(), 3), answer()),
      eliminated: ['x'],
      bonusMs: 5000,
      skipCount: 2,
    };
    const next = gameReducer(answered, { type: 'NEXT' });
    expect(next.eliminated).toEqual([]);
    expect(next.bonusMs).toBe(0);
    expect(next.skipCount).toBe(0);
  });

  it('em turnos alterna o jogador ativo pelo indice da pergunta', () => {
    let state = gameReducer(started(turns(), 4), answer({ playerId: 0 }));
    state = gameReducer(state, { type: 'NEXT' });
    expect(state.activePlayer).toBe(1);

    state = gameReducer(state, answer({ playerId: 1 }));
    state = gameReducer(state, { type: 'NEXT' });
    expect(state.activePlayer).toBe(0);
  });

  it('no duelo o jogador ativo permanece 0', () => {
    const state = gameReducer(gameReducer(started(duel(), 3), answer({ correct: true })), { type: 'NEXT' });
    expect(state.activePlayer).toBe(0);
  });

  it('em survival reduz o limite de tempo conforme os acertos do jogador 0', () => {
    const state = withPlayer(started(survival(), 3), 0, { correct: 4 });
    const answered = gameReducer(state, answer());
    expect(answered.players[0].correct).toBe(5);
    const next = gameReducer(answered, { type: 'NEXT' });
    expect(next.roundLimitMs).toBe(9500);
  });

  it('finaliza o jogo depois da ultima pergunta', () => {
    const answered = gameReducer(started(solo(), 1), answer());
    const done = gameReducer(answered, { type: 'NEXT' });
    expect(done.phase).toBe('finished');
    expect(done.history).toHaveLength(1);
    expect(done.index).toBe(0);
    expect(done.perfect).toBe(false);
    expect(done.perfectBonus).toBe(0);
  });

  it('na maratona um erro nao encerra e o relogio desconta o tempo da resposta e da revelacao', () => {
    const state = started(solo({ mode: 'marathon' }), 5);
    expect(state.roundLimitMs).toBe(MARATHON_MS);
    expect(state.marathonLeftMs).toBe(MARATHON_MS);

    const answered = gameReducer(state, answer({ correct: false, elapsedMs: 4000 }));
    expect(answered.phase).toBe('reveal');
    expect(answered.players[0].lives).toBe(0);
    expect(answered.players[0].wrong).toBe(1);
    expect(answered.marathonLeftMs).toBe(MARATHON_MS - 4000);

    const next = gameReducer(answered, { type: 'NEXT' });
    expect(next.phase).toBe('question');
    expect(next.index).toBe(1);
    expect(next.marathonLeftMs).toBe(MARATHON_MS - 4000 - REVEAL_MS);
    expect(next.roundLimitMs).toBe(next.marathonLeftMs);
  });

  it('na maratona o orcamento inicial e o tempo escolhido', () => {
    const state = started(solo({ mode: 'marathon', marathonMs: 60_000 }), 5);
    expect(state.roundLimitMs).toBe(60_000);
    expect(state.marathonLeftMs).toBe(60_000);
  });

  it('na maratona o tempo esgotado encerra a partida na proxima musica', () => {
    const state = started(solo({ mode: 'marathon' }), 5);
    const answered = gameReducer(state, answer({ elapsedMs: MARATHON_MS - 500 }));
    const done = gameReducer(answered, { type: 'NEXT' });
    expect(done.phase).toBe('finished');
    expect(done.players[0].correct).toBe(1);
    expect(done.marathonLeftMs).toBeLessThan(MARATHON_MIN_ROUND_MS);
  });

  it('em survival finaliza assim que alguem fica sem vidas', () => {
    const state = withPlayer(started(survival(), 5), 0, { lives: 1 });
    const answered = gameReducer(state, answer({ correct: false }));
    expect(answered.players[0].lives).toBe(0);
    const done = gameReducer(answered, { type: 'NEXT' });
    expect(done.phase).toBe('finished');
    expect(done.index).toBe(0);
  });

  it('em survival continua enquanto houver vidas e perguntas', () => {
    const answered = gameReducer(started(survival(), 5), answer({ correct: false }));
    expect(gameReducer(answered, { type: 'NEXT' }).phase).toBe('question');
  });

  describe('bonus de partida perfeita', () => {
    function playPerfect(count: number, overrides: Partial<GameSettings> = {}): GameState {
      let state = started(solo(overrides), count);
      for (let i = 0; i < count; i++) {
        state = gameReducer(state, answer());
        state = gameReducer(state, { type: 'NEXT' });
      }
      return state;
    }

    it('concede 500 pontos em partida solo sem erros com 5+ perguntas', () => {
      const done = playPerfect(5);
      expect(done.phase).toBe('finished');
      expect(done.perfect).toBe(true);
      expect(done.perfectBonus).toBe(PERFECT_BONUS);
      const rawScore = done.players[0].score - PERFECT_BONUS;
      expect(rawScore).toBeGreaterThan(0);
    });

    it('nao concede com menos de 5 perguntas', () => {
      const done = playPerfect(4);
      expect(done.perfect).toBe(false);
      expect(done.perfectBonus).toBe(0);
    });

    it('nao concede se houve algum erro', () => {
      let state = started(solo(), 5);
      for (let i = 0; i < 5; i++) {
        state = gameReducer(state, answer({ correct: i !== 2 }));
        state = gameReducer(state, { type: 'NEXT' });
      }
      expect(state.perfect).toBe(false);
      expect(state.perfectBonus).toBe(0);
    });

    it('nao concede em survival', () => {
      const done = playPerfect(5, { mode: 'survival' });
      expect(done.perfect).toBe(false);
    });

    it('nao concede em multiplayer', () => {
      let state = started(duel(), 5);
      for (let i = 0; i < 5; i++) {
        state = gameReducer(state, answer());
        state = gameReducer(state, { type: 'NEXT' });
      }
      expect(state.phase).toBe('finished');
      expect(state.perfect).toBe(false);
    });

    it('o bonus e somado exatamente uma vez ao placar', () => {
      const withoutBonus = (() => {
        let state = started(solo(), 5);
        for (let i = 0; i < 4; i++) {
          state = gameReducer(state, answer());
          state = gameReducer(state, { type: 'NEXT' });
        }
        state = gameReducer(state, answer());
        return state.players[0].score;
      })();
      expect(playPerfect(5).players[0].score).toBe(withoutBonus + PERFECT_BONUS);
    });
  });
});

describe('POWER_UP', () => {
  const powerUp = (powerUp: PowerUpType, playerId = 0, eliminate?: string[]): GameAction => ({
    type: 'POWER_UP',
    playerId,
    powerUp,
    eliminate,
  });

  it('com a opcao desligada nao consome nem altera a partida', () => {
    const state = withPlayer(started(solo()), 0, { powerUps: { fifty: 1, skip: 1, time: 1, double: 1 } });
    (['fifty', 'skip', 'time', 'double'] as PowerUpType[]).forEach((type) => {
      expect(gameReducer(state, powerUp(type, 0, ['Outra A']))).toBe(state);
    });
    const duelState = started(duel());
    expect(gameReducer(duelState, powerUp('time'))).toBe(duelState);
  });

  describe('com a opcao ligada', () => {
    const on = (overrides: Partial<GameSettings> = {}, spares = 1) =>
      started(solo({ powerUps: true, ...overrides }), 3, spares);

    it('cada power-up comeca com 1 e o padrao continua sem nenhum', () => {
      expect(on().players[0].powerUps).toEqual({ fifty: 1, skip: 1, time: 1, double: 1 });
      expect(started(solo()).players[0].powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 });
    });

    it('50/50 tira so alternativas erradas, no maximo 2, e gasta o item', () => {
      const next = gameReducer(on(), powerUp('fifty', 0, ['Outra A', 'Title q0', 'Outra B', 'Outra C', 'inventada']));
      expect(next.eliminated).toEqual(['Outra A', 'Outra B']);
      expect(next.players[0].powerUps.fifty).toBe(0);
      expect(gameReducer(next, powerUp('fifty', 0, ['Outra C']))).toBe(next);
    });

    it('50/50 nao age em pergunta complete, sem pergunta, ja eliminada ou sem lista', () => {
      const complete = started(solo({ powerUps: true, mode: 'complete' }));
      const completeQ = {
        ...complete,
        questions: complete.questions.map((q, i) => (i === 0 ? { ...q, kind: 'complete' as const } : q)),
      };
      expect(gameReducer(completeQ, powerUp('fifty', 0, ['Outra A']))).toBe(completeQ);

      const missing = { ...on(), index: 99 };
      expect(gameReducer(missing, powerUp('fifty', 0, ['Outra A']))).toBe(missing);

      const used = gameReducer(on(), powerUp('fifty', 0, ['Outra A', 'Outra B']));
      expect(gameReducer(used, powerUp('fifty', 0, ['Outra C']))).toBe(used);

      const noList = on();
      expect(gameReducer(noList, { type: 'POWER_UP', playerId: 0, powerUp: 'fifty' })).toBe(noList);
    });

    it('timeout na maratona zera o relogio restante', () => {
      const state = started(solo({ mode: 'marathon', powerUps: true }), 3);
      const next = gameReducer(state, { type: 'TIMEOUT' });
      expect(next.marathonLeftMs).toBe(0);
    });

    it('depois de responder o power-up nao gasta o item', () => {
      const answered = gameReducer(started(duel({ powerUps: true })), answer({ correct: false, answer: 'nope' }));
      expect(answered.phase).toBe('question');
      expect(gameReducer(answered, powerUp('time'))).toBe(answered);
    });

    it('dobro com a marca ja ligada nao gasta de novo', () => {
      const marked = withPlayer(on(), 0, { doubleNext: true });
      expect(gameReducer(marked, powerUp('double'))).toBe(marked);
    });

    it('pular nao vale na maratona', () => {
      const marathon = on({ mode: 'marathon' });
      expect(gameReducer(marathon, powerUp('skip'))).toBe(marathon);
    });

    it('jogador inexistente nao gasta power-up', () => {
      const state = on();
      expect(gameReducer(state, powerUp('time', 9))).toBe(state);
    });

    it('50/50 sem alternativa errada valida nao faz nada', () => {
      const state = on();
      expect(gameReducer(state, powerUp('fifty', 0, ['Title q0']))).toBe(state);
      expect(gameReducer(state, powerUp('fifty', 0, []))).toBe(state);
    });

    it('com 3 alternativas o 50/50 tira so uma', () => {
      const state = on();
      const three = {
        ...state,
        questions: state.questions.map((q, i) => (i === 0 ? { ...q, options: ['Title q0', 'Outra A', 'Outra B'] } : q)),
      };
      expect(gameReducer(three, powerUp('fifty', 0, ['Outra A', 'Outra B'])).eliminated).toEqual(['Outra A']);
    });

    it('pular troca por uma reserva e gasta o item; sem reserva nao faz nada', () => {
      const next = gameReducer(on(), powerUp('skip'));
      expect(next.questions[0].track.id).toBe('sp0');
      expect(next.players[0].powerUps.skip).toBe(0);
      expect(next.roundKey).toBe('0-s1');
      const none = on({}, 0);
      expect(gameReducer(none, powerUp('skip'))).toBe(none);
    });

    it('tempo soma TIME_BONUS_MS e dobro marca a proxima resposta', () => {
      const timed = gameReducer(on(), powerUp('time'));
      expect(timed.bonusMs).toBe(TIME_BONUS_MS);
      expect(timed.players[0].powerUps.time).toBe(0);
      const doubled = gameReducer(on(), powerUp('double'));
      expect(doubled.players[0].doubleNext).toBe(true);
      expect(gameReducer(doubled, powerUp('double'))).toBe(doubled);
    });

    it('nao usa fora da pergunta, sem saldo, depois de responder ou fora da vez', () => {
      const counting = createInitialState(solo({ powerUps: true }), makeQuestions(2), []);
      expect(gameReducer(counting, powerUp('time'))).toBe(counting);

      const empty = withPlayer(on(), 0, { powerUps: { fifty: 0, skip: 0, time: 0, double: 0 } });
      expect(gameReducer(empty, powerUp('time'))).toBe(empty);

      const answered = gameReducer(on({ multiplayer: 'turns', playerNames: ['A', 'B'] }), answer());
      expect(gameReducer(answered, powerUp('time'))).toBe(answered);

      const turn = on({ multiplayer: 'turns', playerNames: ['A', 'B'] });
      expect(gameReducer(turn, powerUp('time', 1))).toBe(turn);
    });

    it('nao mexe na formula de pontos: a mesma resposta vale igual com e sem power-ups', () => {
      const base = gameReducer(started(solo()), answer());
      const withBar = gameReducer(on(), answer());
      expect(withBar.players[0].score).toBe(base.players[0].score);
    });

    it('o bonus de tempo amplia o limite usado na pontuacao', () => {
      const timed = gameReducer(on(), powerUp('time'));
      const plain = gameReducer(on(), answer({ timeLeftMs: 10_000 }));
      const bonus = gameReducer(timed, answer({ timeLeftMs: 10_000 }));
      expect(bonus.players[0].score).toBeLessThanOrEqual(plain.players[0].score);
    });
  });
});

describe('SKIP_BROKEN', () => {
  it('ignora fora da fase de pergunta', () => {
    const state = createInitialState(solo(), makeQuestions(1), makeQuestions(1, 'sp'));
    expect(gameReducer(state, { type: 'SKIP_BROKEN' })).toBe(state);
  });

  it('troca a pergunta por uma reserva sem consumir power-up', () => {
    const state = started(solo(), 2, 1);
    const next = gameReducer(state, { type: 'SKIP_BROKEN' });
    expect(next.questions[0].track.id).toBe('sp0');
    expect(next.questions[0].id).toBe('q0');
    expect(next.spares).toEqual([]);
    expect(next.skipCount).toBe(1);
    expect(next.roundKey).toBe('0-s1');
    expect(next.players[0].powerUps).toEqual({ fifty: 0, skip: 0, time: 0, double: 0 });
  });

  it('pode pular varias vezes seguidas incrementando o roundKey', () => {
    let state = started(solo(), 2, 2);
    state = gameReducer(state, { type: 'SKIP_BROKEN' });
    state = gameReducer(state, { type: 'SKIP_BROKEN' });
    expect(state.roundKey).toBe('0-s2');
    expect(state.skipCount).toBe(2);
    expect(state.questions[0].track.id).toBe('sp1');
  });

  it('sem reservas equivale a um timeout', () => {
    const state = started(solo(), 2, 0);
    const next = gameReducer(state, { type: 'SKIP_BROKEN' });
    expect(next).toEqual(gameReducer(state, { type: 'TIMEOUT' }));
    expect(next.phase).toBe('reveal');
    expect(next.answers[0].timedOut).toBe(true);
  });

  it('reserva invalida (item indefinido) deixa o estado intacto', () => {
    // Defesa: lista de reservas nao vazia cujo primeiro item e indefinido.
    const state = { ...started(solo(), 2, 0), spares: [undefined as unknown as Question] };
    expect(gameReducer(state, { type: 'SKIP_BROKEN' })).toBe(state);
  });
});

describe('acao desconhecida', () => {
  it('retorna o mesmo estado', () => {
    const state = started(solo());
    expect(gameReducer(state, { type: 'NOPE' } as unknown as GameAction)).toBe(state);
  });
});
