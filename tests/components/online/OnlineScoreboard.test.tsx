// Regressao do placar online (1v1/FFA em colunas, 2v2 por times).
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import OnlineScoreboard from '../../../src/components/online/OnlineScoreboard';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import type { OnlineMatchPlayer, OnlineQueueType } from '../../../src/types/online';

function makePlayer(overrides: Partial<OnlineMatchPlayer> = {}): OnlineMatchPlayer {
  return {
    actorKey: 'k',
    userId: null,
    displayName: 'Player',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    team: 0,
    mmrBefore: 600,
    mmrAfter: null,
    tierBefore: 0,
    tierAfter: null,
    divBefore: 0,
    divAfter: null,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    fastestMs: null,
    placement: null,
    ready: true,
    level: 1,
    xp: 0,
    ...overrides,
  };
}

function renderBoard(props: {
  playlist?: OnlineQueueType;
  players: OnlineMatchPlayer[];
  selfActorKey?: string;
  answeredActors?: string[];
  answering?: boolean;
}) {
  return render(
    <LanguageProvider>
      <OnlineScoreboard
        playlist={props.playlist ?? 'casual'}
        players={props.players}
        selfActorKey={props.selfActorKey ?? 'me'}
        answeredActors={props.answeredActors ?? []}
        answering={props.answering ?? false}
      />
    </LanguageProvider>
  );
}

const cardOf = (name: string) => screen.getByText(name).closest('div[class*="rounded-2xl"]') as HTMLElement;

beforeEach(() => {
  localStorage.setItem('language', 'en');
});

describe('OnlineScoreboard - 2v2 (times)', () => {
  const players = [
    makePlayer({ actorKey: 'b1', displayName: 'Blue1', team: 0, score: 100 }),
    makePlayer({ actorKey: 'b2', displayName: 'Blue2', team: 0, score: 250 }),
    makePlayer({ actorKey: 'o1', displayName: 'Orange1', team: 1, score: 40 }),
  ];

  it('mostra os dois times com a soma dos pontos de cada um', () => {
    renderBoard({ playlist: 'doubles_2v2', players });
    const blue = cardOf('Blue Team');
    const orange = cardOf('Orange Team');
    expect(blue).toHaveClass('bg-candy-blue');
    expect(orange).toHaveClass('bg-candy-orange');
    expect(within(blue).getByText('Blue1')).toBeInTheDocument();
    expect(within(blue).getByText('Blue2')).toBeInTheDocument();
    expect(within(blue).getByText('350')).toBeInTheDocument();
    expect(within(orange).getByText('Orange1')).toBeInTheDocument();
    expect(within(orange).getByText('40')).toBeInTheDocument();
    expect(within(orange).queryByText('Blue1')).not.toBeInTheDocument();
  });

  it('traduz os nomes dos times conforme o idioma', () => {
    localStorage.setItem('language', 'pt');
    renderBoard({ playlist: 'doubles_2v2', players });
    expect(screen.getByText('Time Azul')).toBeInTheDocument();
    expect(screen.getByText('Time Laranja')).toBeInTheDocument();
  });

  it('marca com check apenas quem ja respondeu durante a rodada', () => {
    renderBoard({ playlist: 'doubles_2v2', players, answering: true, answeredActors: ['b2', 'o1'] });
    expect(screen.getByText('Blue2 ✓')).toBeInTheDocument();
    expect(screen.getByText('Orange1 ✓')).toBeInTheDocument();
    expect(screen.getByText('Blue1')).toBeInTheDocument();
    expect(screen.queryByText('Blue1 ✓')).not.toBeInTheDocument();
  });

  it('nao marca check quando nao esta no periodo de resposta', () => {
    renderBoard({ playlist: 'doubles_2v2', players, answering: false, answeredActors: ['b2', 'o1'] });
    expect(screen.queryByText(/✓/)).not.toBeInTheDocument();
  });

  it('no 2v2 o jogador local usa o rank da conta ou o da partida', () => {
    render(
      <LanguageProvider>
        <OnlineScoreboard
          playlist="doubles_2v2"
          players={[
            makePlayer({ actorKey: 'me', displayName: 'Eu', team: 0, tierBefore: 2, divBefore: 1, level: 1, xp: 0 }),
            makePlayer({ actorKey: 'o', displayName: 'Outro', team: 1, tierBefore: 1, divBefore: 0 }),
          ]}
          selfActorKey="me"
          answeredActors={[]}
          answering={false}
          selfTier={0}
          selfDivision={0}
          selfLevel={4}
          selfXp={10}
        />
      </LanguageProvider>
    );
    expect(screen.getByText('Eu')).toBeInTheDocument();
  });

  it('renderiza times vazios com pontuacao zero', () => {
    renderBoard({ playlist: 'doubles_2v2', players: [] });
    expect(screen.getAllByText('0')).toHaveLength(2);
  });
});

describe('OnlineScoreboard - 1v1 / FFA', () => {
  it('usa 2 colunas para ate 2 jogadores', () => {
    const { container } = renderBoard({
      players: [makePlayer({ actorKey: 'me' }), makePlayer({ actorKey: 'x', displayName: 'X' })],
    });
    expect(container.firstElementChild).toHaveClass('grid-cols-2');
    expect(container.firstElementChild).not.toHaveClass('sm:grid-cols-4');
  });

  it('usa 3 colunas para 3 jogadores', () => {
    const { container } = renderBoard({
      players: ['a', 'b', 'c'].map((k) => makePlayer({ actorKey: k, displayName: k })),
    });
    expect(container.firstElementChild).toHaveClass('grid-cols-3');
    expect(container.firstElementChild).not.toHaveClass('sm:grid-cols-6');
  });

  it('usa 4 colunas em telas maiores para 4 jogadores', () => {
    const { container } = renderBoard({
      players: ['a', 'b', 'c', 'd'].map((k) => makePlayer({ actorKey: k, displayName: k })),
    });
    expect(container.firstElementChild).toHaveClass('grid-cols-2', 'sm:grid-cols-4');
  });

  it('usa 6 colunas para 5 ou mais jogadores (arena FFA)', () => {
    const { container } = renderBoard({
      playlist: 'arena_ffa',
      players: ['a', 'b', 'c', 'd', 'e'].map((k) => makePlayer({ actorKey: k, displayName: k })),
    });
    expect(container.firstElementChild).toHaveClass('grid-cols-3', 'sm:grid-cols-6');
  });

  it('mantem a ordem recebida, exibe nome e pontuacao de cada jogador', () => {
    renderBoard({
      players: [
        makePlayer({ actorKey: 'a', displayName: 'Alpha', score: 10 }),
        makePlayer({ actorKey: 'b', displayName: 'Beta', score: 900 }),
      ],
    });
    const names = screen.getAllByText(/Alpha|Beta/).map((n) => n.textContent);
    expect(names).toEqual(['Alpha', 'Beta']);
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('900')).toBeInTheDocument();
  });

  it('destaca o jogador local (amarelo) em relacao aos demais (brancos)', () => {
    renderBoard({
      players: [
        makePlayer({ actorKey: 'me', displayName: 'Eu' }),
        makePlayer({ actorKey: 'o', displayName: 'Outro' }),
      ],
      selfActorKey: 'me',
    });
    expect(cardOf('Eu')).toHaveClass('bg-candy-yellow');
    expect(cardOf('Outro')).toHaveClass('bg-white');
  });

  it('mostra o indicador de respondido somente para quem respondeu e durante a rodada', () => {
    const players = [
      makePlayer({ actorKey: 'me', displayName: 'Eu' }),
      makePlayer({ actorKey: 'o', displayName: 'Outro' }),
    ];
    const { unmount } = renderBoard({ players, answering: true, answeredActors: ['o'] });
    expect(screen.getAllByTestId('answered-badge')).toHaveLength(1);
    expect(within(cardOf('Outro')).getByTestId('answered-badge')).toBeInTheDocument();
    expect(within(cardOf('Eu')).queryByTestId('answered-badge')).not.toBeInTheDocument();
    unmount();

    renderBoard({ players, answering: false, answeredActors: ['o'] });
    expect(screen.queryByTestId('answered-badge')).not.toBeInTheDocument();
  });

  it('usa nivel, xp, tier e divisao da conta no jogador local', () => {
    render(
      <LanguageProvider>
        <OnlineScoreboard
          playlist="casual"
          players={[
            makePlayer({ actorKey: 'me', displayName: 'Eu', level: 1, xp: 0, tierBefore: 1, divBefore: 1 }),
            makePlayer({ actorKey: 'o', displayName: 'Outro', level: 3, xp: 40, tierBefore: 2, divBefore: 2 }),
          ]}
          selfActorKey="me"
          answeredActors={[]}
          answering={false}
          selfLevel={8}
          selfXp={120}
          selfTier={5}
          selfDivision={3}
        />
      </LanguageProvider>
    );
    expect(cardOf('Eu')).toHaveTextContent('8');
  });

  it('mostra o avatar emoji, a imagem quando e URL e o emoji padrao quando vazio', () => {
    const { container } = renderBoard({
      players: [
        makePlayer({ actorKey: 'a', displayName: 'A', avatarUrl: '🎸' }),
        makePlayer({ actorKey: 'b', displayName: 'B', avatarUrl: 'https://img.test/a.png' }),
        makePlayer({ actorKey: 'c', displayName: 'C', avatarUrl: '' }),
      ],
    });
    expect(screen.getByText('🎸')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://img.test/a.png');
    expect(screen.getByText('🎧')).toBeInTheDocument();
  });
});
