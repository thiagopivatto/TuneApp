import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RevealCard from '../../../src/components/game/RevealCard';
import type { LastResult, PlayerState, RoundAnswer } from '../../../src/game/gameReducer';
import type { Question, TrackDetails } from '../../../src/types/game';
import { setReducedMotion } from '../../mocks/motionState';
import { createRafQueue, renderWithProviders } from '../../helpers/g8-render';

type Props = React.ComponentProps<typeof RevealCard>;

const question: Question = {
  id: 'q1',
  kind: 'title',
  options: ['Song', 'B', 'C', 'D'],
  correctAnswer: 'Song',
  track: {
    id: 't1',
    title: 'Song',
    preview: 'p.mp3',
    artist: { id: 'a1', name: 'The Artist' },
    album: { id: 'al1', title: 'Track Album', cover: 'track-cover.jpg' },
    rank: 1,
  },
};

function makeAnswer(overrides: Partial<RoundAnswer> = {}): RoundAnswer {
  return {
    playerId: 0,
    answer: 'Song',
    correct: true,
    timedOut: false,
    points: 250,
    multiplier: 1,
    timeLeftMs: 5000,
    elapsedMs: 3482,
    ...overrides,
  };
}

function makeResult(overrides: Partial<LastResult> = {}): LastResult {
  return {
    id: 1,
    playerId: 0,
    correct: true,
    timedOut: false,
    points: 250,
    multiplier: 1,
    combo: 1,
    reaction: 'reactGood',
    ...overrides,
  };
}

function makePlayer(id: number, name: string): PlayerState {
  return {
    id,
    name,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    wrong: 0,
    answered: 0,
    lives: 3,
    powerUps: { fifty: 1, skip: 1, time: 1, double: 1 },
    doubleNext: false,
    fastestMs: null,
  };
}

function renderCard(overrides: Partial<Props> = {}) {
  const props: Props = {
    question,
    details: undefined,
    result: makeResult(),
    answers: [makeAnswer()],
    players: [makePlayer(0, 'Ana'), makePlayer(1, 'Beto')],
    multi: false,
    duel: false,
    nextLabel: 'Next',
    durationMs: 5000,
    roundKey: 'r1',
    onNext: vi.fn(),
    ...overrides,
  };
  return { props, ...renderWithProviders(<RevealCard {...props} />) };
}

describe('RevealCard (reduced motion: textos instantaneos)', () => {
  beforeEach(() => setReducedMotion(true));

  it('mostra titulo, artista, album e capa da faixa quando nao ha detalhes', () => {
    renderCard();
    expect(screen.getByText('Song')).toBeInTheDocument();
    expect(screen.getByText('The Artist')).toBeInTheDocument();
    expect(screen.getByText('Track Album')).toBeInTheDocument();
    const cover = screen.getByRole('img') as HTMLImageElement;
    expect(cover).toHaveAttribute('src', 'track-cover.jpg');
    expect(cover).toHaveAttribute('alt', 'Track Album');
    expect(screen.getByText('—')).toBeInTheDocument(); // ano ausente
    expect(document.querySelector('.caret')).not.toBeInTheDocument();
  });

  it('prefere album/capa/ano dos detalhes quando presentes', () => {
    const details: TrackDetails = { albumTitle: 'Detail Album', albumCover: 'detail.jpg', year: 1999 };
    renderCard({ details });
    expect(screen.getByText('Detail Album')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('src', 'detail.jpg');
    expect(screen.getByText('1999')).toBeInTheDocument();
    expect(screen.queryByText('Track Album')).not.toBeInTheDocument();
  });

  it('detalhes vazios caem para os dados da faixa', () => {
    renderCard({ details: { albumTitle: '', albumCover: '' } });
    expect(screen.getByText('Track Album')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('src', 'track-cover.jpg');
  });

  it('ano 0 e tratado como ausente', () => {
    renderCard({ details: { year: 0 } });
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('acerto solo: reacao, pontos e tempo de resposta', () => {
    renderCard();
    expect(screen.getByText('Nice one! 🎵')).toHaveClass('text-[#6dff9c]');
    expect(screen.getByText(/\+250 points/)).toBeInTheDocument();
    expect(screen.queryByText(/· x/)).not.toBeInTheDocument();
    expect(screen.getByText(/Answered in 3\.482s/)).toBeInTheDocument();
  });

  it('acerto com multiplicador mostra "· xN"', () => {
    renderCard({ result: makeResult({ multiplier: 2 }) });
    expect(screen.getByText(/\+250 points · x2/)).toBeInTheDocument();
  });

  it('erro solo: reacao em vermelho, sem pontos, mas com o tempo da resposta', () => {
    renderCard({
      result: makeResult({ correct: false, reaction: 'reactWrong' }),
      answers: [makeAnswer({ correct: false, answer: 'B', elapsedMs: 1500 })],
    });
    expect(screen.getByText('Oops! 😬')).toHaveClass('text-[#ff8a8a]');
    expect(screen.queryByText(/points/)).not.toBeInTheDocument();
    expect(screen.getByText(/Answered in 1\.500s/)).toBeInTheDocument();
  });

  it('tempo esgotado: sem tempo de resposta', () => {
    renderCard({
      result: makeResult({ correct: false, timedOut: true, reaction: 'reactTimeUp' }),
      answers: [makeAnswer({ correct: false, timedOut: true, answer: null })],
    });
    expect(screen.queryByText(/Answered in/)).not.toBeInTheDocument();
  });

  it('prefere a resposta correta; senao usa a ultima', () => {
    renderCard({
      answers: [makeAnswer({ correct: false, elapsedMs: 1000 }), makeAnswer({ playerId: 1, correct: true, elapsedMs: 2000 })],
    });
    expect(screen.getByText(/Answered in 2\.000s/)).toBeInTheDocument();
    // Sem acerto => ultima.
    const second = renderCard({
      answers: [makeAnswer({ correct: false, elapsedMs: 1000 }), makeAnswer({ correct: false, elapsedMs: 4000 })],
      result: makeResult({ correct: false, reaction: 'reactWrong' }),
    });
    expect(second.container.textContent).toContain('Answered in 4.000s');
  });

  it('sem resposta nem resultado nao mostra reacao nem bloco de resposta', () => {
    renderCard({ result: null, answers: [] });
    expect(screen.queryByText(/Answered in/)).not.toBeInTheDocument();
    expect(screen.queryByText(/points/)).not.toBeInTheDocument();
  });

  it('resposta sem resultado mostra apenas o tempo (sem pontos)', () => {
    renderCard({ result: null });
    expect(screen.getByText(/Answered in 3\.482s/)).toBeInTheDocument();
    expect(screen.queryByText(/points/)).not.toBeInTheDocument();
  });

  it('duelo: nao mostra a reacao', () => {
    renderCard({ duel: true });
    expect(screen.queryByText('Nice one! 🎵')).not.toBeInTheDocument();
  });

  it('multijogador: lista cada jogador com resultado e tempo, sem o bloco solo', () => {
    renderCard({
      multi: true,
      duel: true,
      answers: [
        makeAnswer({ playerId: 0, correct: true, points: 300, elapsedMs: 1200 }),
        makeAnswer({ playerId: 1, correct: false, elapsedMs: 2500 }),
      ],
    });
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Ana');
    expect(items[0]).toHaveTextContent('✓ +300');
    expect(items[0]).toHaveTextContent('1.200s');
    expect(items[1]).toHaveTextContent('Beto');
    expect(items[1]).toHaveTextContent('✗');
    expect(items[1]).toHaveTextContent('2.500s');
    expect(screen.queryByText(/Answered in/)).not.toBeInTheDocument();
  });

  it('multijogador: tempo esgotado mostra mensagem e omite o tempo', () => {
    renderCard({
      multi: true,
      answers: [makeAnswer({ playerId: 1, correct: false, timedOut: true, answer: null, elapsedMs: 9999 })],
    });
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('Beto');
    expect(item).toHaveTextContent("Time's up!");
    expect(item).not.toHaveTextContent('9.999s');
  });

  it('o botao proximo mostra o rotulo e chama onNext', async () => {
    const user = userEvent.setup();
    const { props } = renderCard({ nextLabel: 'Continuar' });
    await user.click(screen.getByRole('button', { name: 'Continuar ↵' }));
    expect(props.onNext).toHaveBeenCalledTimes(1);
  });
});

describe('RevealCard (animacoes ligadas)', () => {
  let raf: ReturnType<typeof createRafQueue>;
  let now: number;

  beforeEach(() => {
    vi.useFakeTimers();
    raf = createRafQueue();
    raf.install();
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('digita o titulo letra a letra com cursor ate completar', () => {
    renderCard({ question: { ...question, track: { ...question.track, title: 'Hey' } } });
    const titleBox = () => document.querySelector('.break-words') as HTMLElement;
    expect(titleBox().textContent).toBe('');
    expect(document.querySelector('.caret')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(28);
    });
    expect(titleBox().textContent).toBe('H');
    act(() => {
      vi.advanceTimersByTime(28 * 2);
    });
    expect(titleBox().textContent).toBe('Hey');
    expect(document.querySelector('.caret')).not.toBeInTheDocument();
  });

  it('os pontos sobem animados ate o valor final', () => {
    renderCard({ result: makeResult({ points: 400 }) });
    expect(screen.getByText(/\+0 points/)).toBeInTheDocument();
    now = 400;
    act(() => {
      raf.step(400);
    });
    // progresso 0.5 => ease-out cubico 0.875
    expect(screen.getByText(/\+350 points/)).toBeInTheDocument();
    now = 800;
    act(() => {
      raf.step(800);
    });
    expect(screen.getByText(/\+400 points/)).toBeInTheDocument();
  });
});
