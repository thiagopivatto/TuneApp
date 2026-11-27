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
    ...overrides,
  };
}

function renderBoard(props: {
  playlist?: OnlineQueueType;
  isRanked?: boolean;
  players: OnlineMatchPlayer[];
  selfActorKey?: string;
  answeredActors?: string[];
  answering?: boolean;
}) {
  return render(
    <LanguageProvider>
      <OnlineScoreboard
        playlist={props.playlist ?? 'casual'}
        isRanked={props.isRanked ?? false}
        players={props.players}
        selfActorKey={props.selfActorKey ?? 'me'}
        answeredActors={props.answeredActors ?? []}
        answering={props.answering ?? false}
      />
    </LanguageProvider>
  );
}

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
    const blue = screen.getByText('Blue Team').parentElement!.parentElement!;
    const orange = screen.getByText('Orange Team').parentElement!.parentElement!;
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

  it('usa 4 colunas em telas maiores para 3 ou 4 jogadores', () => {
    const { container } = renderBoard({
      players: ['a', 'b', 'c', 'd'].map((k) => makePlayer({ actorKey: k, displayName: k })),
    });
    expect(container.firstElementChild).toHaveClass('sm:grid-cols-4');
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

  it('destaca o jogador local com estilo diferente dos demais', () => {
    renderBoard({
      players: [
        makePlayer({ actorKey: 'me', displayName: 'Eu' }),
        makePlayer({ actorKey: 'o', displayName: 'Outro' }),
      ],
      selfActorKey: 'me',
    });
    const mine = screen.getByText('Eu').closest('div[class*="rounded-xl"]')!;
    const other = screen.getByText('Outro').closest('div[class*="rounded-xl"]')!;
    expect(mine.className).toContain('bg-[#4ff4f915]');
    expect(other.className).toContain('bg-[#ffffff08]');
  });

  it('mostra o indicador de respondido somente para quem respondeu e durante a rodada', () => {
    const players = [
      makePlayer({ actorKey: 'me', displayName: 'Eu' }),
      makePlayer({ actorKey: 'o', displayName: 'Outro' }),
    ];
    const { unmount } = renderBoard({ players, answering: true, answeredActors: ['o'] });
    expect(screen.getAllByText('✓')).toHaveLength(1);
    expect(within(screen.getByText('Outro').closest('div[class*="rounded-xl"]') as HTMLElement).getByText('✓')).toBeInTheDocument();
    unmount();

    renderBoard({ players, answering: false, answeredActors: ['o'] });
    expect(screen.queryByText('✓')).not.toBeInTheDocument();
  });

  it('em partida casual mostra o avatar emoji; avatar com URL vira o emoji padrao', () => {
    renderBoard({
      players: [
        makePlayer({ actorKey: 'a', displayName: 'A', avatarUrl: '🎸' }),
        makePlayer({ actorKey: 'b', displayName: 'B', avatarUrl: 'https://img.test/a.png' }),
      ],
    });
    expect(screen.getByText('🎸')).toBeInTheDocument();
    expect(screen.getByText('🎧')).toBeInTheDocument();
  });

  it('em partida ranqueada mostra o emblema do tier no lugar do avatar', () => {
    const { container } = renderBoard({
      isRanked: true,
      playlist: 'duel_1v1',
      players: [
        makePlayer({ actorKey: 'a', displayName: 'A', tierBefore: 5, avatarUrl: '🎸' }),
        makePlayer({ actorKey: 'b', displayName: 'B', tierBefore: 22 }),
      ],
    });
    expect(screen.queryByText('🎸')).not.toBeInTheDocument();
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(2);
    expect(svgs[0].querySelector('linearGradient')).toHaveAttribute('id', 'rk-grad-5-xs');
    expect(svgs[1].querySelector('linearGradient')).toHaveAttribute('id', 'rk-grad-22-xs');
    expect(svgs[0]).toHaveAttribute('width', '24');
  });
});
