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

/** Cartao do jogador a partir do nome. */
const card = (name: string) => screen.getByText(name).closest('div.rounded-2xl');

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
    expect(card('Jogador 2')).toHaveClass('ring-4');
    expect(card('Jogador 2')).not.toHaveClass('opacity-70');
    // Quem espera a vez fica esmaecido e sem destaque.
    expect(card('Jogador 1')).not.toHaveClass('ring-4');
    expect(card('Jogador 1')).toHaveClass('opacity-70');
  });

  it('modo turnos: sem fase de resposta nao ha indicador de vez', () => {
    renderBoard('turns', { activePlayer: 0, answering: false });
    expect(screen.queryByText('Playing')).not.toBeInTheDocument();
  });

  it('nao e turno ativo em modos diferentes de turnos', () => {
    renderBoard('solo', { activePlayer: 0, answering: true });
    expect(screen.queryByText('Playing')).not.toBeInTheDocument();
    expect(card('Jogador 1')).not.toHaveClass('ring-4');
    expect(card('Jogador 1')).not.toHaveClass('opacity-70');
  });

  it('modo turnos fora da fase de resposta nao esmaece ninguem', () => {
    renderBoard('turns', { activePlayer: 0, answering: false });
    expect(card('Jogador 2')).not.toHaveClass('opacity-70');
  });

  it('dois cartoes: jogador 1 rosa e jogador 2 azul', () => {
    renderBoard('duel', { answering: false });
    expect(card('Jogador 1')).toHaveClass('bg-candy-pink');
    expect(card('Jogador 2')).toHaveClass('bg-candy-blue');
  });

  it('duelo: quem ainda nao respondeu fica em destaque e quem respondeu nao', () => {
    renderBoard('duel', { answers: [makeAnswer(0, true)], answering: true });
    expect(card('Jogador 1')).not.toHaveClass('ring-4');
    expect(card('Jogador 2')).toHaveClass('ring-4');
  });

  it('duelo: acerto/erro de quem ja respondeu durante a resposta', () => {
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

  it('mostra a marca da conta so no primeiro jogador', () => {
    renderWithProviders(
      <Scoreboard
        players={players}
        activePlayer={0}
        multiplayer="duel"
        answers={[]}
        answering={false}
        mark={{ avatar: '🦊', level: 4, tier: 2 }}
      />
    );
    expect(screen.getByText('🦊')).toBeInTheDocument();
  });

  it('no duelo um id fora da tabela de teclas nao mostra rotulo', () => {
    renderWithProviders(
      <Scoreboard players={[makePlayer(2, { name: 'P3' })]} activePlayer={2} multiplayer="duel" answers={[]} answering />
    );
    expect(card('P3')).toHaveTextContent('P3');
    expect(card('P3')).not.toHaveTextContent('1 2 3 4');
  });

  it('usa as cores alternadas por id de jogador', () => {
    renderWithProviders(
      <Scoreboard players={[makePlayer(2, { name: 'P3' })]} activePlayer={2} multiplayer="turns" answers={[]} answering />
    );
    // id 2 -> cor 0 (rosa)
    expect(card('P3')).toHaveClass('bg-candy-pink');
  });
});
