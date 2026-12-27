import { fireEvent, screen, within } from '@testing-library/react';
import StatsScreen from '../../../src/components/stats/StatsScreen';
import { computeStats } from '../../../src/game/stats';
import { useGameHistory } from '../../../src/hooks/useGameHistory';
import type { HistoryEntry, PlayerStats } from '../../../src/types/history';
import { makeEntry, makeStats, renderLang } from '../../helpers/s2-fixtures';
import { makeRating, setAuth } from '../../helpers/g9-auth';
import { fetchFriendsList } from '../../../src/services/profile';
import type { FriendEntry } from '../../../src/types/online';

vi.mock('../../../src/hooks/useGameHistory', () => ({ useGameHistory: vi.fn() }));
vi.mock('../../../src/game/stats', () => ({ computeStats: vi.fn() }));
vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});
vi.mock('../../../src/services/profile', () => ({ fetchFriendsList: vi.fn() }));

beforeEach(() => {
  // Visitante por padrao: o ranking entre amigos so existe para quem tem conta.
  setAuth({ isGuest: true, isAuthenticated: false, user: null });
  vi.mocked(fetchFriendsList).mockResolvedValue([]);
});

function friend(id: string, name: string, mmr: number | undefined, status: FriendEntry['status'] = 'accepted'): FriendEntry {
  return {
    friendshipId: `f-${id}`,
    status,
    mmr,
    profile: { id, displayName: name, username: name.toLowerCase() },
  } as unknown as FriendEntry;
}

const ENTRIES: HistoryEntry[] = [makeEntry({ id: 'a' }), makeEntry({ id: 'b' })];

function setup(stats: PlayerStats | null, opts: { entries?: HistoryEntry[]; loading?: boolean } = {}) {
  const entries = opts.entries ?? (stats ? ENTRIES : []);
  vi.mocked(useGameHistory).mockReturnValue({
    entries,
    loading: opts.loading ?? false,
    reload: vi.fn(async () => undefined),
  });
  if (stats) vi.mocked(computeStats).mockReturnValue(stats);
  return entries;
}

/** Valor (numero grande) do StatTile cujo rotulo e `label` (dentro de `scope`). */
function tileValue(label: string, scope: HTMLElement | Document = document): string | null {
  const labelEl = within(scope as HTMLElement)
    .getAllByText(label)
    .find((el) => el.className.includes('uppercase'));
  return labelEl?.previousElementSibling?.textContent ?? null;
}

const region = (name: string) => screen.getByRole('region', { name });

describe('StatsScreen', () => {
  describe('estados', () => {
    it('carregando sem partidas mostra o spinner e nao calcula nada', () => {
      setup(null, { loading: true });
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(screen.getByRole('status')).toHaveTextContent('Loading your stats...');
      expect(computeStats).not.toHaveBeenCalled();
    });

    it('sem partidas mostra o estado vazio', () => {
      setup(null);
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(screen.getByText('No stats yet')).toBeInTheDocument();
      expect(screen.getByText('Play a game to start filling this page.')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(computeStats).not.toHaveBeenCalled();
    });

    it('abre o historico e volta para as estatisticas', () => {
      setup(makeStats());
      const onBack = vi.fn();
      renderLang(<StatsScreen onBack={onBack} />);
      fireEvent.click(screen.getByRole('button', { name: 'History' }));
      expect(screen.getByRole('heading', { level: 1, name: 'Match history' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(screen.getByRole('heading', { level: 1, name: 'My stats' })).toBeInTheDocument();
      expect(onBack).not.toHaveBeenCalled();
    });

    it('com closeDetailToParent o voltar do historico sai da tela', () => {
      setup(makeStats());
      const onBack = vi.fn();
      renderLang(<StatsScreen onBack={onBack} initialEntryId="a" closeDetailToParent />);
      expect(screen.queryByRole('heading', { level: 1, name: 'Match history' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('cabecalho com titulo e voltar', () => {
      setup(null);
      const onBack = vi.fn();
      renderLang(<StatsScreen onBack={onBack} />);
      expect(screen.getByRole('heading', { level: 1, name: 'My stats' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('com partidas mesmo recarregando mostra os dados', () => {
      setup(makeStats(), { loading: true });
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(tileValue('Games')).toBe('12');
    });

    it('calcula as estatisticas uma vez por conjunto de partidas (memoizado)', () => {
      const entries = setup(makeStats());
      const { rerender } = renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(computeStats).toHaveBeenCalledTimes(1);
      expect(computeStats).toHaveBeenCalledWith(entries);
      rerender(<StatsScreen onBack={vi.fn()} />);
      expect(computeStats).toHaveBeenCalledTimes(1);
    });
  });

  describe('grade de numeros', () => {
    it('sem partidas no agregado a taxa de vitoria e 0%', () => {
      setup(makeStats({ games: 0, wins: 0 }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(tileValue('Win rate')).toBe('0%');
    });

    it('mostra os 11 numeros formatados', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(tileValue('Games')).toBe('12');
      expect(screen.getAllByText('Wins')[0].previousElementSibling).toHaveTextContent('5');
      expect(tileValue('Accuracy')).toBe('72%');
      expect(tileValue('Best score')).toBe('2,500');
      expect(tileValue('Average score')).toBe('833');
      expect(tileValue('Avg time per answer')).toBe('3.482s');
      expect(tileValue('Fastest answer')).toBe('0.812s');
      expect(tileValue('Best combo')).toBe('9');
      expect(tileValue('Day streak')).toBe('4');
      expect(tileValue('Time played')).toBe('1h 02m');
      expect(tileValue('Perfect games')).toBe('2');
    });

    it('tempos desconhecidos viram "-"', () => {
      setup(makeStats({ avgMs: null, fastestMs: null }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(tileValue('Avg time per answer')).toBe('-');
      expect(tileValue('Fastest answer')).toBe('-');
    });

    it('textos e numeros em portugues', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />, 'pt');
      expect(screen.getByRole('heading', { level: 1, name: 'Minhas estatísticas' })).toBeInTheDocument();
      expect(tileValue('Melhor pontuação')).toBe('2.500');
      expect(tileValue('Sequência de dias')).toBe('4');
    });
  });

  describe('grafico dos ultimos 7 dias', () => {
    it('resume os dados no aria-label e dimensiona as barras', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const chart = within(region('Last 7 days')).getByRole('img');
      expect(chart).toHaveAttribute(
        'aria-label',
        'Games in the last 7 days: Sat 0, Sun 2, Mon 1, Tue 4, Wed 0, Thu 3, Fri 2',
      );
      const bars = within(chart).getAllByTestId('day-bar') as HTMLElement[];
      expect(bars.map((b) => b.style.height)).toEqual(['0%', '50%', '25%', '100%', '0%', '75%', '50%']);
      // Legendas: contagem e dia da semana de cada barra.
      expect(chart.textContent).toBe('0Sat2Sun1Mon4Tue0Wed3Thu2Fri');
      // Hoje (ultima barra) tem destaque.
      expect(bars[6].className).toContain('bg-candy-yellow');
      expect(bars[0].className).toContain('bg-candy-blue');
    });

    it('semana sem partidas mostra tudo zerado sem quebrar', () => {
      const days = makeStats().last7Days.map((d) => ({ ...d, games: 0, score: 0, accuracy: 0 }));
      setup(makeStats({ last7Days: days }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const bars = within(region('Last 7 days')).getAllByTestId('day-bar') as HTMLElement[];
      expect(bars.map((b) => b.style.height)).toEqual(Array(7).fill('0%'));
    });

    it('dias da semana no idioma escolhido', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />, 'pt');
      const chart = within(region('Últimos 7 dias')).getByRole('img');
      expect(chart.getAttribute('aria-label')).toMatch(/^Partidas nos últimos 7 dias: sáb\.? 0, dom\.? 2, seg\.? 1/);
    });
  });

  describe('grafico de evolucao da pontuacao', () => {
    it('desenha a linha e os pontos na escala correta', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = region('Score evolution');
      const chart = within(section).getByRole('img');
      expect(chart).toHaveAttribute('aria-label', 'Score of the last 3 games: 500, 1,000, 750');
      expect(within(section).getByTestId('trend-line')).toHaveAttribute('points', '14,60 150,14 286,37');
      expect(within(section).getAllByTestId('trend-dot')).toHaveLength(3);
      // Legendas das pontas: primeira e ultima pontuacao.
      expect(section.textContent).toContain('500');
      expect(section.textContent).toContain('750');
    });

    it('com 1 partida so desenha o ponto (sem linha)', () => {
      setup(makeStats({ scoreTrend: [{ playedAt: 1, score: 300 }] }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = region('Score evolution');
      expect(within(section).queryByTestId('trend-line')).not.toBeInTheDocument();
      const dots = within(section).getAllByTestId('trend-dot');
      expect(dots).toHaveLength(1);
      expect(dots[0]).toHaveAttribute('cx', '150');
      expect(dots[0]).toHaveAttribute('cy', '14');
      expect(within(section).getByRole('img')).toHaveAttribute('aria-label', 'Score of the last 1 games: 300');
    });

    it('sem pontuacoes a secao nao aparece', () => {
      setup(makeStats({ scoreTrend: [] }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(screen.queryByRole('region', { name: 'Score evolution' })).not.toBeInTheDocument();
    });
  });

  describe('barras de aproveitamento', () => {
    it('por modo: rotulo traduzido, percentual arredondado e largura', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = region('Accuracy by mode');
      const classic = within(section).getByRole('img', { name: 'Classic: 80%' });
      const artist = within(section).getByRole('img', { name: 'Guess the Artist: 56%' });
      expect((within(classic).getByTestId('percent-fill') as HTMLElement).style.width).toBe('80%');
      expect((within(artist).getByTestId('percent-fill') as HTMLElement).style.width).toBe('56%');
      expect(within(section).getByText('8 games', { exact: false })).toBeInTheDocument();
      expect(within(section).getByText('80%')).toBeInTheDocument();
      expect(within(section).getByText('56%')).toBeInTheDocument();
    });

    it('por dificuldade', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = region('Accuracy by difficulty');
      expect(within(section).getByRole('img', { name: 'Hard: 72%' })).toBeInTheDocument();
      expect(within(section).getByText('12 games', { exact: false })).toBeInTheDocument();
    });

    it('chave desconhecida cai no proprio texto da chave e percentual e limitado a 100', () => {
      setup(
        makeStats({
          byMode: [{ key: 'weird', games: 1, accuracy: 140, avgScore: 1, bestScore: 1 }],
        }),
      );
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const bar = within(region('Accuracy by mode')).getByRole('img', { name: 'mode_weird: 100%' });
      expect((within(bar).getByTestId('percent-fill') as HTMLElement).style.width).toBe('100%');
    });

    it('por decada', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = region('Accuracy by decade');
      expect(within(section).getByRole('img', { name: '1980s: 70%' })).toBeInTheDocument();
      expect(within(section).getByRole('img', { name: '1990s: 90%' })).toBeInTheDocument();
      expect(within(section).getByText('20 plays', { exact: false })).toBeInTheDocument();
    });
  });

  describe('listas', () => {
    it('top artistas: ordem, vezes tocadas e aproveitamento', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const items = within(region('Top artists')).getAllByRole('listitem');
      expect(items).toHaveLength(2);
      expect(items[0]).toHaveTextContent('1Queen30 plays80%');
      expect(items[1]).toHaveTextContent('2ABBA10 plays50%');
    });

    it('artistas com melhor aproveitamento', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const items = within(region('Best accuracy by artist')).getAllByRole('listitem');
      expect(items).toHaveLength(1);
      expect(items[0]).toHaveTextContent('1Queen30 plays80%');
    });

    it('musicas que mais erra, com capa', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const [item] = within(region('Songs you miss most')).getAllByRole('listitem');
      expect(item).toHaveTextContent('1Hard SongSome Band4 misses');
      expect(item.querySelector('img')).toHaveAttribute('src', 'https://img/hard.jpg');
    });

    it('fontes mais jogadas (sem capa nem subtitulo)', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const items = within(region('Most played sources')).getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('1Queen6 games');
      expect(items[1]).toHaveTextContent('2Rock Classics3 games');
      expect(items[0].querySelector('img')).toBeNull();
    });
  });

  describe('bloco online', () => {
    it('mostra partidas, vitorias e melhor colocacao', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = region('Online');
      expect(tileValue('Online games', section)).toBe('3');
      expect(tileValue('Wins', section)).toBe('2');
      expect(tileValue('Best place', section)).toBe('#1');
    });

    it('sem colocacao mostra "-"', () => {
      setup(makeStats({ online: { games: 1, wins: 0, bestPlacement: null } }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(tileValue('Best place', region('Online'))).toBe('-');
    });

    it('sem partidas online o bloco nao aparece', () => {
      setup(makeStats({ online: { games: 0, wins: 0, bestPlacement: null } }));
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(screen.queryByRole('region', { name: 'Online' })).not.toBeInTheDocument();
    });
  });

  it('secoes sem dados nao aparecem', () => {
    setup(
      makeStats({
        byMode: [],
        byDifficulty: [],
        topArtists: [],
        bestArtists: [],
        hardestTracks: [],
        topSources: [],
        byDecade: [],
      }),
    );
    renderLang(<StatsScreen onBack={vi.fn()} />);
    for (const name of [
      'Accuracy by mode',
      'Accuracy by difficulty',
      'Top artists',
      'Best accuracy by artist',
      'Songs you miss most',
      'Most played sources',
      'Accuracy by decade',
    ]) {
      expect(screen.queryByRole('region', { name })).not.toBeInTheDocument();
    }
    // Os graficos principais continuam la.
    expect(region('Last 7 days')).toBeInTheDocument();
  });

  it('mostra o aproveitamento por tipo de partida', () => {
    setup(
      makeStats({
        byKind: [
          { key: 'solo', games: 6, accuracy: 80, avgScore: 900, bestScore: 2000 },
          { key: 'local_versus', games: 3, accuracy: 50, avgScore: 400, bestScore: 800 },
          { key: 'online', games: 3, accuracy: 70, avgScore: 700, bestScore: 1500 },
        ],
      }),
    );
    renderLang(<StatsScreen onBack={vi.fn()} />);
    const section = region('Where you play');
    expect(within(section).getByText('Solo')).toBeInTheDocument();
    expect(within(section).getByText('Versus')).toBeInTheDocument();
    expect(within(section).getByText('Online')).toBeInTheDocument();
  });
  describe('ranking entre amigos', () => {
    const logged = (extra: Parameters<typeof setAuth>[0] = {}) =>
      setAuth({
        isGuest: false,
        isAuthenticated: true,
        user: { id: 'me' } as never,
        displayName: 'Thiago',
        ...extra,
      });

    it('visitante nao ve o ranking nem consulta amigos', () => {
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      expect(screen.queryByRole('region', { name: 'Friend ranking' })).not.toBeInTheDocument();
      expect(fetchFriendsList).not.toHaveBeenCalled();
    });

    it('lista amigos e voce por MMR, ignorando pedidos pendentes', async () => {
      logged({
        ratings: {
          duel_1v1: makeRating('duel_1v1', { mmr: 900, tier: 3 }),
          doubles_2v2: makeRating('doubles_2v2', { mmr: 1500, tier: 3 }),
          arena_ffa: makeRating('arena_ffa', { mmr: 2000, tier: 1 }),
        },
      });
      vi.mocked(fetchFriendsList).mockResolvedValue([
        friend('a', 'Ana', 1200),
        friend('b', 'Bia', undefined),
        friend('c', 'Caio', 5000, 'pending_incoming'),
      ]);
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = await screen.findByRole('region', { name: 'Friend ranking' });
      await within(section).findByText('Ana');
      const rows = within(section).getAllByRole('listitem').map((li) => li.textContent);
      expect(rows).toEqual(['1Thiago (You)1500 MMR', '2Ana1200 MMR', '3Bia0 MMR']);
      expect(within(section).queryByText('Caio')).not.toBeInTheDocument();
    });

    it('sem amigos mostra a dica e so voce na lista', async () => {
      logged();
      setup(null);
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = await screen.findByRole('region', { name: 'Friend ranking' });
      expect(within(section).getByText('Add friends to compare your MMR.')).toBeInTheDocument();
      expect(within(section).getAllByRole('listitem')).toHaveLength(1);
    });

    it('erro ao buscar amigos mantem a lista so com voce', async () => {
      logged();
      vi.mocked(fetchFriendsList).mockRejectedValue(new Error('x'));
      setup(makeStats());
      renderLang(<StatsScreen onBack={vi.fn()} />);
      const section = await screen.findByRole('region', { name: 'Friend ranking' });
      expect(within(section).getAllByRole('listitem')).toHaveLength(1);
    });

    it('desmontar antes da resposta nao atualiza o estado', async () => {
      logged();
      let resolve!: (list: FriendEntry[]) => void;
      vi.mocked(fetchFriendsList).mockReturnValue(new Promise((r) => (resolve = r)));
      setup(makeStats());
      const view = renderLang(<StatsScreen onBack={vi.fn()} />);
      view.unmount();
      resolve([friend('a', 'Ana', 1)]);
      await Promise.resolve();
      expect(fetchFriendsList).toHaveBeenCalledWith('me');
    });
  });});
