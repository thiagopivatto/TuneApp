// Stubs de componentes filhos do jogo online (grupo g5). Expõem as props recebidas
// em `captured` e renderizam o minimo para interacao.
import React from 'react';

type AnyProps = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const captured: {
  answerOptions: AnyProps | null;
  revealCard: AnyProps | null;
  timerBar: AnyProps | null;
  scoreboard: AnyProps | null;
  confetti: AnyProps | null;
  floatingPoints: AnyProps | null;
  visualizer: AnyProps | null;
} = {
  answerOptions: null,
  revealCard: null,
  timerBar: null,
  scoreboard: null,
  confetti: null,
  floatingPoints: null,
  visualizer: null,
};

export function resetCaptured(): void {
  for (const key of Object.keys(captured) as (keyof typeof captured)[]) captured[key] = null;
}

export function AnswerOptionsStub(props: AnyProps) {
  captured.answerOptions = props;
  return (
    <div data-testid="answer-options">
      {(props.options as string[]).map((opt) => (
        <button key={opt} type="button" disabled={props.disabled} onClick={() => props.onSelect(opt)}>
          {`opt:${opt}`}
        </button>
      ))}
    </div>
  );
}

export function RevealCardStub(props: AnyProps) {
  captured.revealCard = props;
  return (
    <div data-testid="reveal-card">
      <span>{props.nextLabel}</span>
      <button type="button" onClick={props.onNext}>
        next-reveal
      </button>
    </div>
  );
}

export function TimerBarStub(props: AnyProps) {
  captured.timerBar = props;
  return <div data-testid="timer-bar" />;
}

export function OnlineScoreboardStub(props: AnyProps) {
  captured.scoreboard = props;
  return <div data-testid="scoreboard" />;
}

export function ConfettiStub(props: AnyProps) {
  captured.confetti = props;
  return <div data-testid="confetti" />;
}

export function FloatingPointsStub(props: AnyProps) {
  captured.floatingPoints = props;
  return <div data-testid="floating-points" />;
}

export function AudioVisualizerStub(props: AnyProps) {
  captured.visualizer = props;
  return <div data-testid="visualizer" />;
}

export function RankEmblemStub(props: AnyProps) {
  return <span data-testid="rank-emblem">{`tier:${props.tier}`}</span>;
}
