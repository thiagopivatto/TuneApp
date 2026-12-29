// Testes da tela de resultado (GameOver) redesenhada.
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GameOver from '../../src/components/GameOver';
import { setReducedMotion } from '../mocks/motionState';
import {
  makeDetails,
  makeGameState,
  makeOnlineMeta,
  makeOnlinePlayer,
  makePlayerState,
  makeRecord,
  makeRound,
  makeRoundAnswer,
  makeSession,
  makeSettings,
  makeSummary,
  renderWithProviders,
} from '../helpers/g7-fixtures';
import { buildSummary } from '../../src/game/summary';
import type { GameSummary } from '../../src/game/summary';
import { recordGame, loadProgress } from '../../src/storage/progress';
import { ACHIEVEMENTS } from '../../src/game/achievements';
import type { AchievementDef } from '../../src/game/achievements';
import { playFinishSound } from '../../src/utils/sound';
import { renderShareImage, shareOrSaveImage } from '../../src/game/shareImage';
import { relatedArtists } from '../../src/services/music';
import type { Source } from '../../src/types/game';

vi.mock('../../src/utils/sound', () => ({ playFinishSound: vi.fn() }));
vi.mock('../../src/services/music', () => ({ relatedArtists: vi.fn(async () => []) }));

// O desenho em canvas e o compartilhar do navegador sao testados em tests/game/shareImage.test.ts.
vi.mock('../../src/game/shareImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/game/shareImage')>();
  return { ...actual, renderShareImage: vi.fn(), shareOrSaveImage: vi.fn() };
});

// Confete falso: expoe a chave/quantidade para validar quando a explosao e disparada.
vi.mock('../../src/components/game/Confetti', () => ({
  default: ({ burstKey, amount }: { burstKey: number; amount?: number }) => (
    <div data-testid="confetti" data-burst={burstKey} data-amount={amount} />
  ),
}));

// Permite adicionar conquistas "sinteticas" (ex.: sem icone) mantendo as reais.
vi.mock('../../src/game/achievements', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/game/achievements')>();
  return { ...actual, ACHIEVEMENTS: [...actual.ACHIEVEMENTS] };
});

beforeEach(() => {
  setReducedMotion(true);
});

interface RenderOptions {
  summary?: GameSummary;
  record?: ReturnType<typeof makeRecord>;
  withInspect?: boolean;
  withDetails?: boolean;
}

function renderGameOver({
  summary = makeSummary(),
  record = makeRecord(),
  withInspect = false,
  withDetails = false,
}: RenderOptions = {}) {
  const onPlayAgain = vi.fn();
  const onBackToHome = vi.fn();
  const onInspectProfile = vi.fn();
  const onViewDetails = vi.fn();
  const utils = renderWithProviders(
    <GameOver
      summary={summary}
      record={record}
      onPlayAgain={onPlayAgain}
      onBackToHome={onBackToHome}
      onInspectProfile={withInspect ? onInspectProfile : undefined}
      onViewDetails={withDetails ? onViewDetails : undefined}
    />
  );
  return { ...utils, onPlayAgain, onBackToHome, onInspectProfile, onViewDetails };
}

function multiSummary(
  multiplayer: 'duel' | 'turns',
  scores: [number, number],
  overrides: Partial<GameSummary> = {}
): GameSummary {
  const settings = makeSettings({ multiplayer, playerNames: ['Alice', 'Bob'] });
  const session = makeSession({ settings });
  const winnerId = scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;
  return makeSummary({
    session,
    players: [
      makePlayerState(0, { score: scores[0], correct: 2, answered: 3, bestCombo: 2 }),
      makePlayerState(1, { score: scores[1], correct: 1, answered: 3, bestCombo: 1 }),
    ],
    history: [
      makeRound(session.questions[0], [
        makeRoundAnswer({ playerId: 0, points: 300 }),
        makeRoundAnswer({ playerId: 1, correct: false, points: 0 }),
      ]),
    ],
    winnerId,
    ...overrides,
  });
}

describe('GameOver - solo', () => {
  it('mostra titulo, rotulo da fonte, modo e dificuldade', () => {
    renderGameOver();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Game Over');
    expect(screen.getByText('Minha Lista · Classic · Medium')).toBeInTheDocument();
  });

  it('usa o visual novo (font-display + text-outline) e nenhum estilo antigo', () => {
    const { container } = renderGameOver();
    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toHaveClass('font-display', 'text-outline', 'text-white');
    expect(container.innerHTML).not.toContain('Outfit');
    expect(container.innerHTML).not.toMatch(/#4ff4f9|#9c6fff|#0f1729|#ffffff08/);
    expect(container.innerHTML).not.toContain('text-[0.6');
  });

  it('mostra pontuacao final, acertos, precisao e tempo medio (sem melhor combo/foguinho)', () => {
    renderGameOver();
    expect(screen.getByText('Final score')).toBeInTheDocument();
    expect(screen.getByText('1234')).toBeInTheDocument();
    expect(screen.getByText('2/3')).toBeInTheDocument(); // acertos/total
    expect(screen.getByText('Correct')).toBeInTheDocument();
    expect(screen.getByText('67%')).toBeInTheDocument(); // round(2/3*100)
    expect(screen.getByText('Accuracy')).toBeInTheDocument();
    expect(screen.queryByText('Best combo')).not.toBeInTheDocument();
    expect(screen.queryByText('🔥')).not.toBeInTheDocument();
    // Media de 3.210s e 4.000s (o tempo esgotado nao entra na media).
    expect(screen.getByText('Avg. time')).toBeInTheDocument();
    expect(screen.getByText('3.6s')).toBeInTheDocument();
  });

  it('sem respostas medidas (tudo tempo esgotado) o tempo medio some', () => {
    const session = makeSession();
    const history = [
      makeRound(session.questions[0], [
        makeRoundAnswer({ correct: false, points: 0, timedOut: true, answer: null, elapsedMs: 10000 }),
      ]),
    ];
    renderGameOver({ summary: makeSummary({ session, history }) });
    expect(screen.queryByText('Avg. time')).not.toBeInTheDocument();
  });

  it('o tempo medio considera apenas as respostas do proprio jogador', () => {
    const session = makeSession();
    const history = [
      makeRound(session.questions[0], [
        makeRoundAnswer({ playerId: 0, elapsedMs: 2000 }),
        makeRoundAnswer({ playerId: 1, elapsedMs: 9000 }),
      ]),
    ];
    renderGameOver({ summary: makeSummary({ session, history }) });
    expect(screen.getAllByText('2.0s').length).toBeGreaterThan(0);
    expect(screen.queryByText('5.5s')).not.toBeInTheDocument();
    expect(screen.queryByText('9.0s')).not.toBeInTheDocument();
  });

  it('precisao e 0% quando nenhuma pergunta foi respondida', () => {
    renderGameOver({
      summary: makeSummary({ players: [makePlayerState(0, { score: 0, correct: 0, answered: 0 })], history: [], totalQuestions: 0 }),
    });
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('0/0')).toBeInTheDocument();
    expect(screen.queryByText('Avg. time')).not.toBeInTheDocument();
  });

  it('modo sobrevivencia troca o rotulo para "Songs survived"', () => {
    const session = makeSession({ settings: makeSettings({ mode: 'survival', difficulty: 'hard' }) });
    renderGameOver({ summary: makeSummary({ session }) });
    expect(screen.getByText('Songs survived')).toBeInTheDocument();
    expect(screen.queryByText('Correct')).not.toBeInTheDocument();
    expect(screen.getByText('Minha Lista · Survival · Hard')).toBeInTheDocument();
  });

  it('exibe selo de novo recorde e nao mostra o melhor pessoal anterior', () => {
    renderGameOver({ record: makeRecord({ newRecord: true, previousBest: 900 }) });
    expect(screen.getByText('🏆 New record!')).toBeInTheDocument();
    expect(screen.queryByText(/Personal best/)).not.toBeInTheDocument();
  });

  it('sem recorde: mostra o melhor pessoal anterior quando maior que 0', () => {
    renderGameOver({ record: makeRecord({ newRecord: false, previousBest: 2500 }) });
    expect(screen.queryByText(/New record!/)).not.toBeInTheDocument();
    expect(screen.getByText('Personal best: 2500')).toBeInTheDocument();
  });

  it('sem recorde e sem melhor anterior: nao mostra a linha de melhor pessoal', () => {
    renderGameOver({ record: makeRecord({ newRecord: false, previousBest: 0 }) });
    expect(screen.queryByText(/Personal best/)).not.toBeInTheDocument();
  });

  it('exibe a posicao no ranking local apenas quando existe', () => {
    const { unmount } = renderGameOver({ record: makeRecord({ rank: 3 }) });
    expect(screen.getByText('Local ranking: #3')).toBeInTheDocument();
    unmount();
    renderGameOver({ record: makeRecord({ rank: null }) });
    expect(screen.queryByText(/Local ranking/)).not.toBeInTheDocument();
  });

  it('exibe o bonus de partida perfeita apenas quando perfect', () => {
    const { unmount } = renderGameOver({ summary: makeSummary({ perfect: true, perfectBonus: 500 }) });
    expect(screen.getByText('💎 Perfect game! +500')).toBeInTheDocument();
    unmount();
    renderGameOver({ summary: makeSummary({ perfect: false }) });
    expect(screen.queryByText(/Perfect game/)).not.toBeInTheDocument();
  });

  it('exibe o selo de nivel apenas quando subiu de nivel', () => {
    const { unmount } = renderGameOver({ record: makeRecord({ levelBefore: 2, levelAfter: 3 }) });
    expect(screen.getByText('⭐ Level 3 reached!')).toBeInTheDocument();
    unmount();
    renderGameOver({ record: makeRecord({ levelBefore: 2, levelAfter: 2 }) });
    expect(screen.queryByText(/reached!/)).not.toBeInTheDocument();
  });

  it('a pontuacao final sobe animada de 0 ate o valor (sem reduced motion)', () => {
    setReducedMotion(false);
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'],
    });
    renderGameOver();
    expect(screen.queryByText('1234')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText('1234')).toBeInTheDocument();
  });
});

describe('GameOver - efeitos de entrada (som e confete)', () => {
  it('solo com novo recorde: toca som de comemoracao e dispara confete (130 pecas)', () => {
    renderGameOver({ record: makeRecord({ newRecord: true }) });
    expect(playFinishSound).toHaveBeenCalledTimes(1);
    expect(playFinishSound).toHaveBeenCalledWith(100, false, true);
    const confetti = screen.getByTestId('confetti');
    expect(confetti).toHaveAttribute('data-burst', '1');
    expect(confetti).toHaveAttribute('data-amount', '130');
  });

  it('solo sem recorde mas com precisao >= 70%: comemora', () => {
    const summary = makeSummary({
      players: [makePlayerState(0, { score: 500, correct: 7, answered: 10 })],
    });
    renderGameOver({ summary, record: makeRecord({ newRecord: false }) });
    expect(playFinishSound).toHaveBeenCalledWith(100, false, true);
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-burst', '1');
  });

  it('solo sem recorde e precisao < 70%: nao comemora e nao ha confete', () => {
    renderGameOver({ record: makeRecord({ newRecord: false }) }); // 2/3 = 67%
    expect(playFinishSound).toHaveBeenCalledWith(100, false, false);
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-burst', '0');
  });

  it('ignora volume e mudo salvos ao tocar o som final', () => {
    localStorage.setItem('volume', '35');
    localStorage.setItem('isMuted', 'true');
    renderGameOver();
    expect(playFinishSound).toHaveBeenCalledWith(100, false, false);
    expect(localStorage.getItem('volume')).toBe('35');
  });

  it('multijogador local com vencedor comemora com 160 pecas de confete', () => {
    renderGameOver({ summary: multiSummary('duel', [500, 200]) });
    expect(playFinishSound).toHaveBeenCalledWith(100, false, true);
    const confetti = screen.getByTestId('confetti');
    expect(confetti).toHaveAttribute('data-burst', '1');
    expect(confetti).toHaveAttribute('data-amount', '160');
  });

  it('multijogador local empatado nao comemora', () => {
    renderGameOver({ summary: multiSummary('turns', [300, 300]) });
    expect(playFinishSound).toHaveBeenCalledWith(100, false, false);
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-burst', '0');
  });

  it('toca o som somente uma vez, mesmo apos re-render', () => {
    const { rerender } = renderGameOver();
    rerender(<div />);
    expect(playFinishSound).toHaveBeenCalledTimes(1);
  });
});

describe('GameOver - multijogador local', () => {
  it('vencedor: titulo "<nome> wins!", coroa e cartoes de cada jogador', () => {
    renderGameOver({ summary: multiSummary('duel', [500, 200]) });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alice wins!');
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
    expect(screen.getAllByText('👑')).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Winner' })).toBeInTheDocument();
    // Avatares locais e o resumo solo nao aparece em multijogador.
    expect(screen.getByText('🦊')).toBeInTheDocument();
    expect(screen.getByText('🐼')).toBeInTheDocument();
    expect(screen.queryByText('Final score')).not.toBeInTheDocument();
  });

  it('o segundo jogador pode vencer', () => {
    renderGameOver({ summary: multiSummary('turns', [100, 400]) });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bob wins!');
  });

  it('empate: titulo "It\'s a tie!" e nenhuma coroa', () => {
    renderGameOver({ summary: multiSummary('duel', [300, 300]) });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("It's a tie!");
    expect(screen.queryByText('👑')).not.toBeInTheDocument();
  });

  it('lista de musicas mostra o nome do jogador em cada resposta', () => {
    renderGameOver({ summary: multiSummary('duel', [500, 200]) });
    expect(screen.getByText('Alice:')).toBeInTheDocument();
    expect(screen.getByText('Bob:')).toBeInTheDocument();
  });

  it('resumo gerado por buildSummary (integracao) mantem o vencedor', () => {
    const base = multiSummary('duel', [0, 0]);
    const state = makeGameState({
      settings: base.session.settings,
      players: [makePlayerState(0, { score: 100 }), makePlayerState(1, { score: 900 })],
      history: base.history,
    });
    renderGameOver({ summary: buildSummary(state, base.session) });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bob wins!');
  });
});

describe('GameOver - sem reduced motion', () => {
  it('multijogador local e conquistas renderizam o mesmo conteudo com animacoes ativas', () => {
    setReducedMotion(false);
    renderGameOver({
      summary: multiSummary('duel', [500, 200]),
      record: makeRecord({ newAchievements: ['first_game'] }),
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alice wins!');
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText('First Notes')).toBeInTheDocument();
  });
});

describe('GameOver - musicas da partida', () => {
  it('lista musica, artista, album, selo e tempo de cada rodada', () => {
    renderGameOver();
    expect(screen.getByText('Songs Played')).toBeInTheDocument();
    expect(screen.getAllByText('Song 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Artist 1').length).toBeGreaterThan(0);
    expect(screen.getByText('Album 1')).toBeInTheDocument();
    expect(screen.getByText('Correct +280')).toBeInTheDocument();
    expect(screen.getByText('3.210s')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('a lista de musicas permite rolagem interna sem cortar no desktop', () => {
    const { container } = renderGameOver();
    const list = screen.getByText('Songs Played').closest('div')!.querySelector('ul')!;
    expect(list).toHaveClass('overflow-y-auto', 'scroll-y');
    expect(screen.queryByRole('button', { name: 'Previous songs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next songs' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(container.querySelector('.overflow-hidden')).toBeInTheDocument();
  });

  it('a lista de musicas tem duas colunas so em xl e o painel rola so abaixo de 1024px', () => {
    const { container } = renderGameOver();
    const list = screen.getByText('Songs Played').closest('div')!.querySelector('ul')!;
    expect(list).toHaveClass('xl:grid-cols-2');
    expect(list).toHaveClass('overflow-x-hidden');
    const panel = container.querySelector('.max-lg\\:scroll-y');
    expect(panel).not.toBeNull();
    expect(panel).toHaveClass('lg:overflow-hidden');
  });

  it('no celular so o icone da resposta fica visivel: texto, pontos e tempo ficam so para leitor de tela', () => {
    renderGameOver();
    expect(screen.getByText('Correct +280')).toHaveClass('max-sm:sr-only');
    expect(screen.getByText('3.210s')).toHaveClass('max-sm:hidden');
    expect(screen.getByText('Album 1')).toHaveClass('max-sm:hidden');
    expect(screen.getByTitle('Correct')).toHaveTextContent('✓');
  });

  it('erro mostra "Missed" e timeout mostra "Time\'s up!" sem tempo', () => {
    renderGameOver();
    expect(screen.getByText('Missed')).toBeInTheDocument();
    expect(screen.getByText('4.000s')).toBeInTheDocument();
    expect(screen.getByText("Time's up!")).toBeInTheDocument();
    // So duas respostas tem tempo exibido (a com timeout nao mostra).
    expect(screen.queryByText('10.000s')).not.toBeInTheDocument();
  });

  it('usa album e ano dos detalhes quando disponiveis', () => {
    const base = makeSummary();
    renderGameOver({
      summary: makeSummary({
        details: { t1: makeDetails({ albumTitle: 'Album Oficial', year: 2005 }) },
        history: base.history,
      }),
    });
    expect(screen.getByText('Album Oficial · 2005')).toBeInTheDocument();
    expect(screen.queryByText('Album 1')).not.toBeInTheDocument();
  });

  it('detalhes sem album/ano caem para o album da faixa e omitem o ano', () => {
    renderGameOver({
      summary: makeSummary({ details: { t1: { year: undefined, albumTitle: undefined } } }),
    });
    expect(screen.getByText('Album 1')).toBeInTheDocument();
  });

  it('mostra a resposta de todos os jogadores da rodada', () => {
    const session = makeSession();
    const history = [
      makeRound(session.questions[0], [
        makeRoundAnswer({ playerId: 0, points: 111 }),
        makeRoundAnswer({ playerId: 1, points: 222 }),
        makeRoundAnswer({ playerId: 2, points: 333 }),
      ]),
    ];
    renderGameOver({ summary: makeSummary({ session, history }) });
    expect(screen.getByText('Correct +111')).toBeInTheDocument();
    expect(screen.getByText('Correct +222')).toBeInTheDocument();
    expect(screen.getByText('Correct +333')).toBeInTheDocument();
  });

  it('em solo nao prefixa o nome do jogador nas respostas', () => {
    renderGameOver();
    expect(screen.queryByText('Alice:')).not.toBeInTheDocument();
  });
});

describe('GameOver - conquistas', () => {
  it('lista conquistas desbloqueadas com nome, icone e descricao no title', () => {
    renderGameOver({ record: makeRecord({ newAchievements: ['first_game'] }) });
    expect(screen.getByText('Achievement unlocked!')).toBeInTheDocument();
    const item = screen.getByText('First Notes');
    expect(item).toHaveAttribute('title', 'Finish your first game.');
    expect(item).toHaveTextContent('🎵');
  });

  it('ignora ids de conquistas desconhecidos', () => {
    renderGameOver({ record: makeRecord({ newAchievements: ['nao_existe'] }) });
    expect(screen.queryByText('Achievement unlocked!')).not.toBeInTheDocument();
  });

  it('nao mostra o bloco quando nao ha conquistas novas', () => {
    renderGameOver();
    expect(screen.queryByText('Achievement unlocked!')).not.toBeInTheDocument();
  });

  it('conquista sem icone usa o icone padrao de medalha', () => {
    const synthetic = { id: 'sem_icone', check: () => false } as unknown as AchievementDef;
    ACHIEVEMENTS.push(synthetic);
    try {
      renderGameOver({ record: makeRecord({ newAchievements: ['sem_icone'] }) });
      expect(screen.getByText('🏅')).toBeInTheDocument();
    } finally {
      ACHIEVEMENTS.splice(ACHIEVEMENTS.indexOf(synthetic), 1);
    }
  });

  it('conquistas aparecem tambem em multijogador local', () => {
    renderGameOver({
      summary: multiSummary('duel', [500, 200]),
      record: makeRecord({ newAchievements: ['first_game', 'duelist'] }),
    });
    expect(screen.getByText('First Notes')).toBeInTheDocument();
    expect(screen.getByText('Duelist')).toBeInTheDocument();
  });
});

describe('GameOver - botoes', () => {
  it('"Play Again" e "Back to Home" chamam os callbacks', async () => {
    const user = userEvent.setup();
    const { onPlayAgain, onBackToHome } = renderGameOver();
    await user.click(screen.getByRole('button', { name: 'Play Again' }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
    expect(onBackToHome).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Back to Home' }));
    expect(onBackToHome).toHaveBeenCalledTimes(1);
  });

  it('sem onViewDetails nao mostra o botao de detalhes', () => {
    renderGameOver();
    expect(screen.queryByRole('button', { name: 'View match details' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play Again' })).not.toHaveClass('col-span-2');
  });

  it('com onViewDetails mostra o botao e chama o callback', async () => {
    const user = userEvent.setup();
    const { onViewDetails, onPlayAgain, onBackToHome } = renderGameOver({ withDetails: true });
    expect(screen.getByRole('button', { name: 'Play Again' })).toHaveClass('col-span-3');
    await user.click(screen.getByRole('button', { name: 'View match details' }));
    expect(onViewDetails).toHaveBeenCalledTimes(1);
    expect(onPlayAgain).not.toHaveBeenCalled();
    expect(onBackToHome).not.toHaveBeenCalled();
  });

  it('o botao de detalhes tambem aparece em partida online', () => {
    renderGameOver({
      summary: makeSummary({ session: makeSession(), online: makeOnlineMeta() }),
      withDetails: true,
    });
    expect(screen.getByRole('button', { name: 'View match details' })).toBeInTheDocument();
  });
});

describe('GameOver - partida online', () => {
  function onlineSummary(meta = makeOnlineMeta(), overrides: Partial<GameSummary> = {}): GameSummary {
    const session = makeSession({ settings: makeSettings({ multiplayer: 'solo' }) });
    return makeSummary({ session, online: meta, ...overrides });
  }

  /** Cartao (Card) da linha de um jogador pelo nome exibido. */
  const rowCard = (name: string) => screen.getByText(name).closest('th') as HTMLElement;

  it('vitoria do proprio jogador: titulo "Victory!" e botao "Back to lobby"', async () => {
    const user = userEvent.setup();
    const { onPlayAgain } = renderGameOver({ summary: onlineSummary() });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Victory!');
    await user.click(screen.getByRole('button', { name: 'Back to lobby' }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Play Again' })).not.toBeInTheDocument();
    expect(playFinishSound).toHaveBeenCalledWith(100, false, true);
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-amount', '160');
  });

  it('derrota: titulo com o nome do vencedor e sem comemoracao', () => {
    const meta = makeOnlineMeta({
      players: [
        makeOnlinePlayer({ placement: 2 }),
        makeOnlinePlayer({ actorKey: 'u:rival', userId: 'rival', displayName: 'Rival', placement: 1 }),
      ],
    });
    renderGameOver({ summary: onlineSummary(meta) });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Rival wins!');
    expect(playFinishSound).toHaveBeenCalledWith(100, false, false);
    expect(screen.getByTestId('confetti')).toHaveAttribute('data-burst', '0');
  });

  it('sem nenhum primeiro lugar: titulo generico "Game Over"', () => {
    const meta = makeOnlineMeta({
      players: [
        makeOnlinePlayer({ placement: 2 }),
        makeOnlinePlayer({ actorKey: 'u:rival', userId: 'rival', displayName: 'Rival', placement: 3 }),
      ],
    });
    renderGameOver({ summary: onlineSummary(meta) });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Game Over');
    expect(screen.queryByRole('img', { name: 'Winner' })).not.toBeInTheDocument();
  });

  it('jogador proprio ausente da lista: nao comemora e nao mostra o banner de rank', () => {
    const meta = makeOnlineMeta({ selfActorKey: 'u:fantasma' });
    renderGameOver({ summary: onlineSummary(meta) });
    expect(playFinishSound).toHaveBeenCalledWith(100, false, false);
    expect(screen.queryByText(/Season Reward/)).not.toBeInTheDocument();
    expect(screen.queryByText('You')).not.toBeInTheDocument();
    // Ainda existe um vencedor (placement 1), logo o titulo cita o nome dele.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Eu wins!');
  });

  it('ranqueada: mostra RankProgressBanner e emblema de rank de cada jogador', () => {
    const { container } = renderGameOver({ summary: onlineSummary() });
    expect(screen.getByText(/Season Reward/)).toBeInTheDocument();
    expect(screen.getByText('730 MMR (+30)')).toBeInTheDocument();
    // Emblemas: banner (md, tier 11) + 2 jogadores (xs; tierAfter ?? tierBefore).
    const gradients = Array.from(container.querySelectorAll('linearGradient')).map((g) => g.getAttribute('id'));
    expect(gradients).toEqual(expect.arrayContaining(['rk-grad-11-md', 'rk-grad-11-xs', 'rk-grad-10-xs']));
  });

  it('ranqueada: usa tierBefore quando tierAfter e nulo', () => {
    const meta = makeOnlineMeta({
      players: [
        makeOnlinePlayer({ tierBefore: 7, tierAfter: null }),
        makeOnlinePlayer({ actorKey: 'u:rival', userId: 'rival', displayName: 'Rival', placement: 2, tierBefore: 3, tierAfter: 4 }),
      ],
    });
    const { container } = renderGameOver({ summary: onlineSummary(meta) });
    const ids = Array.from(container.querySelectorAll('linearGradient')).map((g) => g.getAttribute('id'));
    expect(ids).toContain('rk-grad-7-xs');
    expect(ids).toContain('rk-grad-4-xs');
  });

  it('nao ranqueada: sem banner/emblema; avatar emoji ou imagem para URL http', () => {
    const meta = makeOnlineMeta({
      isRanked: false,
      playlist: 'casual',
      players: [
        makeOnlinePlayer({ avatarUrl: '🎸' }),
        makeOnlinePlayer({
          actorKey: 'u:rival',
          userId: 'rival',
          displayName: 'Rival',
          placement: 2,
          avatarUrl: 'https://cdn.test/avatar.png',
        }),
      ],
    });
    const { container } = renderGameOver({ summary: onlineSummary(meta) });
    expect(screen.queryByText(/Season Reward/)).not.toBeInTheDocument();
    expect(container.querySelector('linearGradient')).toBeNull();
    expect(screen.getByText('🎸')).toBeInTheDocument();
    expect(rowCard('Rival').querySelector('img')).toHaveAttribute('src', 'https://cdn.test/avatar.png');
  });

  it('mostra colocacao, nome, acertos/total e pontuacao de cada jogador (sem foguinho)', () => {
    renderGameOver({ summary: onlineSummary() });
    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('#2')).toBeInTheDocument();
    expect(screen.getByText('4/3')).toBeInTheDocument();
    expect(screen.getByText('3/3')).toBeInTheDocument();
    expect(screen.queryByText(/🔥/)).not.toBeInTheDocument();
    expect(screen.getByText('900')).toBeInTheDocument();
    expect(screen.getByText('700')).toBeInTheDocument();
  });

  it('coroa so para o campeao e selo "You" so para o proprio jogador', () => {
    renderGameOver({ summary: onlineSummary() });
    expect(screen.getAllByRole('img', { name: 'Winner' })).toHaveLength(1);
    expect(rowCard('Eu')).toContainElement(screen.getByRole('img', { name: 'Winner' }));
    expect(screen.getAllByText('You')).toHaveLength(1);
    expect(rowCard('Eu')).toContainElement(screen.getByText('You'));
  });

  it('colocacao nula e exibida como #1', () => {
    const meta = makeOnlineMeta({
      players: [makeOnlinePlayer({ placement: null }), makeOnlinePlayer({ actorKey: 'u:b', userId: null, displayName: 'B', placement: 2 })],
    });
    renderGameOver({ summary: onlineSummary(meta) });
    expect(screen.getByText('#1')).toBeInTheDocument();
  });

  it('mostra todos os jogadores em tabela rolavel horizontalmente', () => {
    const players = Array.from({ length: 8 }, (_, i) =>
      makeOnlinePlayer({
        actorKey: `u:${i}`,
        userId: `id${i}`,
        displayName: `Jogador${i}`,
        placement: i + 1,
        tierBefore: 3,
        tierAfter: 3,
      })
    );
    renderGameOver({ summary: onlineSummary(makeOnlineMeta({ players, selfActorKey: 'u:0' })), withInspect: true });
    expect(screen.getByText('Jogador5')).toBeInTheDocument();
    expect(screen.getByText('Jogador6')).toBeInTheDocument();
    expect(screen.getByText('Jogador7')).toBeInTheDocument();
    expect(screen.getByTestId('online-results-table')).toHaveClass('overflow-x-auto');
  });

  it('mostra o tempo mais rapido quando o jogador tem fastestMs', () => {
    const meta = makeOnlineMeta({
      players: [
        makeOnlinePlayer({ fastestMs: 1500 }),
        makeOnlinePlayer({ actorKey: 'u:rival', userId: 'rival', displayName: 'Rival', placement: 2, fastestMs: null }),
      ],
    });
    renderGameOver({ summary: onlineSummary(meta) });
    expect(screen.getByText('1.5s')).toBeInTheDocument();
  });

  it('cores dos cartoes: equipes em 2v2; proprio jogador amarelo; demais brancos', () => {
    const doubles = makeOnlineMeta({
      playlist: 'doubles_2v2',
      players: [
        makeOnlinePlayer({ team: 0, placement: 1 }),
        makeOnlinePlayer({ actorKey: 'u:b', userId: 'b', displayName: 'Blue2', team: 0, placement: 1 }),
        makeOnlinePlayer({ actorKey: 'u:c', userId: 'c', displayName: 'Orange1', team: 1, placement: 2 }),
      ],
    });
    const { unmount } = renderGameOver({ summary: onlineSummary(doubles) });
    expect(rowCard('Eu').className).toContain('bg-candy-blue');
    expect(rowCard('Blue2').className).toContain('bg-candy-blue');
    expect(rowCard('Orange1').className).toContain('bg-candy-pink');
    unmount();

    renderGameOver({ summary: onlineSummary(makeOnlineMeta()) });
    expect(rowCard('Eu').className).toContain('bg-candy-yellow'); // proprio jogador
    expect(rowCard('Rival').className).toContain('bg-white/10'); // demais
  });

  it('perfis clicaveis: botao chama onInspectProfile com o userId', async () => {
    const user = userEvent.setup();
    const { onInspectProfile } = renderGameOver({ summary: onlineSummary(), withInspect: true });
    await user.click(screen.getByRole('button', { name: 'Rival' }));
    expect(onInspectProfile).toHaveBeenCalledTimes(1);
    expect(onInspectProfile).toHaveBeenCalledWith('rival');
    await user.click(screen.getByRole('button', { name: 'Eu' }));
    expect(onInspectProfile).toHaveBeenLastCalledWith('me');
  });

  it('sem callback de inspecao, o nome nao e um botao', () => {
    renderGameOver({ summary: onlineSummary(), withInspect: false });
    expect(screen.queryByRole('button', { name: 'Rival' })).not.toBeInTheDocument();
    expect(screen.getByText('Rival')).toBeInTheDocument();
  });

  it('jogador sem userId (convidado/bot) nao e clicavel mesmo com callback', () => {
    const meta = makeOnlineMeta({
      players: [
        makeOnlinePlayer(),
        makeOnlinePlayer({ actorKey: 'g:1', userId: null, displayName: 'Convidado', placement: 2 }),
      ],
    });
    renderGameOver({ summary: onlineSummary(meta), withInspect: true });
    expect(screen.queryByRole('button', { name: 'Convidado' })).not.toBeInTheDocument();
    expect(screen.getByText('Convidado')).toBeInTheDocument();
  });

  it('lista de musicas online prefixa o nome apenas se o jogador existe no resumo local', () => {
    const session = makeSession({ settings: makeSettings({ multiplayer: 'solo' }) });
    const history = [
      makeRound(session.questions[0], [
        makeRoundAnswer({ playerId: 0, points: 111 }),
        makeRoundAnswer({ playerId: 5, points: 222 }), // sem jogador local correspondente
      ]),
    ];
    renderGameOver({ summary: onlineSummary(makeOnlineMeta(), { session, history }) });
    expect(screen.getByText('Alice:')).toBeInTheDocument();
    expect(screen.getByText('Correct +222')).toBeInTheDocument();
    expect(screen.getAllByText(/:$/)).toHaveLength(1);
  });

  it('nao exibe o resumo solo nem os cartoes locais em partida online', () => {
    renderGameOver({ summary: onlineSummary() });
    expect(screen.queryByText('Final score')).not.toBeInTheDocument();
    expect(screen.queryByText('🦊')).not.toBeInTheDocument();
  });
});

describe('GameOver - persistencia (integracao com storage/progress)', () => {
  it('recordGame persiste a partida e o resultado alimenta a tela', () => {
    const session = makeSession({ settings: makeSettings({ mode: 'classic', difficulty: 'easy' }) });
    const summary = makeSummary({
      session,
      players: [makePlayerState(0, { score: 4200, correct: 3, answered: 3, bestCombo: 3 })],
      history: [
        makeRound(session.questions[0], [makeRoundAnswer({ points: 1400 })]),
        makeRound(session.questions[1], [makeRoundAnswer({ points: 1400 })]),
        makeRound(session.questions[2], [makeRoundAnswer({ points: 1400 })]),
      ],
    });
    const record = recordGame(summary);

    // Estado salvo no localStorage reflete a partida.
    const saved = JSON.parse(localStorage.getItem('tuneapp.progress.v1') ?? '{}');
    expect(saved.gamesPlayed).toBe(1);
    expect(saved.bestScores['classic:easy']).toBe(4200);
    expect(loadProgress().totalScore).toBe(4200);

    renderGameOver({ summary, record });
    expect(screen.getByText('🏆 New record!')).toBeInTheDocument();
    expect(screen.getByText('Local ranking: #1')).toBeInTheDocument();
    expect(screen.getByText('⭐ Level 3 reached!')).toBeInTheDocument();
    expect(screen.getByText('First Notes')).toBeInTheDocument();
    expect(screen.getByText('4200')).toBeInTheDocument();
  });
});

describe('GameOver - imagem de estatisticas', () => {
  const blob = new Blob(['png'], { type: 'image/png' });

  it('o botao gera a imagem e abre o compartilhar com o texto da pontuacao', async () => {
    vi.mocked(renderShareImage).mockResolvedValue(blob);
    vi.mocked(shareOrSaveImage).mockResolvedValue('shared');
    const user = userEvent.setup();
    renderGameOver();
    await user.click(screen.getByRole('button', { name: /Share image/ }));
    expect(renderShareImage).toHaveBeenCalledTimes(1);
    const data = vi.mocked(renderShareImage).mock.calls[0][0];
    expect(data.score).toBe('1234');
    expect(data.headline).toBe('Game Over');
    expect(shareOrSaveImage).toHaveBeenCalledWith(blob, 'tuneapp-stats.png', 'I scored 1234 on Guess That Tune!');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: /Share image/ })).toBeEnabled();
  });

  it('sem host na URL o cartao usa o titulo do jogo', async () => {
    vi.mocked(renderShareImage).mockResolvedValue(blob);
    vi.mocked(shareOrSaveImage).mockResolvedValue('shared');
    vi.stubGlobal('location', { ...window.location, host: '' });
    const user = userEvent.setup();
    renderGameOver();
    await user.click(screen.getByRole('button', { name: /Share image/ }));
    expect(vi.mocked(renderShareImage).mock.calls[0][0].footer).toBe('Guess That Tune');
  });

  it('enquanto cria a imagem o botao fica desativado e mostra "Creating..."', async () => {
    let finish!: (value: Blob | null) => void;
    vi.mocked(renderShareImage).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    vi.mocked(shareOrSaveImage).mockResolvedValue('cancelled');
    const user = userEvent.setup();
    renderGameOver();
    await user.click(screen.getByRole('button', { name: /Share image/ }));
    expect(screen.getByRole('button', { name: /Creating/ })).toBeDisabled();
    await act(async () => finish(blob));
    expect(screen.getByRole('button', { name: /Share image/ })).toBeEnabled();
  });

  it('sem compartilhar do aparelho a imagem e baixada e o aviso "Image saved" aparece', async () => {
    vi.mocked(renderShareImage).mockResolvedValue(blob);
    vi.mocked(shareOrSaveImage).mockResolvedValue('saved');
    const user = userEvent.setup();
    renderGameOver();
    await user.click(screen.getByRole('button', { name: /Share image/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('Image saved');
  });

  it('canvas indisponivel mostra o erro', async () => {
    vi.mocked(renderShareImage).mockResolvedValue(null);
    const user = userEvent.setup();
    renderGameOver();
    await user.click(screen.getByRole('button', { name: /Share image/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('Could not create the image.');
    expect(shareOrSaveImage).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Share image/ })).toBeEnabled();
  });

  it('falha inesperada tambem mostra o erro e libera o botao', async () => {
    vi.mocked(renderShareImage).mockRejectedValue(new Error('boom'));
    const user = userEvent.setup();
    renderGameOver();
    await user.click(screen.getByRole('button', { name: /Share image/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('Could not create the image.');
    expect(screen.getByRole('button', { name: /Share image/ })).toBeEnabled();
  });

  it('o botao existe tambem em partida online', () => {
    renderGameOver({ summary: makeSummary({ session: makeSession(), online: makeOnlineMeta() }) });
    expect(screen.getByRole('button', { name: /Share image/ })).toBeInTheDocument();
  });
});
describe('GameOver - artistas parecidos e revanche', () => {
  const noop = () => undefined;
  const similarSources: Source[] = [
    { id: 's1', type: 'artist', name: 'Parecido Um', image: 'https://cdn.test/s1.jpg' },
    { id: 's2', type: 'artist', name: 'Parecido Dois' },
    { id: 's3', type: 'artist', name: 'Parecido Tres', emoji: '🎸' },
  ];

  it('mostra os artistas parecidos e toca o escolhido', async () => {
    vi.mocked(relatedArtists).mockResolvedValueOnce(similarSources);
    const onPlaySource = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <GameOver
        summary={makeSummary()}
        record={makeRecord()}
        onPlayAgain={noop}
        onBackToHome={noop}
        onPlaySource={onPlaySource}
      />
    );
    const button = await screen.findByRole('button', { name: /Parecido Um/ });
    expect(screen.getByRole('button', { name: /Parecido Dois/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Parecido Tres/ })).toBeInTheDocument();
    await user.click(button);
    expect(onPlaySource).toHaveBeenCalledWith(similarSources[0]);
  });

  it('sem onPlaySource nao busca artistas parecidos', () => {
    vi.mocked(relatedArtists).mockClear();
    renderGameOver();
    expect(relatedArtists).not.toHaveBeenCalled();
  });

  it('revanche online: anfitriao ve votos e comeca com mesmo tema/configuracoes', async () => {
    const onRematch = vi.fn();
    const user = userEvent.setup();
    const session = makeSession({ settings: makeSettings({ multiplayer: 'solo' }) });
    renderWithProviders(
      <GameOver
        summary={makeSummary({ session, online: makeOnlineMeta() })}
        record={makeRecord()}
        onPlayAgain={noop}
        onBackToHome={noop}
        onRematch={onRematch}
      />
    );
    expect(screen.getByText('Rematch votes')).toBeInTheDocument();
    expect(screen.getByText(/Rival · No rematch vote yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Start rematch/ }));
    expect(onRematch).toHaveBeenCalledTimes(1);
    expect(onRematch).toHaveBeenCalledWith(session.source);
  });

  it('revanche online: nao anfitriao vota sem comecar a partida', async () => {
    const onRematch = vi.fn();
    const user = userEvent.setup();
    const meta = makeOnlineMeta({ hostActorKey: 'u:rival' });
    renderWithProviders(
      <GameOver
        summary={makeSummary({ online: meta })}
        record={makeRecord()}
        onPlayAgain={noop}
        onBackToHome={noop}
        onRematch={onRematch}
      />
    );
    const vote = screen.getByRole('button', { name: 'I want a rematch' });
    await user.click(vote);
    expect(screen.getByRole('button', { name: /Rematch vote sent/ })).toHaveAttribute('aria-pressed', 'true');
    expect(onRematch).not.toHaveBeenCalled();
  });
});
