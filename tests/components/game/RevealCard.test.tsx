import { act, screen, within } from '@testing-library/react';
import RevealCard from '../../../src/components/game/RevealCard';
import type { LastResult } from '../../../src/game/gameReducer';
import { setReducedMotion } from '../../mocks/motionState';
import { renderWithProviders } from '../../helpers/g8-render';
import { makeDetails, makePlayerState, makeQuestion, makeRoundAnswer } from '../../helpers/g7-fixtures';

type Props = React.ComponentProps<typeof RevealCard>;

function makeResult(overrides: Partial<LastResult> = {}): LastResult {
  return {
    id: 1,
    playerId: 0,
    correct: true,
    timedOut: false,
    points: 850,
    multiplier: 1,
    combo: 1,
    reaction: 'reactGood',
    ...overrides,
  };
}

const base: Props = {
  question: makeQuestion(1),
  details: undefined,
  result: makeResult(),
  answers: [makeRoundAnswer()],
  players: [makePlayerState(0), makePlayerState(1)],
  multi: false,
  duel: false,
  isLast: false,
  durationMs: 2000,
  roundKey: 'r1',
};

function setup(overrides: Partial<Props> = {}) {
  const props: Props = { ...base, ...overrides };
  const utils = renderWithProviders(<RevealCard {...props} />);
  return { ...utils, props };
}

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
});

describe('RevealCard - informacoes da faixa', () => {
  it('mostra titulo e artista em linhas maiores e o album da faixa quando nao ha detalhes', () => {
    setup();
    expect(screen.getByTitle('Song 1 - Artist 1')).toHaveTextContent('Song 1');
    expect(screen.getByText('Artist 1')).toBeInTheDocument();
    expect(screen.getByText('Album 1')).toBeInTheDocument();
  });

  it('usa album e ano dos detalhes quando disponiveis', () => {
    setup({ details: makeDetails({ albumTitle: 'Album Oficial', year: 2001 }) });
    expect(screen.getByText('Album Oficial · 2001')).toBeInTheDocument();
  });

  it('detalhes sem titulo de album caem no album da faixa; sem ano nao mostra "·"', () => {
    setup({ details: { year: undefined, albumTitle: '' } });
    expect(screen.getByText('Album 1')).toBeInTheDocument();
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
  });
});

describe('RevealCard - resultado do jogador', () => {
  it('acerto: selo verde com check, pontos e rotulo acessivel', () => {
    setup();
    const badge = screen.getByRole('img', { name: 'Correct!' });
    expect(badge).toHaveTextContent('✓');
    expect(badge).toHaveClass('bg-candy-green');
    expect(screen.getByText('+850')).toBeInTheDocument();
  });

  it('erro: selo vermelho com X, sem pontos', () => {
    setup({ result: makeResult({ correct: false, points: 0 }) });
    const badge = screen.getByRole('img', { name: 'Wrong' });
    expect(badge).toHaveTextContent('✗');
    expect(badge).toHaveClass('bg-candy-red');
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it('tempo esgotado: selo laranja com relogio', () => {
    setup({ result: makeResult({ correct: false, timedOut: true, points: 0 }) });
    const badge = screen.getByRole('img', { name: "Time's up!" });
    expect(badge).toHaveTextContent('⏰');
    expect(badge).toHaveClass('bg-candy-orange');
  });

  it('combo e multiplicador aparecem juntos, ou isolados quando so um existe', () => {
    const first = setup({ result: makeResult({ combo: 3, multiplier: 2 }) });
    expect(screen.getByText('🔥 3 · x2')).toBeInTheDocument();
    first.unmount();

    const second = setup({ result: makeResult({ combo: 2, multiplier: 1 }) });
    expect(screen.getByText('🔥 2')).toBeInTheDocument();
    second.unmount();

    const third = setup({ result: makeResult({ combo: 0, multiplier: 2 }) });
    expect(screen.getByText('x2')).toBeInTheDocument();
    expect(screen.queryByText(/🔥/)).not.toBeInTheDocument();
    third.unmount();

    setup({ result: makeResult({ combo: 1, multiplier: 1 }) });
    expect(screen.queryByText(/🔥|^x\d/)).not.toBeInTheDocument();
  });

  it('sem resultado nao ha selo nem pontos', () => {
    setup({ result: null });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
    expect(screen.getByTitle('Song 1 - Artist 1')).toBeInTheDocument();
  });

  it('duelo nao mostra o selo unico, so a lista por jogador', () => {
    setup({
      duel: true,
      multi: true,
      answers: [makeRoundAnswer({ playerId: 0, correct: false, points: 0 }), makeRoundAnswer({ playerId: 1, points: 300 })],
    });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(within(list).getByText('Alice')).toBeInTheDocument();
    expect(within(list).getByText('Bob')).toBeInTheDocument();
  });

  it('multijogador: etiqueta por resposta com acerto (+pontos), erro e tempo esgotado', () => {
    setup({
      multi: true,
      players: [makePlayerState(0), makePlayerState(1), makePlayerState(2, { name: 'Carol' })],
      answers: [
        makeRoundAnswer({ playerId: 0, points: 300 }),
        makeRoundAnswer({ playerId: 1, correct: false, points: 0 }),
        makeRoundAnswer({ playerId: 2, correct: false, timedOut: true, points: 0 }),
      ],
    });
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['Alice✓ +300', 'Bob✗', 'Carol⏰']);
    // Jogador 1 rosa, jogador 2 azul.
    expect(items[0].firstElementChild).toHaveClass('bg-candy-pink');
    expect(items[1].firstElementChild).toHaveClass('bg-candy-blue');
    // Sem pontos individuais fora da lista.
    expect(screen.queryByText('+850')).not.toBeInTheDocument();
  });
});

describe('RevealCard - barrinha e proxima musica', () => {
  it('mostra "proxima em Ns" e a barrinha esvazia durante a duracao', () => {
    setup();
    const bar = screen.getByTestId('reveal-progress');
    expect(screen.getByText('Next song in 2s')).toBeInTheDocument();
    expect(bar.style.width).toBe('100%');

    advance(500);
    expect(screen.getByText('Next song in 2s')).toBeInTheDocument();
    expect(bar.style.width).toBe('75%');

    advance(600);
    expect(screen.getByText('Next song in 1s')).toBeInTheDocument();
    expect(bar.style.width).toBe('45%');

    advance(2000);
    expect(bar.style.width).toBe('0%');
    // Nunca mostra "0s".
    expect(screen.getByText('Next song in 1s')).toBeInTheDocument();
  });

  it('na ultima rodada o texto indica "ver resultado"', () => {
    setup({ isLast: true });
    expect(screen.getByText('Results in 2s')).toBeInTheDocument();
    expect(screen.queryByText(/Next song/)).not.toBeInTheDocument();
  });

  it('nao ha botao de proxima; a dica da tecla Enter so aparece quando pode pular', () => {
    const first = setup();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('↵')).not.toBeInTheDocument();
    first.unmount();

    setup({ skippable: true });
    expect(screen.getByText('↵')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reinicia a contagem quando a rodada (roundKey) ou a duracao mudam', () => {
    const { rerender, props } = setup();
    advance(1500);
    expect(screen.getByTestId('reveal-progress').style.width).toBe('25%');
    rerender(<RevealCard {...props} roundKey="r2" />);
    expect(screen.getByTestId('reveal-progress').style.width).toBe('100%');
    advance(1000);
    expect(screen.getByTestId('reveal-progress').style.width).toBe('50%');
    rerender(<RevealCard {...props} roundKey="r2" durationMs={4000} />);
    expect(screen.getByText('Next song in 4s')).toBeInTheDocument();
  });

  it('duracao zero nao divide por zero', () => {
    setup({ durationMs: 0 });
    expect(screen.getByTestId('reveal-progress').style.width).toBe('0%');
  });

  it('para o relogio ao desmontar', () => {
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    const { unmount } = setup();
    expect(clearSpy).not.toHaveBeenCalled();
    unmount();
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('funciona com reduced motion', () => {
    setReducedMotion(true);
    setup();
    expect(screen.getByTitle('Song 1 - Artist 1')).toBeInTheDocument();
  });
});
