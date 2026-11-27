import { screen } from '@testing-library/react';
import Scoreboard from '../../../src/components/game/Scoreboard';
import type { PlayerState, RoundAnswer } from '../../../src/game/gameReducer';
import type { Multiplayer } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';

function makePlayer(id: number, overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id,
    name: `Jogador ${id + 1}`,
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
    ...overrides,
  };
}

function makeAnswer(playerId: number, correct: boolean): RoundAnswer {
  return { playerId, answer: 'x', correct, timedOut: false, points: 0, multiplier: 1, timeLeftMs: 0, elapsedMs: 0 };
}

const players = [makePlayer(0, { score: 1200 }), makePlayer(1, { score: 300, combo: 3 })];

function renderBoard(multiplayer: Multiplayer, opts: { activePlayer?: number; answers?: RoundAnswer[]; answering?: boolean } = {}) {
  return renderWithProviders(
    <Scoreboard
      players={players}
      activePlayer={opts.activePlayer ?? 0}
      multiplayer={multiplayer}
      answers={opts.answers ?? []}
      answering={opts.answering ?? true}
    />
  );
}

describe('Scoreboard', () => {
  it('mostra nome e pontuacao de cada jogador', () => {
    renderBoard('duel');
    expect(screen.getByText('Jogador 1')).toBeInTheDocument();
    expect(screen.getByText('1200')).toBeInTheDocument();
    expect(screen.getByText('Jogador 2')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
  });

  it('mostra o combo apenas quando >= 2', () => {
    renderWithProviders(
      <Scoreboard
        players={[makePlayer(0, { combo: 1 }), makePlayer(1, { combo: 2 })]}
        activePlayer={0}
        multiplayer="solo"
        answers={[]}
        answering
      />
    );
    expect(screen.getAllByText(/🔥/)).toHaveLength(1);
    expect(screen.getByText(/🔥\s*2/)).toBeInTheDocument();
  });

  it('modo turnos: sinaliza "vez" so do jogador ativo durante a resposta', () => {
    renderBoard('turns', { activePlayer: 1, answering: true });
    expect(screen.getAllByText('Playing')).toHaveLength(1);
    const card = screen.getByText('Jogador 2').closest('div.rounded-xl');
    expect(card).toHaveClass('border-[#ff6fb5]');
    expect(screen.getByText('Jogador 1').closest('div.rounded-xl')).toHaveClass('border-[#ffffff12]');
  });

  it('modo turnos: sem fase de resposta nao ha indicador de vez', () => {
    renderBoard('turns', { activePlayer: 0, answering: false });
    expect(screen.queryByText('Playing')).not.toBeInTheDocument();
  });

  it('nao e turno ativo em modos diferentes de turnos', () => {
    renderBoard('solo', { activePlayer: 0, answering: true });
    expect(screen.queryByText('Playing')).not.toBeInTheDocument();
    expect(screen.getByText('Jogador 1').closest('div.rounded-xl')).toHaveClass('border-[#ffffff12]');
  });

  it('duelo: mostra acerto/erro de quem ja respondeu durante a resposta', () => {
    renderBoard('duel', { answers: [makeAnswer(0, true), makeAnswer(1, false)], answering: true });
    expect(screen.getByText('✓')).toBeInTheDocument();
    expect(screen.getByText('✗')).toBeInTheDocument();
  });

  it('duelo: nao mostra marca de quem ainda nao respondeu', () => {
    renderBoard('duel', { answers: [makeAnswer(0, true)], answering: true });
    expect(screen.getByText('✓')).toBeInTheDocument();
    expect(screen.queryByText('✗')).not.toBeInTheDocument();
  });

  it('duelo: fora da fase de resposta nao mostra marcas', () => {
    renderBoard('duel', { answers: [makeAnswer(0, true)], answering: false });
    expect(screen.queryByText('✓')).not.toBeInTheDocument();
  });

  it('usa as cores alternadas por id de jogador', () => {
    renderWithProviders(
      <Scoreboard players={[makePlayer(2, { name: 'P3' })]} activePlayer={2} multiplayer="turns" answers={[]} answering />
    );
    // id 2 -> cor 0 (ciano)
    expect(screen.getByText('P3')).toHaveClass('text-[#4ff4f9]');
  });
});
