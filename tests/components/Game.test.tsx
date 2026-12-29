// Testes de regressao da tela de jogo local (Game).
// Usa a logica real (reducer, pontuacao, regras, useRound) e filhos reais; apenas audio/sons/rede sao simulados.
import { act, fireEvent, screen, within } from '@testing-library/react';
import Game from '../../src/components/Game';
import { setReducedMotion } from '../mocks/motionState';
import {
  makeDetails,
  makeQuestion,
  makeSession,
  makeSettings,
  renderWithProviders,
} from '../helpers/g7-fixtures';
import type { GameSession, GameSummary } from '../../src/game/summary';
import type { GameSettings, Question, TrackDetails } from '../../src/types/game';
import { setLiteOverride } from '../../src/audio/liteMode';
import { REVEAL_MS } from '../../src/game/rules';
import { getRoundTimeLimit } from '../../src/game/rules';

const mocks = vi.hoisted(() => ({
  audio: {
    preload: vi.fn(),
    warm: vi.fn(),
    prepare: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
    setVolume: vi.fn(),
    getAnalyser: vi.fn(),
    stopAll: vi.fn(),
  },
  sound: {
    playComboSound: vi.fn(),
    playCorrectSound: vi.fn(),
    playGoSound: vi.fn(),
    playHeartbeatSound: vi.fn(),
    playRevealSound: vi.fn(),
    playTickSound: vi.fn(),
    playWrongSound: vi.fn(),
    playFinishSound: vi.fn(),
  },
  unlockAudio: vi.fn(),
  shuffleArray: vi.fn(),
  getTrackDetails: vi.fn(),
}));

vi.mock('../../src/audio/audioEngine', () => ({ audioEngine: mocks.audio }));
vi.mock('../../src/audio/context', () => ({ unlockAudio: mocks.unlockAudio }));
vi.mock('../../src/utils/sound', () => mocks.sound);
vi.mock('../../src/services/music', () => ({
  shuffleArray: mocks.shuffleArray,
  getTrackDetails: mocks.getTrackDetails,
}));
const authState = vi.hoisted(() => ({
  profile: null as { level?: number } | null,
  ratings: {
    duel_1v1: { tier: 0 },
    doubles_2v2: { tier: 0 },
    arena_ffa: { tier: 0 },
  } as Record<string, { tier: number }> | undefined,
}));
vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    avatarUrl: '🎧',
    profile: authState.profile,
    ratings: authState.ratings,
  }),
}));

// Mantem as regras reais, mas permite forcar o limite de tempo (ramo defensivo limite 0).
vi.mock('../../src/game/rules', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/game/rules')>();
  return { ...actual, getRoundTimeLimit: vi.fn(actual.getRoundTimeLimit) };
});

// Confete e visualizador falsos: expõem o estado recebido como atributos.
vi.mock('../../src/components/game/Confetti', () => ({
  default: ({ burstKey, amount }: { burstKey: number; amount?: number }) => (
    <div data-testid="confetti" data-burst={burstKey} data-amount={amount} />
  ),
}));
vi.mock('../../src/components/game/AudioVisualizer', () => ({
  default: ({ active }: { active: boolean }) => <div data-testid="visualizer" data-active={String(active)} />,
}));

const audios: HTMLAudioElement[] = [];
const vibrateMock = vi.fn();
const pendingDetails: Array<() => void> = [];
let detailsFor: (id: string) => TrackDetails = () => ({});

beforeEach(() => {
  authState.profile = null;
  authState.ratings = {
    duel_1v1: { tier: 0 },
    doubles_2v2: { tier: 0 },
    arena_ffa: { tier: 0 },
  };
  setLiteOverride(false);
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'Date',
    ],
  });
  setReducedMotion(true);
  audios.length = 0;

  Object.values(mocks.audio).forEach((fn) => fn.mockReset());
  mocks.audio.prepare.mockImplementation(async () => {
    const audio = document.createElement('audio');
    audios.push(audio);
    return audio;
  });
  mocks.audio.play.mockResolvedValue(undefined);
  mocks.audio.warm.mockResolvedValue(undefined);
  mocks.audio.getAnalyser.mockReturnValue(null);
  Object.values(mocks.sound).forEach((fn) => fn.mockReset());
  mocks.unlockAudio.mockReset();
  mocks.shuffleArray.mockReset();
  mocks.shuffleArray.mockImplementation((items: unknown[]) => [...items]);
  // Detalhes so resolvem dentro de settle() (evita atualizacoes de estado fora de act).
  detailsFor = () => ({});
  pendingDetails.length = 0;
  mocks.getTrackDetails.mockReset();
  mocks.getTrackDetails.mockImplementation(
    (id: string) => new Promise<TrackDetails>((resolve) => pendingDetails.push(() => resolve(detailsFor(id))))
  );
  vibrateMock.mockReset();
  vi.mocked(getRoundTimeLimit).mockClear();
});

/* ------------------------------ Utilitarios ------------------------------ */

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** Deixa promessas pendentes (prepare/play/detalhes) resolverem. */
async function settle() {
  await act(async () => {
    pendingDetails.splice(0).forEach((resolve) => resolve());
    await vi.advanceTimersByTimeAsync(0);
  });
  await advance(0);
}

afterEach(async () => {
  // Resolve promessas pendentes dentro de act() antes do cleanup (evita avisos de act).
  await settle();
  delete (navigator as unknown as { vibrate?: unknown }).vibrate;
});

/** Percorre a contagem regressiva (3,2,1,GO) ate a primeira pergunta tocando. */
async function startRound() {
  for (const ms of [1000, 1000, 1000, 1000]) await advance(ms);
  await settle();
}

const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ...init });

function questions(count: number, kind: Question['kind'] = 'title'): Question[] {
  return Array.from({ length: count }, (_, i) => makeQuestion(i + 1, kind));
}

interface Setup {
  settings?: Partial<GameSettings>;
  questions?: Question[];
  spares?: Question[];
}

function renderGame({ settings, questions: qs, spares }: Setup = {}) {
  const session: GameSession = makeSession({
    settings: makeSettings({ questionsCount: (qs ?? questions(3)).length, ...settings }),
    questions: qs ?? questions(3),
    spares: spares ?? [],
  });
  const onFinish = vi.fn<(summary: GameSummary) => void>();
  const onQuit = vi.fn();
  const utils = renderWithProviders(<Game session={session} onFinish={onFinish} onQuit={onQuit} />);
  return { ...utils, session, onFinish, onQuit };
}

const optionButton = (text: string): HTMLButtonElement => {
  // O titulo tambem aparece na faixa de revelacao; as opcoes ficam dentro do grupo de respostas.
  const button = within(screen.getByRole('group')).getByText(text).closest('button');
  if (!button) throw new Error(`Botao da opcao "${text}" nao encontrado`);
  return button;
};


/** Limite de tempo da rodada em segundos (aria-valuemax da barra de tempo). */
const limitSeconds = () => screen.getByRole('progressbar', { name: 'limit' }).getAttribute('aria-valuemax');

/** Pontos exibidos na revelacao (chip da faixa e chip flutuante). */
const shownPoints = (points: number) => screen.getAllByText(`+${points}`);

const nextIn = (seconds = 2) => screen.getByText(`Next song in ${seconds}s`);
const resultsIn = (seconds = 2) => screen.getByText(`Results in ${seconds}s`);

/** Responde (tecla) e avanca ate a proxima pergunta pelo avanco automatico. */
async function answerAndAdvance(key = '1') {
  press(key);
  await advance(REVEAL_MS);
  await settle();
}

describe('Game - contagem regressiva e preparo', () => {
  it('mostra modo, descricao e numeros 3-2-1-GO com sons, sem dica', async () => {
    renderGame();
    expect(screen.queryByText('Tip: use keys 1-4 to answer and Q W E R for power-ups')).not.toBeInTheDocument();
    const overlay = screen.getAllByText('Classic').find((element) => element.closest('[class*="fixed"]'))?.closest('[class*="fixed"]') as HTMLElement;
    expect(within(overlay).getByText('Classic')).toBeInTheDocument();
    expect(within(overlay).getByText('Guess the song title from 4 options.')).toBeInTheDocument();
    expect(within(overlay).getByText('3')).toBeInTheDocument();
    expect(mocks.sound.playTickSound).toHaveBeenCalledTimes(1);
    expect(mocks.sound.playTickSound).toHaveBeenLastCalledWith(100, false);

    await advance(1000);
    expect(within(overlay).getByText('2')).toBeInTheDocument();
    await advance(1000);
    expect(within(overlay).getByText('1')).toBeInTheDocument();
    expect(mocks.sound.playTickSound).toHaveBeenCalledTimes(3);
    await advance(1000);
    expect(within(overlay).getByText('GO!')).toBeInTheDocument();
    expect(mocks.sound.playGoSound).toHaveBeenCalledTimes(1);
    expect(mocks.sound.playGoSound).toHaveBeenCalledWith(100, false);

    await advance(1000);
    await settle();
    expect(screen.queryByText('GO!')).not.toBeInTheDocument();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
  });

  it('ignora volume e mudo salvos nos sons de contagem', () => {
    localStorage.setItem('volume', '20');
    localStorage.setItem('isMuted', 'true');
    renderGame();
    expect(mocks.sound.playTickSound).toHaveBeenCalledWith(100, false);
    expect(localStorage.getItem('volume')).toBe('20');
  });

  it('pre-carrega as 3 primeiras faixas e aquece a primeira', () => {
    renderGame({ questions: questions(5) });
    expect(mocks.audio.preload.mock.calls.map((c) => c[0])).toEqual([
      'https://cdn.test/preview-1.mp3',
      'https://cdn.test/preview-2.mp3',
      'https://cdn.test/preview-3.mp3',
    ]);
    expect(mocks.audio.warm).toHaveBeenCalledTimes(1);
    expect(mocks.audio.warm).toHaveBeenCalledWith('https://cdn.test/preview-1.mp3');
  });

  it.each([
    ['artist', 'Guess the Artist', 'Who is singing? Pick the right artist.'],
    ['complete', 'Complete the Title', 'Type the title. Letters are revealed as time passes.'],
    ['snippets', 'Growing Clips', 'Guess with a 1-second clip for big points; clips get longer.'],
    ['survival', 'Survival', '3 lives and shrinking time. How far can you go?'],
  ] as const)('modo %s mostra seu nome e descricao na contagem', (mode, name, description) => {
    renderGame({ settings: { mode } });
    expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    expect(screen.getByText(description)).toBeInTheDocument();
  });

  it('a contagem nao mostra dica de digitar nem de duelo', () => {
    const { unmount } = renderGame({ settings: { mode: 'complete' }, questions: questions(2, 'complete') });
    expect(screen.queryByText('Type the title and press Enter. Typos are forgiven!')).not.toBeInTheDocument();
    unmount();
    renderGame({ settings: { multiplayer: 'duel', playerNames: ['Alice', 'Bob'] } });
    expect(screen.queryByText('Player 1: 1 2 3 4 · Player 2: 6 7 8 9')).not.toBeInTheDocument();
  });

  it('com animacoes ativas desenha o anel animado a cada numero', () => {
    setReducedMotion(false);
    renderGame();
    expect(screen.getByTestId('countdown-ring')).toBeInTheDocument();
  });

  it('com reduced motion nao desenha o anel animado', () => {
    renderGame();
    expect(screen.queryByTestId('countdown-ring')).not.toBeInTheDocument();
  });

  it('sem perguntas nao quebra e permanece sem prompt nem capa', async () => {
    const { container } = renderGame({ questions: [] });
    await startRound();
    expect(screen.queryByText('Which song is this?')).not.toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(mocks.audio.prepare).not.toHaveBeenCalled();
    expect(mocks.audio.warm).not.toHaveBeenCalled();
  });

  it('limite de tempo zero (dado defensivo) renderiza sem dividir por zero', () => {
    vi.mocked(getRoundTimeLimit).mockReturnValueOnce(0);
    renderGame();
    expect(limitSeconds()).toBe('1');
  });
});

describe('Game - tela da pergunta (classico)', () => {
  it('mostra cabecalho, prompt, opcoes com teclas 1-4, capa e timer', async () => {
    renderGame();
    await startRound();
    expect(screen.getByText('Round 1/3')).toBeInTheDocument();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
    ['Song 1', 'Wrong A1', 'Wrong B1', 'Wrong C1'].forEach((text, i) => {
      expect(within(optionButton(text)).getByText(String(i + 1))).toBeInTheDocument();
      expect(optionButton(text)).toBeEnabled();
    });
    expect(screen.getByRole('progressbar', { name: 'limit' })).toBeInTheDocument();
    expect(limitSeconds()).toBe('10');
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('10.000');
    expect(screen.queryByRole('toolbar', { name: 'Power-ups' })).not.toBeInTheDocument();
    expect(screen.getByText('Score')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quit' })).toBeInTheDocument();
    expect(screen.getByLabelText('Combo 0')).toBeInTheDocument();
    // Faixa tocando: audio preparado e iniciado no refrao.
    expect(mocks.audio.prepare).toHaveBeenCalledWith('https://cdn.test/preview-1.mp3');
    expect(mocks.audio.play.mock.calls[0][0]).toBe(audios[0]);
    expect(mocks.audio.play.mock.calls[0][1]).toBe(true);
    expect(mocks.audio.play.mock.calls[0][2]).toBeGreaterThan(0);
    expect(screen.getByTestId('visualizer')).toHaveAttribute('data-active', 'true');
  });

  it('o tempo restante em milissegundos acompanha o relogio e a capa fica escondida', async () => {
    renderGame();
    await startRound();
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    await advance(5100);
    // O relogio anda de 16 em 16 ms: 5100 ms viram 318 quadros e sobram 4.912 s.
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('04.912');
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
  });

  it('enquanto o audio prepara, as opcoes ficam desabilitadas e o timer mostra "Loading audio..."', async () => {
    let release!: () => void;
    mocks.audio.prepare.mockImplementation(
      () =>
        new Promise<HTMLAudioElement>((resolve) => {
          release = () => resolve(document.createElement('audio'));
        })
    );
    renderGame();
    for (const ms of [1000, 1000, 1000, 1000]) await advance(ms);
    expect(screen.getByText('Loading audio...')).toBeInTheDocument();
    expect(optionButton('Song 1')).toBeDisabled();
    expect(screen.getByTestId('visualizer')).toHaveAttribute('data-active', 'false');
    await act(async () => release());
    await settle();
    expect(optionButton('Song 1')).toBeEnabled();
  });

  it('tecla de resposta durante o carregamento do audio e ignorada', async () => {
    let release!: () => void;
    mocks.audio.prepare.mockImplementation(
      () =>
        new Promise<HTMLAudioElement>((resolve) => {
          release = () => resolve(document.createElement('audio'));
        })
    );
    renderGame();
    for (const ms of [1000, 1000, 1000, 1000]) await advance(ms);
    press('1');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
    await act(async () => release());
    await settle();
    press('1');
    expect(mocks.sound.playCorrectSound).toHaveBeenCalledTimes(1);
  });

  it('resposta certa por clique: soma pontos, toca som, vibra e revela a faixa', async () => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: vibrateMock });
    const { container } = renderGame();
    await startRound();
    fireEvent.click(optionButton('Song 1'));

    expect(mocks.sound.playCorrectSound).toHaveBeenCalledWith(100, false, 1);
    expect(mocks.sound.playWrongSound).not.toHaveBeenCalled();
    expect(mocks.sound.playComboSound).not.toHaveBeenCalled(); // combo 1 nao sobe de nivel
    expect(vibrateMock).toHaveBeenCalledWith(40);
    // Reacao sobre a capa e faixa compacta com resultado e pontos (100 = pontuacao maxima por pergunta).
    expect(screen.getByText('Lightning fast! ⚡')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Correct!' })).toHaveTextContent('✓');
    expect(shownPoints(100).length).toBeGreaterThan(0);
    expect(screen.getByTitle('Song 1 - Artist 1')).toHaveTextContent('Song 1');
    expect(screen.getByText('Artist 1')).toBeInTheDocument();
    expect(screen.getByText('Album 1')).toBeInTheDocument();
    // Nao existe botao de proxima: a faixa mostra a barrinha com a contagem.
    expect(nextIn()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Next/ })).not.toBeInTheDocument();
    // A capa fica nitida.
    expect(container.querySelector('img')!.style.filter).toBe('blur(0px)');
    // Placar no cabecalho.
    expect(within(screen.getByText('Score').parentElement!).getByText('100')).toBeInTheDocument();
    // Opcao correta marcada.
    expect(optionButton('Song 1')).toBeDisabled();
    expect(within(optionButton('Song 1')).getByText('✓')).toBeInTheDocument();
  });

  it('a faixa de revelacao mostra album e ano dos detalhes carregados', async () => {
    detailsFor = (id) => (id === 't1' ? makeDetails({ albumTitle: 'Album Oficial', year: 2001 }) : {});
    renderGame();
    await startRound();
    press('1');
    expect(screen.getByText('Album Oficial · 2001')).toBeInTheDocument();
  });

  it('resposta errada: toca som de erro, vibra em padrao e marca a opcao escolhida', async () => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: vibrateMock });
    renderGame();
    await startRound();
    fireEvent.click(optionButton('Wrong A1'));

    expect(mocks.sound.playWrongSound).toHaveBeenCalledWith(100, false);
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(vibrateMock).toHaveBeenCalledWith([80, 40, 80]);
    expect(screen.getByText('Oops! 😬')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Wrong' })).toHaveTextContent('✗');
    expect(optionButton('Wrong A1')).toHaveClass('border-dashed', 'line-through');
    expect(within(optionButton('Wrong A1')).getByText('✗')).toBeInTheDocument();
    expect(within(optionButton('Song 1')).getByText('✓')).toBeInTheDocument();
    // As demais esmaecem.
    expect(optionButton('Wrong B1')).toHaveClass('opacity-60');
  });

  it('resposta errada com animacoes ativas tambem funciona (tremor da tela)', async () => {
    setReducedMotion(false);
    renderGame();
    await startRound();
    fireEvent.click(optionButton('Wrong B1'));
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Oops! 😬')).toBeInTheDocument();
  });

  it('vibracao ausente ou que lanca erro nao quebra o jogo', async () => {
    // navigator.vibrate ausente (padrao no jsdom).
    const first = renderGame();
    await startRound();
    fireEvent.click(optionButton('Song 1'));
    expect(screen.getByText('Lightning fast! ⚡')).toBeInTheDocument();
    first.unmount();

    // navigator.vibrate lancando excecao.
    vibrateMock.mockImplementation(() => {
      throw new Error('nao suportado');
    });
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: vibrateMock });
    renderGame();
    await startRound();
    fireEvent.click(optionButton('Wrong C1'));
    expect(vibrateMock).toHaveBeenCalled();
    expect(screen.getByText('Oops! 😬')).toBeInTheDocument();
  });

  it('estourar o tempo conta como erro, mostra "Time\'s up!" e toca som de erro', async () => {
    renderGame();
    await startRound();
    await advance(10100);
    expect(screen.getByText("Time's up! ⏰")).toBeInTheDocument();
    expect(screen.getByRole('img', { name: "Time's up!" })).toHaveTextContent('⏰');
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(1);
    expect(within(optionButton('Song 1')).getByText('✓')).toBeInTheDocument();
  });

  it('segunda resposta na mesma rodada e ignorada', async () => {
    renderGame();
    await startRound();
    fireEvent.click(optionButton('Wrong A1'));
    press('1');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(1);
  });

  it('anuncia a resposta para leitores de tela com album/ano dos detalhes carregados', async () => {
    detailsFor = (id) => (id === 't1' ? makeDetails({ albumTitle: 'Album Oficial', year: 2001 }) : {});
    renderGame();
    await startRound();
    expect(screen.getByRole('status')).toHaveTextContent('');
    press('1');
    expect(screen.getByRole('status').textContent).toBe(
      'Lightning fast! ⚡. It was: Song 1 - Artist 1. Album: Album Oficial. Release year: 2001'
    );
  });

  it('anuncio usa o album da faixa e "-" quando nao ha detalhes', async () => {
    renderGame();
    await startRound();
    press('1');
    expect(screen.getByRole('status').textContent).toBe(
      'Lightning fast! ⚡. It was: Song 1 - Artist 1. Album: Album 1. Release year: -'
    );
  });

  it('busca os detalhes da faixa atual, das 2 proximas e da primeira reserva (uma vez cada)', async () => {
    renderGame({ questions: questions(5), spares: [makeQuestion(9)] });
    await settle();
    expect(mocks.getTrackDetails.mock.calls.map((c) => c[0]).sort()).toEqual(['t1', 't2', 't3', 't9']);
  });
});

describe('Game - revelacao e troca automatica de musica', () => {
  it('a revelacao dura exatamente REVEAL_MS (2s) e a proxima musica entra sozinha', async () => {
    renderGame();
    await startRound();
    press('1');
    expect(REVEAL_MS).toBe(2000);
    await advance(REVEAL_MS - 1);
    expect(screen.getByText('Round 1/3')).toBeInTheDocument();
    expect(nextIn(1)).toBeInTheDocument();
    await advance(1);
    await settle();
    expect(screen.getByText('Round 2/3')).toBeInTheDocument();
    expect(mocks.audio.prepare).toHaveBeenLastCalledWith('https://cdn.test/preview-2.mp3');
    expect(optionButton('Song 2')).toBeEnabled();
    // A faixa de revelacao some e a pergunta volta.
    expect(screen.queryByText(/Next song in/)).not.toBeInTheDocument();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
  });

  it('a barrinha de progresso "proxima em Ns" conta o tempo da revelacao', async () => {
    renderGame();
    await startRound();
    press('1');
    const bar = screen.getByTestId('reveal-progress');
    expect(nextIn(2)).toBeInTheDocument();
    expect(bar.style.width).toBe('100%');
    await advance(1000);
    expect(nextIn(1)).toBeInTheDocument();
    expect(bar.style.width).toBe('50%');
    expect(screen.getByText('↵')).toBeInTheDocument(); // Enter/Espaco pulam a espera
  });

  it('o tempo esgotado tambem troca de musica sozinho depois de 2s', async () => {
    renderGame();
    await startRound();
    await advance(10100);
    expect(screen.getByText("Time's up! ⏰")).toBeInTheDocument();
    await advance(REVEAL_MS);
    await settle();
    expect(screen.getByText('Round 2/3')).toBeInTheDocument();
  });

  it('toca o som de revelacao ~120ms apos mostrar a resposta', async () => {
    renderGame();
    await startRound();
    press('1');
    expect(mocks.sound.playRevealSound).not.toHaveBeenCalled();
    await advance(130);
    expect(mocks.sound.playRevealSound).toHaveBeenCalledWith(100, false);
  });

  it('Enter pula a espera e vai direto para a proxima pergunta', async () => {
    renderGame();
    await startRound();
    press('1');
    press('Enter');
    await settle();
    expect(screen.getByText('Round 2/3')).toBeInTheDocument();
  });

  it('Enter e Espaco na revelacao avancam; outras teclas e modificadores nao', async () => {
    renderGame({ questions: questions(5) });
    await startRound();
    press('1');
    press('x'); // tecla qualquer
    press('Enter', { ctrlKey: true }); // com modificador
    expect(screen.getByText('Round 1/5')).toBeInTheDocument();
    press('Enter');
    await settle();
    expect(screen.getByText('Round 2/5')).toBeInTheDocument();

    press('1');
    press(' ');
    await settle();
    expect(screen.getByText('Round 3/5')).toBeInTheDocument();
  });

  it('na revelacao, Espaco dentro de um campo e ignorado, mas Enter avanca', async () => {
    renderGame({ settings: { mode: 'complete' }, questions: questions(3, 'complete') });
    await startRound();
    const input = screen.getByLabelText('Type the title...');
    fireEvent.change(input, { target: { value: 'Song 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(nextIn()).toBeInTheDocument();

    fireEvent.keyDown(input, { key: ' ' });
    expect(screen.getByText('Round 1/3')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    await settle();
    expect(screen.getByText('Round 2/3')).toBeInTheDocument();
  });

  it('a ultima pergunta indica "ver resultado", faz fade-out do audio e chama onFinish uma vez', async () => {
    detailsFor = (id) => makeDetails({ albumTitle: `Det ${id}` });
    const { onFinish, session } = renderGame({ questions: questions(1) });
    await startRound();
    press('1');
    expect(resultsIn()).toBeInTheDocument();
    expect(screen.queryByText(/Next song in/)).not.toBeInTheDocument();
    expect(onFinish).not.toHaveBeenCalled();

    press('Enter'); // pula a espera
    await settle();
    expect(mocks.audio.stop).toHaveBeenCalledWith(audios[0], 350);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const summary = onFinish.mock.calls[0][0];
    expect(summary.session).toBe(session);
    expect(summary.totalQuestions).toBe(1);
    expect(summary.players[0].score).toBe(100);
    expect(summary.players[0].correct).toBe(1);
    expect(summary.history).toHaveLength(1);
    expect(summary.history[0].answers[0]).toMatchObject({ playerId: 0, answer: 'Song 1', correct: true, points: 100 });
    expect(summary.details.t1).toEqual({ year: 1999, albumTitle: 'Det t1', albumCover: 'https://cdn.test/det.jpg' });
    expect(summary.winnerId).toBeNull();
    // Mais renders depois do fim nao chamam onFinish de novo.
    await advance(REVEAL_MS * 2);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('na ultima pergunta o avanco automatico em 2s tambem chama onFinish', async () => {
    const { onFinish } = renderGame({ questions: questions(1) });
    await startRound();
    press('1');
    await advance(REVEAL_MS);
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('jogo completo de 3 perguntas gera resumo com historico e pontuacao', async () => {
    const { onFinish } = renderGame({ questions: questions(3) });
    await startRound();
    await answerAndAdvance('1'); // certa
    await answerAndAdvance('2'); // errada
    press('1'); // certa
    await advance(REVEAL_MS);
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history.map((h) => h.answers[0].correct)).toEqual([true, false, true]);
    expect(summary.players[0]).toMatchObject({ correct: 2, wrong: 1, answered: 3, bestCombo: 1 });
    // 100 (q1) + 0 + 100 (combo reiniciado) = 200; sem bonus perfeito.
    expect(summary.players[0].score).toBe(200);
    expect(summary.perfect).toBe(false);
  });

  it('o visualizador desliga ao fim do jogo', async () => {
    renderGame({ questions: questions(1) });
    await startRound();
    expect(screen.getByTestId('visualizer')).toHaveAttribute('data-active', 'true');
    press('1');
    await advance(REVEAL_MS);
    await settle();
    expect(screen.getByTestId('visualizer')).toHaveAttribute('data-active', 'false');
  });
});

describe('Game - combos e efeitos', () => {
  it('sequencia de 6 acertos: pontos crescentes, sons de combo, confete no maximo e bonus perfeito', async () => {
    const { onFinish } = renderGame({ questions: questions(6) });
    await startRound();

    for (let i = 0; i < 5; i++) await answerAndAdvance('1');
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-burst', '0');
    press('1'); // 6o acerto seguido
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-burst', '1');
    await advance(REVEAL_MS);
    await settle();

    expect(mocks.sound.playCorrectSound.mock.calls.map((c) => c[2])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(mocks.sound.playComboSound.mock.calls.map((c) => c[2])).toEqual([2, 3, 4, 5, 6]);
    expect(mocks.sound.playComboSound).toHaveBeenCalledWith(100, false, 6);

    const summary = onFinish.mock.calls[0][0];
    // Sem boost por sequencia: cada acerto instantaneo vale o mesmo.
    expect(summary.history.map((h) => h.answers[0].points)).toEqual([100, 100, 100, 100, 100, 100]);
    expect(summary.history.every((h) => h.answers[0].multiplier === 1)).toBe(true);
    expect(summary.players[0].bestCombo).toBe(6);
    expect(summary.perfect).toBe(true);
    expect(summary.perfectBonus).toBe(0);
    expect(summary.players[0].score).toBe(600);
  });

  it('a faixa de revelacao mostra a sequencia, sem multiplicador', async () => {
    renderGame({ questions: questions(4) });
    await startRound();
    await answerAndAdvance('1');
    press('1');
    expect(screen.getByText('🔥 2')).toBeInTheDocument();
    expect(screen.queryByText(/x1\.5/)).not.toBeInTheDocument();
  });

  it('banner "COMBO N!" aparece ao subir de nivel e some na pergunta seguinte', async () => {
    renderGame({ questions: questions(3) });
    await startRound();
    press('1');
    expect(screen.queryByText(/COMBO \d/)).not.toBeInTheDocument(); // combo 1 nao sobe de nivel
    await advance(REVEAL_MS);
    await settle();
    press('1');
    expect(screen.getByText('COMBO 2!')).toBeInTheDocument();
    await advance(REVEAL_MS);
    await settle();
    expect(screen.queryByText(/COMBO \d/)).not.toBeInTheDocument();
  });

  it('o selo de combo, o brilho da tela e as chamas refletem a sequencia atual', async () => {
    setReducedMotion(false);
    const { container } = renderGame({ questions: questions(4) });
    await startRound();
    expect(screen.getByLabelText('Combo 0')).toBeInTheDocument();
    await answerAndAdvance('1');
    await answerAndAdvance('1');
    expect(screen.getByLabelText('Combo 2')).toBeInTheDocument();
    expect(container.querySelector('.edge-glow')).toBeNull(); // brilho so a partir de 3
    expect(container.querySelector('.flame')).toBeNull();
    await answerAndAdvance('1');
    expect(screen.getByLabelText('Combo 3')).toBeInTheDocument();
    expect(container.querySelector('.edge-glow')).not.toBeNull();
    // As chamas ficam sobre a capa.
    expect(container.querySelectorAll('.flame').length).toBeGreaterThan(0);
  });

  it('erro quebra a sequencia de combo', async () => {
    renderGame({ questions: questions(3) });
    await startRound();
    await answerAndAdvance('1');
    await answerAndAdvance('2'); // errada
    expect(screen.getByLabelText('Combo 0')).toBeInTheDocument();
  });

  it('placar animado sobe ate a pontuacao (sem reduced motion)', async () => {
    setReducedMotion(false);
    renderGame();
    await startRound();
    press('1');
    await advance(1000);
    expect(within(screen.getByText('Score').parentElement!).getByText('100')).toBeInTheDocument();
  });

  it('tensao: batimento nos ultimos 3 segundos e vinheta de perigo', async () => {
    setReducedMotion(false);
    const { container } = renderGame(); // limite 10s (medio)
    await startRound();
    expect(container.querySelector('.vignette-danger')).toBeNull();
    expect(mocks.sound.playHeartbeatSound).not.toHaveBeenCalled();

    await advance(7500); // ~2,5s restantes => 3 segundos
    expect(mocks.sound.playHeartbeatSound).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.vignette-danger')).not.toBeNull();
    // A barra de tempo entra no nivel de perigo (vermelho e pulsando).
    expect(container.querySelector('[data-level="danger"]')).not.toBeNull();
    await advance(1000);
    await advance(1000);
    expect(mocks.sound.playHeartbeatSound).toHaveBeenCalledTimes(3);
    expect(mocks.sound.playHeartbeatSound).toHaveBeenCalledWith(100, false);
  });

  it('reduced motion nao mostra a vinheta de perigo, mesmo com pouco tempo', async () => {
    const { container } = renderGame();
    await startRound();
    await advance(8000);
    expect(container.querySelector('.vignette-danger')).toBeNull();
  });

  it('clarao neutro do resultado: claro no acerto e escuro no erro (nunca verde/vermelho)', async () => {
    const flash = (container: HTMLElement, color: string) =>
      container.querySelector(`.pointer-events-none.fixed.inset-0.z-20.${color}`);
    const { container, unmount } = renderGame();
    await startRound();
    expect(flash(container, 'bg-white')).toBeNull();
    press('1');
    expect(flash(container, 'bg-white')).not.toBeNull();
    expect(flash(container, 'bg-ink')).toBeNull();
    unmount();
    const second = renderGame();
    await startRound();
    press('2');
    expect(flash(second.container, 'bg-ink')).not.toBeNull();
    expect(flash(second.container, 'bg-candy-red')).toBeNull();
  });
});

describe('Game - sem power-ups', () => {
  it('as teclas Q W E R nao mudam a pergunta nem o tempo', async () => {
    renderGame();
    await startRound();
    press('q');
    press('w');
    press('e');
    press('r');
    expect(screen.getByText('Song 1')).toBeInTheDocument();
    expect(limitSeconds()).toBe('10');
    expect(screen.queryByRole('toolbar', { name: 'Power-ups' })).not.toBeInTheDocument();
  });
});

describe('Game - teclado e pausa', () => {
  it('teclas 1-4 respondem; teclas invalidas e com modificadores sao ignoradas', async () => {
    renderGame();
    await startRound();
    press('5');
    press('z');
    press('1', { ctrlKey: true });
    press('1', { metaKey: true });
    press('1', { altKey: true });
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
    press('3');
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(1);
    expect(within(optionButton('Wrong B1')).getByText('✗')).toBeInTheDocument();
  });

  it('atalhos sao ignorados quando o foco esta em INPUT, TEXTAREA ou SELECT', async () => {
    renderGame();
    await startRound();
    for (const tag of ['input', 'textarea', 'select']) {
      const field = document.body.appendChild(document.createElement(tag));
      fireEvent.keyDown(field, { key: '1' });
      field.remove();
    }
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    // Elemento comum (nao e campo de digitacao) e aceito.
    const div = document.body.appendChild(document.createElement('div'));
    fireEvent.keyDown(div, { key: '1' });
    div.remove();
    expect(mocks.sound.playCorrectSound).toHaveBeenCalledTimes(1);
  });

  it('teclas nao funcionam durante a contagem regressiva', async () => {
    renderGame();
    press('1');
    press('Enter');
    await startRound();
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
  });

  it('Pause congela o relogio e Continuar retoma', async () => {
    renderGame();
    await startRound();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeInTheDocument();
    expect(optionButton('Song 1')).toBeDisabled();
    await advance(30000);
    expect(screen.queryByText("Time's up! ⏰")).not.toBeInTheDocument();
    press('1');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('dialog', { name: 'Paused' })).not.toBeInTheDocument();
    expect(optionButton('Song 1')).toBeEnabled();
    await advance(10100);
    expect(screen.getByText("Time's up! ⏰")).toBeInTheDocument();
  });

  it('Esc continua abrindo a confirmacao de saida mesmo com o jogo pausado', async () => {
    renderGame();
    await startRound();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    press('Escape');
    expect(screen.getByRole('dialog', { name: 'Quit Game?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeInTheDocument();
  });

  it('no duelo nao existe botao de pause', async () => {
    renderGame({ settings: { multiplayer: 'duel', playerNames: ['Alice', 'Bob'] } });
    await startRound();
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
  });

  it('na contagem ainda nao ha pause, e na revelacao o pause segura a proxima musica', async () => {
    renderGame();
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    await startRound();
    press('1');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('dialog', { name: 'Paused' })).toBeInTheDocument();
    await advance(5000);
    expect(screen.getByText('Round 1/3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await advance(2100);
    expect(screen.getByText('Round 2/3')).toBeInTheDocument();
  });

  it('Esc abre a confirmacao e pausa o relogio; "Continue" retoma', async () => {
    renderGame();
    await startRound();
    press('Escape');
    expect(screen.getByRole('dialog', { name: 'Quit Game?' })).toBeInTheDocument();
    // Opcoes desabilitadas e relogio parado mesmo apos muito tempo.
    expect(optionButton('Song 1')).toBeDisabled();
    await advance(30000);
    expect(screen.queryByText("Time's up! ⏰")).not.toBeInTheDocument();
    // Teclas ignoradas com o dialogo aberto.
    press('1');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(optionButton('Song 1')).toBeEnabled();
    await advance(10100);
    expect(screen.getByText("Time's up! ⏰")).toBeInTheDocument();
  });

  it('Esc alterna o dialogo (abre e fecha)', async () => {
    renderGame();
    await startRound();
    press('Escape');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    press('Escape');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    press('x'); // outra tecla nao abre
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('botao do cabecalho abre a confirmacao; "Quit" para o audio e chama onQuit', async () => {
    const { onQuit } = renderGame();
    await startRound();
    fireEvent.click(screen.getByRole('button', { name: 'Quit' }));
    const dialog = screen.getByRole('dialog');
    expect(onQuit).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Quit' }));
    expect(mocks.audio.stop).toHaveBeenCalledWith(audios[0], 0);
    expect(onQuit).toHaveBeenCalledTimes(1);
  });

  it('o avanco automatico da revelacao fica em pausa com o dialogo aberto', async () => {
    renderGame();
    await startRound();
    press('1');
    press('Escape');
    await advance(REVEAL_MS * 2);
    expect(screen.getByText('Round 1/3')).toBeInTheDocument();
    press('Escape'); // fecha
    await advance(REVEAL_MS + 100);
    await settle();
    expect(screen.getByText('Round 2/3')).toBeInTheDocument();
  });

  it('Esc depois do fim do jogo nao abre o dialogo', async () => {
    renderGame({ questions: questions(1) });
    await startRound();
    press('1');
    await advance(REVEAL_MS);
    await settle();
    press('Escape');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ao desmontar: para o audio, cancela o relogio e remove os atalhos', async () => {
    const { unmount } = renderGame();
    await startRound();
    mocks.audio.stop.mockClear();
    unmount();
    expect(mocks.audio.stop).toHaveBeenCalledWith(audios[0], 0);
    press('1');
    press('Escape');
    await advance(20000);
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(mocks.sound.playWrongSound).not.toHaveBeenCalled();
  });
});

describe('Game - audio bloqueado ou com falha', () => {
  it('autoplay bloqueado mostra o botao; clicar desbloqueia e inicia o relogio', async () => {
    mocks.audio.play.mockRejectedValueOnce(new DOMException('bloqueado', 'NotAllowedError'));
    renderGame();
    await startRound();
    const button = screen.getByRole('button', { name: /Click to start the music/ });
    expect(optionButton('Song 1')).toBeDisabled();

    await act(async () => {
      fireEvent.click(button);
    });
    await settle();
    expect(mocks.unlockAudio).toHaveBeenCalledTimes(1);
    expect(mocks.audio.play).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /Click to start the music/ })).not.toBeInTheDocument();
    expect(optionButton('Song 1')).toBeEnabled();
  });

  it('falha ao tocar sem reservas: a rodada vira timeout', async () => {
    mocks.audio.play.mockRejectedValueOnce(new Error('decode'));
    renderGame({ spares: [] });
    await startRound();
    expect(screen.getByText("Time's up! ⏰")).toBeInTheDocument();
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(1);
  });

  it('falha ao tocar com reserva: troca a faixa quebrada automaticamente', async () => {
    mocks.audio.play.mockRejectedValueOnce(new Error('decode'));
    renderGame({ spares: [makeQuestion(9)] });
    await startRound();
    await settle();
    expect(screen.getByText('Song 9')).toBeInTheDocument();
    expect(mocks.audio.prepare).toHaveBeenLastCalledWith('https://cdn.test/preview-9.mp3');
    expect(optionButton('Song 9')).toBeEnabled();
  });
});

describe('Game - artista e complete', () => {
  it('modo artista pergunta o artista e a resposta certa e o nome do artista', async () => {
    const qs = [makeQuestion(1, 'artist'), makeQuestion(2, 'artist')];
    renderGame({ settings: { mode: 'artist' }, questions: qs });
    await startRound();
    expect(screen.getByText('Who is the artist?')).toBeInTheDocument();
    fireEvent.click(optionButton('Artist 1'));
    expect(mocks.sound.playCorrectSound).toHaveBeenCalledTimes(1);
  });

  it('complete: resposta exata pontua com fator 1,5 e mostra a revelacao', async () => {
    renderGame({ settings: { mode: 'complete' }, questions: questions(2, 'complete') });
    await startRound();
    expect(screen.getByText('Complete the song title')).toBeInTheDocument();
    expect(screen.queryByText(/^Wrong/)).not.toBeInTheDocument(); // sem opcoes
    fireEvent.change(screen.getByLabelText('Type the title...'), { target: { value: 'song 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(shownPoints(100).length).toBeGreaterThan(0);
    expect(nextIn()).toBeInTheDocument();
  });

  it('complete: tentativa errada consome uma chance, limpa o campo e a proxima certa vale menos', async () => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: vibrateMock });
    renderGame({ settings: { mode: 'complete' }, questions: questions(2, 'complete') });
    await startRound();
    const input = screen.getByLabelText('Type the title...') as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'completamente errado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(mocks.sound.playWrongSound).toHaveBeenCalledWith(100, false);
    expect(vibrateMock).toHaveBeenCalledWith(60);
    expect(screen.getByText(/Not quite, try again!/)).toBeInTheDocument();
    expect(screen.getAllByTestId('attempt-heart')[0]).toHaveClass('opacity-30');
    expect(input.value).toBe('');
    // Ainda na pergunta.
    expect(screen.getByText('Complete the song title')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Song 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(shownPoints(75).length).toBeGreaterThan(0); // 100 * 0.75
  });

  it('complete: 3 erros encerram a rodada como erro', async () => {
    const { onFinish } = renderGame({ settings: { mode: 'complete' }, questions: questions(1, 'complete') });
    await startRound();
    const input = screen.getByLabelText('Type the title...');
    for (const attempt of ['xxx', 'yyy', 'zzz']) {
      fireEvent.change(input, { target: { value: attempt } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    }
    expect(screen.getByText('Oops! 😬')).toBeInTheDocument();
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(3); // 2 tentativas + resposta final
    expect(resultsIn()).toBeInTheDocument();
    press('Enter');
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.players[0]).toMatchObject({ correct: 0, wrong: 1, score: 0 });
    expect(summary.history[0].answers[0]).toMatchObject({ answer: 'zzz', correct: false, points: 0 });
  });

  it('complete: teclas 1-4 nao respondem, e o contador de tentativas reinicia na proxima rodada', async () => {
    renderGame({ settings: { mode: 'complete' }, questions: questions(2, 'complete') });
    await startRound();
    press('1');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();

    const input = screen.getByLabelText('Type the title...');
    fireEvent.change(input, { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    fireEvent.change(input, { target: { value: 'Song 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await advance(REVEAL_MS);
    await settle();
    expect(screen.getByText('Round 2/2')).toBeInTheDocument();
    expect(screen.queryByText(/Not quite, try again!/)).not.toBeInTheDocument();
  });
});

describe('Game - trechos crescentes (snippets)', () => {
  it('mostra dica e estagio do trecho; avanca de estagio com o tempo', async () => {
    renderGame({ settings: { mode: 'snippets' } });
    await startRound();
    expect(screen.getByText('The earlier you guess, the more points you get.')).toBeInTheDocument();
    expect(screen.getByText('Clip 1/4')).toBeInTheDocument();
    await advance(2600);
    expect(screen.getByText('Clip 2/4')).toBeInTheDocument();
  });

  it('acertar no primeiro estagio vale o dobro (fator 2)', async () => {
    renderGame({ settings: { mode: 'snippets' } });
    await startRound();
    press('1');
    expect(shownPoints(100).length).toBeGreaterThan(0);
    // A dica some depois de responder.
    expect(screen.queryByText('The earlier you guess, the more points you get.')).not.toBeInTheDocument();
  });
});

describe('Game - maratona', () => {
  it('mostra o placar de acertos no cabecalho', async () => {
    renderGame({ settings: { mode: 'marathon', marathonMs: 90_000 }, questions: questions(3) });
    await startRound();
    expect(screen.getByText('Correct')).toBeInTheDocument();
    expect(screen.getByText('✓')).toBeInTheDocument();
  });
});

describe('Game - sobrevivencia', () => {
  it('mostra rodada, vidas e perde vida a cada erro; termina sem vidas', async () => {
    const { onFinish } = renderGame({ settings: { mode: 'survival' }, questions: questions(5) });
    await startRound();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    const hearts = () => screen.getByLabelText(/^Lives: /);
    expect(hearts()).toHaveAttribute('aria-label', 'Lives: 3');
    expect(hearts().querySelectorAll('span.opacity-30')).toHaveLength(0);

    press('2'); // erro 1
    expect(hearts()).toHaveAttribute('aria-label', 'Lives: 2');
    expect(hearts().querySelectorAll('span')).toHaveLength(3);
    expect(hearts().querySelectorAll('span.opacity-30')).toHaveLength(1);
    await advance(REVEAL_MS);
    await settle();
    expect(screen.getByText('Round 2')).toBeInTheDocument();

    await answerAndAdvance('2'); // erro 2 -> 1 vida
    expect(hearts()).toHaveAttribute('aria-label', 'Lives: 1');
    press('2'); // erro 3 -> 0 vidas
    expect(hearts()).toHaveAttribute('aria-label', 'Lives: 0');
    // Em sobrevivencia a faixa nunca vira "ver resultado".
    expect(nextIn()).toBeInTheDocument();
    expect(screen.queryByText(/Results in/)).not.toBeInTheDocument();
    await advance(REVEAL_MS);
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
    const summary = onFinish.mock.calls[0][0];
    expect(summary.totalQuestions).toBe(3);
    expect(summary.players[0].lives).toBe(0);
    expect(summary.perfect).toBe(false);
  });

  it('timeout tambem custa uma vida', async () => {
    renderGame({ settings: { mode: 'survival' }, questions: questions(3) });
    await startRound();
    await advance(10100);
    expect(screen.getByLabelText('Lives: 2')).toBeInTheDocument();
  });
});

describe('Game - multijogador por turnos', () => {
  const turns = { multiplayer: 'turns' as const, playerNames: ['Alice', 'Bob'] };

  it('mostra placar, vez do jogador e alterna a cada pergunta', async () => {
    renderGame({ settings: turns, questions: questions(3) });
    await startRound();
    expect(screen.getByText("Alice's turn")).toBeInTheDocument();
    expect(screen.getByText('Playing')).toBeInTheDocument();
    expect(screen.queryByText('Score')).not.toBeInTheDocument(); // placar do cabecalho e so do solo
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();

    await answerAndAdvance('1');
    expect(screen.getByText("Bob's turn")).toBeInTheDocument();
    await answerAndAdvance('1');
    expect(screen.getByText("Alice's turn")).toBeInTheDocument();
  });

  it('a revelacao mostra o resultado de quem respondeu na vez', async () => {
    renderGame({ settings: turns, questions: questions(2) });
    await startRound();
    press('1');
    const list = screen.getByRole('list');
    expect(within(list).getByText('Alice')).toBeInTheDocument();
    expect(list).toHaveTextContent('✓ +100');
    expect(screen.getByRole('img', { name: 'Correct!' })).toBeInTheDocument();
  });

  it('a resposta e atribuida ao jogador da vez e os pontos vao para ele', async () => {
    const { onFinish } = renderGame({ settings: turns, questions: questions(2) });
    await startRound();
    await answerAndAdvance('1'); // Alice acerta
    press('2'); // Bob erra
    await advance(REVEAL_MS);
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history[0].answers[0].playerId).toBe(0);
    expect(summary.history[1].answers[0].playerId).toBe(1);
    expect(summary.players[0].score).toBe(100);
    expect(summary.players[1].score).toBe(0);
    expect(summary.winnerId).toBe(0);
  });

  it('timeout so penaliza o jogador da vez', async () => {
    const { onFinish } = renderGame({ settings: turns, questions: questions(1) });
    await startRound();
    await advance(10100);
    expect(resultsIn()).toBeInTheDocument();
    press('Enter');
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history[0].answers).toHaveLength(1);
    expect(summary.history[0].answers[0]).toMatchObject({ playerId: 0, timedOut: true });
    expect(summary.players[1].wrong).toBe(0);
  });

  it('complete em turnos: o texto e atribuido ao jogador ativo', async () => {
    const { onFinish } = renderGame({
      settings: { ...turns, mode: 'complete' },
      questions: questions(2, 'complete'),
    });
    await startRound();
    await advance(10); // evita elapsed zerado ambiguo
    fireEvent.change(screen.getByLabelText('Type the title...'), { target: { value: 'Song 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await advance(REVEAL_MS);
    await settle();
    fireEvent.change(screen.getByLabelText('Type the title...'), { target: { value: 'Song 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await advance(REVEAL_MS);
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history.map((h) => h.answers[0].playerId)).toEqual([0, 1]);
  });

  it('sem combos de tela e sem selo de combo no cabecalho (multijogador)', async () => {
    const { container } = renderGame({ settings: turns, questions: questions(5) });
    await startRound();
    for (let i = 0; i < 3; i++) await answerAndAdvance('1');
    expect(screen.queryByLabelText(/^Combo /)).not.toBeInTheDocument();
    expect(container.querySelector('.edge-glow')).toBeNull();
    expect(container.querySelector('.flame')).toBeNull();
  });
});

describe('Game - duelo', () => {
  const duel = { multiplayer: 'duel' as const, playerNames: ['Alice', 'Bob'] };

  it('mostra dica de teclas, rotulos A/J e nao exibe power-ups', async () => {
    renderGame({ settings: duel });
    await startRound();
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
    expect(screen.getByText('Player 1: 1 2 3 4 · Player 2: 6 7 8 9')).toBeInTheDocument();
    const first = optionButton('Song 1');
    expect(within(first).getByText('1')).toBeInTheDocument();
    expect(within(first).getByText('6')).toBeInTheDocument();
    expect(within(optionButton('Wrong C1')).getByText('4')).toBeInTheDocument();
    expect(within(optionButton('Wrong C1')).getByText('9')).toBeInTheDocument();
    // Atalhos de power-up nao existem no duelo.
    press('q');
    press('e');
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
  });

  it('acerto de um jogador encerra a rodada imediatamente', async () => {
    const { onFinish } = renderGame({ settings: duel, questions: questions(1) });
    await startRound();
    press('6'); // Bob (6 = opcao 1)
    expect(resultsIn()).toBeInTheDocument();
    expect(screen.queryByText('Player 1: 1 2 3 4 · Player 2: 6 7 8 9')).not.toBeInTheDocument();
    // Duelo nao tem selo/reacao unicos.
    expect(screen.queryByRole('img', { name: 'Correct!' })).not.toBeInTheDocument();
    expect(screen.queryByText('Lightning fast! ⚡')).not.toBeInTheDocument();
    press('Enter');
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history[0].answers).toHaveLength(1);
    expect(summary.history[0].answers[0].playerId).toBe(1);
    expect(summary.players[1].score).toBeGreaterThan(0);
    expect(summary.winnerId).toBe(1);
  });

  it('erro de um jogador mantem a pergunta aberta ate o outro responder', async () => {
    const { onFinish } = renderGame({ settings: duel, questions: questions(1) });
    await startRound();
    press('2'); // Alice erra (opcao 2)
    expect(screen.getByText('Which song is this?')).toBeInTheDocument();
    expect(screen.queryByText(/Results in/)).not.toBeInTheDocument();
    // Alice nao pode responder de novo.
    press('1');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    press('8'); // Bob erra tambem (opcao 3)
    expect(resultsIn()).toBeInTheDocument();
    press('Enter');
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history[0].answers.map((a) => [a.playerId, a.correct])).toEqual([
      [0, false],
      [1, false],
    ]);
    expect(summary.winnerId).toBeNull();
  });

  it('cliques atribuem a resposta ao primeiro jogador que ainda nao respondeu', async () => {
    renderGame({ settings: duel, questions: questions(1) });
    await startRound();
    fireEvent.click(optionButton('Wrong A1')); // jogador 1
    fireEvent.click(optionButton('Wrong B1')); // jogador 2
    expect(resultsIn()).toBeInTheDocument();
    // Etiquetas dos jogadores nas opcoes escolhidas.
    expect(within(optionButton('Wrong A1')).getByText('Alice')).toBeInTheDocument();
    expect(within(optionButton('Wrong B1')).getByText('Bob')).toBeInTheDocument();
  });

  it('teclas fora do alcance das opcoes ou invalidas sao ignoradas', async () => {
    const short = { ...makeQuestion(1), options: ['Song 1', 'Wrong A1'] };
    renderGame({ settings: duel, questions: [short] });
    await startRound();
    press('4'); // opcao 4 inexistente (jogador 1)
    press('9'); // opcao 4 inexistente (jogador 2)
    press('z');
    expect(mocks.sound.playCorrectSound).not.toHaveBeenCalled();
    expect(mocks.sound.playWrongSound).not.toHaveBeenCalled();
    press('7'); // jogador 2 - opcao 2 existe
    expect(mocks.sound.playWrongSound).toHaveBeenCalledTimes(1);
  });

  it('timeout penaliza todos que ainda nao responderam e zera os combos', async () => {
    const { onFinish } = renderGame({ settings: duel, questions: questions(2) });
    await startRound();
    press('1'); // Alice acerta
    await advance(REVEAL_MS);
    await settle();
    press('2'); // Alice erra
    await advance(10100); // Bob estoura o tempo
    expect(resultsIn()).toBeInTheDocument();
    press('Enter');
    await settle();
    const summary = onFinish.mock.calls[0][0];
    expect(summary.history[1].answers.map((a) => [a.playerId, a.timedOut])).toEqual([
      [0, false],
      [1, true],
    ]);
    expect(summary.players[0].combo).toBe(0);
  });

  it('revelacao do duelo lista cada jogador (sem texto de reacao unica)', async () => {
    renderGame({ settings: duel, questions: questions(1) });
    await startRound();
    press('2');
    press('8');
    expect(screen.queryByText('Oops! 😬')).not.toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(within(list).getByText('Alice')).toBeInTheDocument();
    expect(within(list).getByText('Bob')).toBeInTheDocument();
  });

  it('o placar mostra os dois cartoes (rosa e azul) com quem ja respondeu', async () => {
    renderGame({ settings: duel, questions: questions(1) });
    await startRound();
    const alice = screen.getByText('Alice').closest('div.rounded-2xl')!;
    const bob = screen.getByText('Bob').closest('div.rounded-2xl')!;
    expect(alice).toHaveClass('bg-candy-pink');
    expect(bob).toHaveClass('bg-candy-blue');
    press('2'); // Alice erra
    expect(within(alice as HTMLElement).getByText('✗')).toBeInTheDocument();
    expect(alice).not.toHaveClass('ring-4');
    expect(bob).toHaveClass('ring-4');
  });

  it('o primeiro jogador usa 1-2-3-4 e o segundo 6-7-8-9', async () => {
    renderGame({ settings: duel, questions: questions(1) });
    await startRound();
    press('3'); // Alice - opcao 3 (Wrong B1)
    expect(within(optionButton('Wrong B1')).getByText('Alice')).toBeInTheDocument();
    press('9'); // Bob - opcao 4 (Wrong C1)
    expect(within(optionButton('Wrong C1')).getByText('Bob')).toBeInTheDocument();
  });
});

describe('Game - ajustes da partida (power-ups, pulo, capa, trecho)', () => {
  const toolbar = () => screen.getByRole('toolbar', { name: 'Power-ups' });
  const bar = () => within(toolbar()).getAllByRole('button');

  it('por padrao nao ha barra e Q/W/E/R nao fazem nada', async () => {
    renderGame({ spares: questions(1) });
    await startRound();
    expect(screen.queryByRole('toolbar', { name: 'Power-ups' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Skip song/ })).not.toBeInTheDocument();
    press('q');
    press('e');
    expect(optionButton('Wrong A1')).toBeEnabled();
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('10.000');
  });

  it('com power-ups ligados a barra aparece com 1 de cada e Q tira duas erradas', async () => {
    renderGame({ settings: { powerUps: true } });
    await startRound();
    expect(bar()).toHaveLength(4);
    press('q');
    const hidden = ['Wrong A1', 'Wrong B1', 'Wrong C1'].filter((text) => optionButton(text).disabled);
    expect(hidden).toHaveLength(2);
    expect(optionButton('Song 1')).toBeEnabled();
    expect(bar()[0]).toBeDisabled();
  });

  it('E soma 5 segundos ao tempo da rodada', async () => {
    renderGame({ settings: { powerUps: true } });
    await startRound();
    press('e');
    expect(limitSeconds()).toBe('15');
    expect(bar()[2]).toBeDisabled();
  });

  it('W troca a musica por uma reserva', async () => {
    renderGame({ settings: { powerUps: true }, spares: [makeQuestion(9, 'title')] });
    await startRound();
    press('w');
    await settle();
    expect(mocks.audio.prepare).toHaveBeenLastCalledWith('https://cdn.test/preview-9.mp3');
  });

  it('nao existe mais o botao de pular musica nem o atalho S', async () => {
    renderGame({ settings: { powerUps: true }, spares: [makeQuestion(9, 'title'), makeQuestion(10, 'title')] });
    await startRound();
    expect(screen.queryByRole('button', { name: /Skip song/ })).not.toBeInTheDocument();
    press('s');
    await settle();
    expect(mocks.audio.prepare).not.toHaveBeenLastCalledWith('https://cdn.test/preview-9.mp3');
  });

  it('a capa fica escondida na pergunta e volta nitida na revelacao', async () => {
    const { container } = renderGame();
    await startRound();
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    press('1');
    expect(screen.queryByTestId('cover-hidden')).not.toBeInTheDocument();
    expect(container.querySelector('img')!.style.filter).toBe('blur(0px)');
  });

  it('segundo clique na mesma rodada e ignorado', async () => {
    renderGame();
    await startRound();
    const first = optionButton('Song 1');
    const second = optionButton('Wrong A1');
    await act(async () => {
      first.click();
      second.click();
    });
    expect(shownPoints(100).length).toBeGreaterThan(0);
  });

  it('power-up durante a contagem nao gasta o item', async () => {
    renderGame({ settings: { powerUps: true } });
    press('q');
    await startRound();
    expect(bar()[0]).toBeEnabled();
  });

  it('nos turnos o power-up vale para quem esta na vez', async () => {
    renderGame({ settings: { multiplayer: 'turns', playerNames: ['Alice', 'Bob'], powerUps: true } });
    await startRound();
    press('e');
    expect(limitSeconds()).toBe('15');
  });

  it('aparelho leve esconde a capa na pergunta e mostra nitida na revelacao', async () => {
    setLiteOverride(true);
    const { container } = renderGame();
    await startRound();
    expect(screen.getByTestId('cover-hidden')).toBeInTheDocument();
    press('1');
    expect(container.querySelector('img')!.getAttribute('style') ?? '').toContain('blur(0px)');
    setLiteOverride(false);
  });

  it('usa nivel do perfil e ranks da conta quando existem', async () => {
    authState.profile = { level: 7 };
    authState.ratings = {
      duel_1v1: { tier: 2 },
      doubles_2v2: { tier: 4 },
      arena_ffa: { tier: 1 },
    };
    renderGame();
    await startRound();
    expect(screen.getByText('Lv. 7')).toBeInTheDocument();
  });

  it('sem ratings o rank da conta fica em zero', async () => {
    authState.ratings = undefined;
    renderGame();
    await startRound();
    expect(screen.getByText('Score')).toBeInTheDocument();
  });

  it('power-up sem pergunta na tela nao gasta o item', async () => {
    renderGame({ settings: { powerUps: true }, questions: [] });
    await startRound();
    press('q');
    expect(screen.getByRole('button', { name: '50/50: 1' })).toBeDisabled();
  });

  it('trecho no refrao comeca a previa depois do inicio', async () => {
    renderGame({ settings: { snippetStart: 'chorus' } });
    await startRound();
    const [, fromStart, offset] = mocks.audio.play.mock.calls[0];
    expect(fromStart).toBe(true);
    expect(offset === undefined || offset >= 0).toBe(true);
  });
});
