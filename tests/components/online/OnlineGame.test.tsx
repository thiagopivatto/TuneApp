import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { VolumeProvider } from '../../../src/context/VolumeContext';
import OnlineGame from '../../../src/components/online/OnlineGame';
import { audioEngine } from '../../../src/audio/audioEngine';
import { unlockAudio } from '../../../src/audio/context';
import {
  playCorrectSound,
  playGoSound,
  playHeartbeatSound,
  playRevealSound,
  playTickSound,
  playWrongSound,
} from '../../../src/utils/sound';
import { setLiteOverride } from '../../../src/audio/liteMode';
import { REVEAL_MS } from '../../../src/game/rules';
import { setReducedMotion } from '../../mocks/motionState';
import { captured, resetCaptured } from '../../helpers/g5-childMocks';
import {
  type AuthValue,
  makeAuth,
  makeLastResult,
  makeMatch,
  makePlayer,
  makeReveal,
  makeRound,
  makeSource,
} from '../../helpers/g5-fixtures';

type Game = ReturnType<typeof import('../../../src/online/useOnlineMatch').useOnlineMatch>;

const h = vi.hoisted(() => ({
  auth: null as unknown,
  game: null as unknown,
}));

vi.mock('../../../src/context/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('../../../src/online/useOnlineMatch', () => ({ useOnlineMatch: vi.fn(() => h.game) }));
vi.mock('../../../src/audio/audioEngine', () => ({
  audioEngine: { stopAll: vi.fn(), setVolume: vi.fn() },
}));
vi.mock('../../../src/audio/context', () => ({ unlockAudio: vi.fn() }));
vi.mock('../../../src/utils/sound', () => ({
  playCorrectSound: vi.fn(),
  playGoSound: vi.fn(),
  playHeartbeatSound: vi.fn(),
  playRevealSound: vi.fn(),
  playTickSound: vi.fn(),
  playWrongSound: vi.fn(),
}));
vi.mock('../../../src/components/game/AnswerOptions', async () => ({
  default: (await import('../../helpers/g5-childMocks')).AnswerOptionsStub,
}));
vi.mock('../../../src/components/game/RevealCard', async () => ({
  default: (await import('../../helpers/g5-childMocks')).RevealCardStub,
}));
vi.mock('../../../src/components/game/TimerBar', async () => ({
  default: (await import('../../helpers/g5-childMocks')).TimerBarStub,
}));
vi.mock('../../../src/components/game/Confetti', async () => ({
  default: (await import('../../helpers/g5-childMocks')).ConfettiStub,
}));
vi.mock('../../../src/components/game/FloatingPoints', async () => ({
  default: (await import('../../helpers/g5-childMocks')).FloatingPointsStub,
}));
vi.mock('../../../src/components/game/AudioVisualizer', async () => ({
  default: (await import('../../helpers/g5-childMocks')).AudioVisualizerStub,
}));
vi.mock('../../../src/components/online/OnlineScoreboard', async () => ({
  default: (await import('../../helpers/g5-childMocks')).OnlineScoreboardStub,
}));

let auth: AuthValue;
let onFinish: ReturnType<typeof vi.fn>;
let onQuit: ReturnType<typeof vi.fn>;

function makeGame(overrides: Partial<Record<keyof Game, unknown>> = {}): Game {
  const round = makeRound();
  return {
    phase: 'question',
    countdown: 3,
    match: makeMatch({ playlist: 'duel_1v1', isRanked: true, region: 'SA' }),
    players: [
      makePlayer({ displayName: 'Eu', score: 300, combo: 2, bestCombo: 3, correct: 2, fastestMs: 900 }),
      makePlayer({ actorKey: 'u:ana', userId: 'ana', displayName: 'Ana', team: 1, score: 100 }),
    ],
    rounds: [round, makeRound({ roundIndex: 1, trackId: 't2' })],
    roundIndex: 0,
    currentRound: round,
    limitMs: 10000,
    timeLeftMs: 10000,
    audioStatus: 'running',
    buffering: false,
    myPick: null,
    answeredActors: [],
    reveal: null,
    lastResult: null,
    resultSeq: 0,
    getElapsed: vi.fn(() => 1234),
    selectOption: vi.fn(async () => undefined),
    requestNextRound: vi.fn(async () => undefined),
    resumeBlockedAudio: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as Game;
}

function ui() {
  return (
    <LanguageProvider>
      <VolumeProvider>
        <OnlineGame matchId="m1" onFinish={onFinish} onQuit={onQuit} />
      </VolumeProvider>
    </LanguageProvider>
  );
}

function renderGame(overrides: Partial<Record<keyof Game, unknown>> = {}) {
  h.game = makeGame(overrides);
  const utils = render(ui());
  return {
    ...utils,
    update: (patch: Partial<Record<keyof Game, unknown>>) => {
      h.game = { ...(h.game as object), ...patch };
      utils.rerender(ui());
    },
  };
}

const game = () => h.game as Game;
const fire = (key: string) => fireEvent.keyDown(window, { key });

beforeEach(() => {
  setLiteOverride(false);
  localStorage.setItem('language', 'en');
  localStorage.setItem('volume', '40');
  localStorage.setItem('isMuted', 'true');
  auth = makeAuth();
  h.auth = auth;
  onFinish = vi.fn();
  onQuit = vi.fn();
  resetCaptured();
});

describe('OnlineGame - carregamento', () => {
  it('mostra o spinner enquanto a fase e "loading"', () => {
    renderGame({ phase: 'loading' });
    expect(screen.getByText('Loading songs...')).toBeInTheDocument();
    expect(captured.answerOptions).toBeNull();
  });

  it('mostra o spinner quando nao ha rodada atual', () => {
    renderGame({ currentRound: null });
    expect(screen.getByText('Loading songs...')).toBeInTheDocument();
  });

  it('mostra o spinner quando a partida ainda nao foi carregada', () => {
    renderGame({ match: null });
    expect(screen.getByText('Loading songs...')).toBeInTheDocument();
  });

  it('passa matchId e onFinish ao hook da partida', async () => {
    const { useOnlineMatch } = await import('../../../src/online/useOnlineMatch');
    renderGame();
    expect(useOnlineMatch).toHaveBeenCalledWith('m1', onFinish);
  });
});

describe('OnlineGame - chat durante a partida', () => {
  it.each(['countdown', 'question', 'reveal'] as const)('fase %s: celular mantem o botaozinho de chat, sem reacoes', (phase) => {
    renderGame({ phase, countdown: 3 });
    expect(screen.getByRole('button', { name: /chat/i })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /reaction/i })).not.toBeInTheDocument();
  });

  it('fase loading nao mostra chat', () => {
    renderGame({ phase: 'loading', countdown: 3 });
    expect(screen.queryByRole('button', { name: /chat/i })).not.toBeInTheDocument();
  });

  it('o codigo da partida usa o chat da sala, sem reacoes', () => {
    const source = readFileSync(path.resolve(__dirname, '../../../src/components/online/OnlineGame.tsx'), 'utf8');
    expect(source).toMatch(/OnlineMatchChat/);
    expect(source).not.toMatch(/quick_chat|match-react/);
  });
});

describe('OnlineGame - contagem inicial', () => {
  it('exibe a contagem com o tema, toca o tick e usa o volume/mudo salvos', () => {
    renderGame({ phase: 'countdown', countdown: 3 });
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getAllByText('1v1 Solo Duel').length).toBeGreaterThan(0);
    expect(screen.getByText('Top Hits')).toBeInTheDocument();
    expect(playTickSound).toHaveBeenCalledWith(100, false);
    expect(playGoSound).not.toHaveBeenCalled();
    expect(screen.getByTestId('countdown-ring')).toBeInTheDocument();
  });

  it('mostra o nome do tema selecionado quando existe', () => {
    renderGame({
      phase: 'countdown',
      match: makeMatch({ playlist: 'casual', selectedSource: makeSource({ name: 'Queen' }) }),
    });
    expect(screen.getByText('Queen')).toBeInTheDocument();
    expect(screen.queryByText('Top Hits')).not.toBeInTheDocument();
  });

  it('em zero mostra "GO!" e toca o som de largada', () => {
    renderGame({ phase: 'countdown', countdown: 0 });
    expect(screen.getByText('GO!')).toBeInTheDocument();
    expect(playGoSound).toHaveBeenCalledWith(100, false);
    expect(playTickSound).not.toHaveBeenCalled();
  });

  it('toca um tick a cada mudanca da contagem', () => {
    const { update } = renderGame({ phase: 'countdown', countdown: 3 });
    update({ countdown: 2 });
    update({ countdown: 1 });
    expect(playTickSound).toHaveBeenCalledTimes(3);
  });

  it('com movimento reduzido nao exibe o anel animado', () => {
    setReducedMotion(true);
    renderGame({ phase: 'countdown', countdown: 2 });
    expect(screen.queryByTestId('countdown-ring')).toBeNull();
  });

  it('fora da fase de contagem nao ha overlay nem sons', () => {
    renderGame({ phase: 'question' });
    expect(screen.queryByText('GO!')).not.toBeInTheDocument();
    expect(playTickSound).not.toHaveBeenCalled();
    expect(playGoSound).not.toHaveBeenCalled();
  });
});

describe('OnlineGame - cabecalho, placar e cronometro', () => {
  it('mostra playlist, regiao, numero da questao e codigo da sala', () => {
    renderGame({ roundIndex: 1 });
    expect(screen.getByText('1v1 Solo Duel')).toBeInTheDocument();
    expect(screen.getByText('Round 2/2')).toBeInTheDocument();
    expect(screen.getByText('ABC123')).toBeInTheDocument();
  });

  it('repassa os dados da partida ao placar online', () => {
    const g = renderGame({ answeredActors: ['u:ana'] });
    expect(captured.scoreboard).toMatchObject({
      playlist: 'duel_1v1',
      players: game().players,
      selfActorKey: 'u:me',
      answeredActors: ['u:ana'],
      answering: true,
    });
    g.update({ phase: 'reveal', reveal: makeReveal() });
    expect(captured.scoreboard?.answering).toBe(false);
  });

  it('repassa o estado do cronometro ao TimerBar', () => {
    const g = renderGame({ buffering: true });
    expect(captured.timerBar).toMatchObject({
      getElapsed: game().getElapsed,
      limitMs: 10000,
      buffering: true,
      running: true,
      frozenMs: null,
    });
    g.update({ audioStatus: 'loading' });
    expect(captured.timerBar?.running).toBe(false);
  });

  it('o cronometro congela no tempo da minha resposta enquanto aguarda os outros', () => {
    renderGame({ myPick: 'Song A' });
    expect(captured.timerBar?.frozenMs).toBe(1234);
  });
});

describe('OnlineGame - pergunta e opcoes', () => {
  it('pergunta do tipo titulo', () => {
    renderGame();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
  });

  it('pergunta do tipo artista', () => {
    renderGame({ currentRound: makeRound({ kind: 'artist' }) });
    expect(screen.getByText('Who is the artist?')).toBeInTheDocument();
  });

  it('pergunta do tipo ano', () => {
    renderGame({ currentRound: makeRound({ kind: 'year' }) });
    expect(screen.getByText('Which year is this?')).toBeInTheDocument();
  });

  it('configura AnswerOptions habilitado durante a pergunta', () => {
    renderGame({ players: [makePlayer({ displayName: 'Eu' }), makePlayer({ actorKey: 'u:b', displayName: 'Bia' })] });
    expect(captured.answerOptions).toMatchObject({
      options: ['Song A', 'Song B', 'Song C', 'Song D'],
      eliminated: [],
      disabled: false,
      revealed: false,
      correctAnswer: '',
      picks: [],
      keyLabels: [['1'], ['2'], ['3'], ['4'], ['5']],
      playerTags: ['Eu', 'Bia'],
    });
  });

  it.each([
    ['fora da fase de pergunta', { phase: 'countdown' }],
    ['audio ainda carregando', { audioStatus: 'loading' }],
    ['audio bloqueado', { audioStatus: 'blocked' }],
    ['ja respondeu', { myPick: 'Song A' }],
  ])('desabilita as opcoes: %s', (_label, patch) => {
    renderGame(patch);
    expect(captured.answerOptions?.disabled).toBe(true);
  });

  it('clicar em uma opcao envia a resposta', () => {
    renderGame();
    fireEvent.click(screen.getByText('opt:Song C'));
    expect(game().selectOption).toHaveBeenCalledWith('Song C');
  });

  it('ao responder mostra o aviso de espera e a escolha propria em picks', () => {
    renderGame({ myPick: 'Song A', timeLeftMs: 6000 });
    expect(screen.getByText('Answer locked! Waiting for other players...')).toBeInTheDocument();
    expect(captured.answerOptions?.picks).toEqual([{ playerId: 0, answer: 'Song A' }]);
  });

  it('usa o indice do jogador local em picks e cai em 0 se ele nao esta na lista', () => {
    const g = renderGame({
      myPick: 'Song B',
      players: [makePlayer({ actorKey: 'u:ana', displayName: 'Ana' }), makePlayer({ displayName: 'Eu' })],
    });
    expect(captured.answerOptions?.picks).toEqual([{ playerId: 1, answer: 'Song B' }]);
    g.update({ players: [makePlayer({ actorKey: 'u:ana', displayName: 'Ana' })] });
    expect(captured.answerOptions?.picks).toEqual([{ playerId: 0, answer: 'Song B' }]);
  });
});

describe('OnlineGame - desfoque da capa e vinheta de perigo', () => {
  const blurOf = (container: HTMLElement) =>
    container.querySelector('img')!.getAttribute('style') ?? '';

  it('na pergunta a capa fica escondida enquanto o tempo passa', () => {
    const { update } = renderGame({ timeLeftMs: 10000 });
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    update({ timeLeftMs: 5000 });
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    update({ timeLeftMs: 0 });
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
  });

  it('limite zero nao divide por zero (razao 0)', () => {
    renderGame({ limitMs: 0, timeLeftMs: 0 });
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
  });

  it('antes da pergunta a capa continua escondida', () => {
    renderGame({ phase: 'countdown' });
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
  });

  it('na revelacao a capa fica nitida e a faixa de revelacao aparece', () => {
    const { container } = renderGame({ phase: 'reveal', reveal: makeReveal() });
    expect(blurOf(container)).toContain('blur(0px)');
    expect(captured.revealCard).not.toBeNull();
  });

  it('fase "reveal" sem dados de revelacao ainda esconde a capa', () => {
    renderGame({ phase: 'reveal', reveal: null });
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    expect(captured.revealCard).toBeNull();
  });

  it('o visualizador fica ativo apenas com audio rodando e sem buffering', () => {
    const g = renderGame();
    expect(captured.visualizer?.active).toBe(true);
    g.update({ buffering: true });
    expect(captured.visualizer?.active).toBe(false);
    g.update({ buffering: false, audioStatus: 'loading' });
    expect(captured.visualizer?.active).toBe(false);
  });

  it('exibe a vinheta nos ultimos 3s com audio rodando', () => {
    renderGame({ timeLeftMs: 3000 });
    expect(document.querySelector('.vignette-danger')).not.toBeNull();
  });

  it.each([
    ['mais de 3s restantes', { timeLeftMs: 3001 }],
    ['audio nao rodando', { timeLeftMs: 1000, audioStatus: 'blocked' }],
    ['fora da pergunta', { timeLeftMs: 1000, phase: 'countdown' }],
  ])('sem vinheta: %s', (_label, patch) => {
    renderGame(patch);
    expect(document.querySelector('.vignette-danger')).toBeNull();
  });

  it('sem vinheta com movimento reduzido', () => {
    setReducedMotion(true);
    renderGame({ timeLeftMs: 1000 });
    expect(document.querySelector('.vignette-danger')).toBeNull();
  });
});

describe('OnlineGame - batimento cardiaco', () => {
  it('toca o batimento a cada segundo nos ultimos 3 segundos', () => {
    const g = renderGame({ timeLeftMs: 3000 });
    expect(playHeartbeatSound).toHaveBeenCalledTimes(1);
    expect(playHeartbeatSound).toHaveBeenLastCalledWith(100, false);
    g.update({ timeLeftMs: 2000 });
    g.update({ timeLeftMs: 1000 });
    expect(playHeartbeatSound).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['tempo sobrando', { timeLeftMs: 8000 }],
    ['tempo esgotado', { timeLeftMs: 0 }],
    ['audio bloqueado', { timeLeftMs: 2000, audioStatus: 'blocked' }],
    ['fora da pergunta', { timeLeftMs: 2000, phase: 'reveal' }],
  ])('nao toca: %s', (_label, patch) => {
    renderGame(patch);
    expect(playHeartbeatSound).not.toHaveBeenCalled();
  });
});

describe('OnlineGame - atalhos de teclado', () => {
  it.each([
    ['1', 'Song A'],
    ['2', 'Song B'],
    ['3', 'Song C'],
    ['4', 'Song D'],
  ])('tecla %s escolhe "%s"', (key, answer) => {
    renderGame();
    const ev = new KeyboardEvent('keydown', { key, cancelable: true });
    act(() => {
      window.dispatchEvent(ev);
    });
    expect(game().selectOption).toHaveBeenCalledWith(answer);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('ignora teclas que nao sao atalhos', () => {
    renderGame();
    fire('5');
    fire('a');
    expect(game().selectOption).not.toHaveBeenCalled();
  });

  it('ignora o atalho quando a opcao nao existe', () => {
    renderGame({ currentRound: makeRound({ options: ['So', 'Duas'] }) });
    fire('3');
    expect(game().selectOption).not.toHaveBeenCalled();
  });

  it('ignora atalhos fora da fase de pergunta', () => {
    renderGame({ phase: 'reveal', reveal: makeReveal() });
    fire('1');
    expect(game().selectOption).not.toHaveBeenCalled();
  });

  it('ignora atalhos se ja respondeu', () => {
    renderGame({ myPick: 'Song A' });
    fire('2');
    expect(game().selectOption).not.toHaveBeenCalled();
  });

  it('ignora atalhos com o menu de sair aberto', () => {
    renderGame();
    fire('Escape');
    fire('1');
    expect(game().selectOption).not.toHaveBeenCalled();
  });

  it('remove o listener ao desmontar', () => {
    const { unmount } = renderGame();
    unmount();
    fire('1');
    expect(game().selectOption).not.toHaveBeenCalled();
  });
});

describe('OnlineGame - sair da partida', () => {
  it('o botao Sair abre a confirmacao e Continuar fecha', () => {
    renderGame();
    expect(screen.queryByText('Quit Game?')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quit' }));
    expect(screen.getByText('Quit Game?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Continue'));
    expect(screen.queryByText('Quit Game?')).not.toBeInTheDocument();
  });

  it('Escape alterna a confirmacao', () => {
    renderGame();
    fire('Escape');
    expect(screen.getByText('Quit Game?')).toBeInTheDocument();
    fire('Escape');
    expect(screen.queryByText('Quit Game?')).not.toBeInTheDocument();
  });

  it('confirmar para o audio, volta a presenca "online" e chama onQuit', () => {
    renderGame();
    fire('Escape');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quit' }));
    expect(audioEngine.stopAll).toHaveBeenCalledTimes(1);
    expect(auth.setPresenceActivity).toHaveBeenCalledWith('online');
    expect(onQuit).toHaveBeenCalledTimes(1);
  });
});

describe('OnlineGame - audio bloqueado', () => {
  it('mostra o botao e, ao clicar, desbloqueia o audio e retoma a faixa', () => {
    renderGame({ audioStatus: 'blocked' });
    fireEvent.click(screen.getByRole('button', { name: /Click to start the music/ }));
    expect(unlockAudio).toHaveBeenCalledTimes(1);
    expect(game().resumeBlockedAudio).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['audio rodando', { audioStatus: 'running' }],
    ['fora da pergunta', { audioStatus: 'blocked', phase: 'countdown' }],
  ])('nao mostra o botao: %s', (_label, patch) => {
    renderGame(patch);
    expect(screen.queryByRole('button', { name: /Click to start the music/ })).not.toBeInTheDocument();
  });
});

describe('OnlineGame - feedback do resultado (som, confete e tremor)', () => {
  it('nao toca nada sem resultado ou com resultSeq zero', () => {
    renderGame({ lastResult: makeLastResult(), resultSeq: 0 });
    renderGame({ lastResult: null, resultSeq: 3 });
    expect(playCorrectSound).not.toHaveBeenCalled();
    expect(playWrongSound).not.toHaveBeenCalled();
  });

  it('acerto toca o som com o combo e nao solta confete com combo baixo', () => {
    const g = renderGame();
    expect(captured.confetti?.burstKey).toBe(0);
    g.update({ lastResult: makeLastResult({ correct: true, combo: 3 }), resultSeq: 1 });
    expect(playCorrectSound).toHaveBeenCalledWith(100, false, 3);
    expect(captured.confetti?.burstKey).toBe(0);
  });

  it('acerto com combo >= 4 dispara o confete', () => {
    const g = renderGame();
    g.update({ lastResult: makeLastResult({ correct: true, combo: 4 }), resultSeq: 1 });
    expect(playCorrectSound).toHaveBeenCalledWith(100, false, 4);
    expect(captured.confetti?.burstKey).toBe(1);
    g.update({ lastResult: makeLastResult({ correct: true, combo: 5 }), resultSeq: 2 });
    expect(captured.confetti?.burstKey).toBe(2);
  });

  it('erro toca o som de erro (com e sem movimento reduzido)', () => {
    const g = renderGame();
    g.update({ lastResult: makeLastResult({ correct: false, combo: 0 }), resultSeq: 1 });
    expect(playWrongSound).toHaveBeenCalledWith(100, false);
    expect(playCorrectSound).not.toHaveBeenCalled();

    setReducedMotion(true);
    g.update({ lastResult: makeLastResult({ correct: false, combo: 0 }), resultSeq: 2 });
    expect(playWrongSound).toHaveBeenCalledTimes(2);
  });

  it('o confete usa 80 particulas', () => {
    renderGame();
    expect(captured.confetti?.amount).toBe(80);
  });
});

describe('OnlineGame - revelacao', () => {
  const reveal = (o: Parameters<typeof makeReveal>[0] = {}) =>
    makeReveal({
      answers: [
        { actorKey: 'u:me', answer: 'Song B', correct: true, points: 150, multiplier: 1.5, elapsedMs: 2500 },
        { actorKey: 'u:ana', answer: null, correct: false, points: 0, multiplier: 1, elapsedMs: 12000 },
        { actorKey: 'u:ghost', answer: 'Song A', correct: false, points: 0, multiplier: 1, elapsedMs: 1000 },
      ],
      ...o,
    });

  it('monta a pergunta revelada e os detalhes da faixa', () => {
    renderGame({ phase: 'reveal', reveal: reveal(), lastResult: makeLastResult() });
    const props = captured.revealCard!;
    expect(props.question).toEqual({
      id: 't1-0',
      kind: 'title',
      options: ['Song A', 'Song B', 'Song C', 'Song D'],
      correctAnswer: 'Song B',
      track: {
        id: 't1',
        title: 'Song B',
        preview: 'http://preview/1.mp3',
        artist: { id: '0', name: 'Artist X' },
        album: { id: '0', title: 'Album Y', cover: 'http://cover/1.jpg' },
        rank: 0,
      },
    });
    expect(props.details).toEqual({ albumTitle: 'Album Y', albumCover: 'http://cover/1.jpg', year: 1999 });
    expect(props).toMatchObject({
      multi: true,
      duel: false,
      durationMs: REVEAL_MS,
      roundKey: 'online-0',
      result: game().lastResult,
    });
  });

  it('ano de lancamento ausente vira undefined', () => {
    renderGame({ phase: 'reveal', reveal: reveal({ releaseYear: null }) });
    expect(captured.revealCard?.details.year).toBeUndefined();
  });

  it('mapeia as respostas por jogador, ignora desconhecidos e calcula o tempo restante', () => {
    renderGame({ phase: 'reveal', reveal: reveal() });
    expect(captured.revealCard?.answers).toEqual([
      {
        playerId: 0,
        answer: 'Song B',
        correct: true,
        timedOut: false,
        points: 150,
        multiplier: 1.5,
        timeLeftMs: 7500,
        elapsedMs: 2500,
      },
      {
        playerId: 1,
        answer: null,
        correct: false,
        timedOut: true,
        points: 0,
        multiplier: 1,
        timeLeftMs: 0, // elapsed > limite nunca fica negativo
        elapsedMs: 12000,
      },
    ]);
  });

  it('jogadores sem resposta na revelacao sao omitidos', () => {
    renderGame({ phase: 'reveal', reveal: reveal({ answers: [] }) });
    expect(captured.revealCard?.answers).toEqual([]);
  });

  it('converte os jogadores do servidor para o formato do RevealCard', () => {
    renderGame({ phase: 'reveal', reveal: reveal(), roundIndex: 1 });
    expect(captured.revealCard?.players[0]).toEqual({
      id: 0,
      name: 'Eu',
      score: 300,
      combo: 2,
      bestCombo: 3,
      correct: 2,
      wrong: 0,
      answered: 2,
      lives: 0,
      powerUps: { fifty: 0, skip: 0, time: 0, double: 0 },
      doubleNext: false,
      fastestMs: 900,
    });
    expect(captured.revealCard?.players).toHaveLength(2);
  });

  it('congela o cronometro no tempo da minha resposta, ou no limite se eu nao respondi', () => {
    const g = renderGame({ phase: 'reveal', reveal: reveal() });
    expect(captured.timerBar).toMatchObject({ frozenMs: 2500, running: true });
    g.update({ audioStatus: 'loading', reveal: reveal({ answers: [] }) });
    expect(captured.timerBar).toMatchObject({ frozenMs: 10000, running: true });
  });

  it('marca a ultima rodada com isLast (o texto "ver resultado" fica no RevealCard)', () => {
    const g = renderGame({ phase: 'reveal', reveal: reveal(), roundIndex: 0 });
    expect(screen.getByText('reveal-next')).toBeInTheDocument();
    expect(captured.revealCard?.isLast).toBe(false);
    g.update({ roundIndex: 1 });
    expect(screen.getByText('reveal-last')).toBeInTheDocument();
    expect(captured.revealCard?.isLast).toBe(true);
  });

  it('a troca de rodada e automatica: sem botao de pular e sem pedir a proxima rodada', () => {
    renderGame({ phase: 'reveal', reveal: reveal() });
    expect(captured.revealCard?.onNext).toBeUndefined();
    expect(captured.revealCard?.skippable).toBeFalsy();
    expect(game().requestNextRound).not.toHaveBeenCalled();
  });

  it('mostra o texto de reacao sobre a capa apenas na revelacao', () => {
    const g = renderGame({ lastResult: makeLastResult({ reaction: 'reactGood' }), resultSeq: 1 });
    expect(screen.queryByText('Nice one! 🎵')).not.toBeInTheDocument();
    g.update({ phase: 'reveal', reveal: reveal() });
    expect(screen.getByText('Nice one! 🎵')).toBeInTheDocument();
  });

  it('esconde a dica de espera e a imagem na revelacao', () => {
    renderGame({ phase: 'reveal', reveal: reveal(), myPick: 'Song B' });
    expect(screen.queryByText('Answer locked! Waiting for other players...')).not.toBeInTheDocument();
    expect(captured.answerOptions).toMatchObject({
      revealed: true,
      correctAnswer: 'Song B',
      disabled: true,
    });
    expect(captured.answerOptions?.picks).toEqual([
      { playerId: 0, answer: 'Song B' },
      { playerId: 1, answer: null },
    ]);
  });

  it('pontos flutuantes: so aparecem na revelacao de um acerto (sem multiplicador)', () => {
    const g = renderGame({ resultSeq: 4 });
    expect(captured.floatingPoints).toEqual({ resultId: 4, points: 0 });

    g.update({
      phase: 'reveal',
      reveal: reveal(),
      lastResult: makeLastResult({ correct: true, points: 150, multiplier: 1 }),
    });
    expect(captured.floatingPoints).toEqual({ resultId: 4, points: 150 });

    g.update({ lastResult: makeLastResult({ correct: false, points: 0, multiplier: 1 }) });
    expect(captured.floatingPoints?.points).toBe(0);

    g.update({ lastResult: null });
    expect(captured.floatingPoints).toEqual({ resultId: 4, points: 0 });
  });

  it('toca o som de revelacao 120ms depois de entrar na fase', () => {
    vi.useFakeTimers();
    renderGame({ phase: 'reveal', reveal: reveal() });
    expect(playRevealSound).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(119);
    });
    expect(playRevealSound).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(playRevealSound).toHaveBeenCalledWith(100, false);
  });

  it('cancela o som de revelacao se a fase muda antes de 120ms', () => {
    vi.useFakeTimers();
    const g = renderGame({ phase: 'reveal', reveal: reveal() });
    g.update({ phase: 'question', reveal: null });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(playRevealSound).not.toHaveBeenCalled();
  });

  it('fora da revelacao nao toca o som', () => {
    vi.useFakeTimers();
    renderGame();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(playRevealSound).not.toHaveBeenCalled();
  });
});

describe('OnlineGame - modos e placares', () => {
  it.each([
    ['doubles_2v2', '2v2 Doubles'],
    ['casual', 'Casual'],
  ] as const)('exibe a playlist %s no cabecalho e repassa ao placar', (playlist, label) => {
    renderGame({ match: makeMatch({ playlist, isRanked: playlist !== 'casual' }) });
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(captured.scoreboard?.playlist).toBe(playlist);
  });

  it('arena FFA repassa todos os jogadores ao placar e as tags ao AnswerOptions', () => {
    const players = ['A', 'B', 'C', 'D', 'E'].map((n, i) =>
      makePlayer({ actorKey: i === 0 ? 'u:me' : `u:${n}`, displayName: n }),
    );
    renderGame({ match: makeMatch({ playlist: 'arena_ffa', isRanked: true }), players });
    expect(captured.scoreboard?.players).toHaveLength(5);
    expect(captured.answerOptions?.playerTags).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('escolhe o rank mais alto e ignora um rank menor depois', () => {
    auth = makeAuth({
      profile: { level: 0, xp: 0 },
      ratings: {
        doubles_2v2: { tier: 4, division: 2 },
        arena_ffa: { tier: 2, division: 1 },
      },
    });
    h.auth = auth;
    renderGame();
    expect(captured.scoreboard).toMatchObject({ selfTier: 4, selfDivision: 2, selfXp: 0 });
  });

  it('repassa nivel, xp e o melhor rank da conta ao placar', () => {
    auth = makeAuth({
      profile: { level: 9, xp: 40 },
      ratings: {
        duel_1v1: { tier: 2, division: 1 },
        doubles_2v2: { tier: 5, division: 3 },
      },
    });
    h.auth = auth;
    renderGame();
    expect(captured.scoreboard).toMatchObject({ selfLevel: 9, selfXp: 40, selfTier: 5, selfDivision: 3 });
  });

  it('sem perfil e sem ratings o placar usa o progresso local e rank zero', () => {
    renderGame();
    expect(captured.scoreboard?.selfTier).toBe(0);
    expect(captured.scoreboard?.selfDivision).toBe(0);
  });

  it('aparelho leve esconde a capa na pergunta e zera o visualizador', () => {
    setLiteOverride(true);
    renderGame();
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    expect(captured.visualizer?.active).toBe(false);
  });

  it('a capa fica escondida na pergunta mesmo sem o ajuste antigo da sala', () => {
    renderGame();
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
  });

  it('na revelacao sem a minha resposta o cronometro congela no limite', () => {
    renderGame({
      phase: 'reveal',
      reveal: makeReveal({ answers: [] }),
    });
    expect(captured.timerBar?.frozenMs).toBe(10000);
  });
});
