import { fireEvent, screen, within } from '@testing-library/react';
import HistoryScreen from '../../../src/components/history/HistoryScreen';
import { useGameHistory } from '../../../src/hooks/useGameHistory';
import type { HistoryEntry } from '../../../src/types/history';
import { makeEntry, makeRound, renderLang } from '../../helpers/s2-fixtures';

vi.mock('../../../src/hooks/useGameHistory', () => ({ useGameHistory: vi.fn() }));

function mockHistory(entries: HistoryEntry[], loading = false) {
  vi.mocked(useGameHistory).mockReturnValue({ entries, loading, reload: vi.fn(async () => undefined) });
}

const NOW = new Date(2026, 10, 27, 18, 0);

describe('HistoryScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  describe('estados', () => {
    it('carregando sem partidas mostra o spinner e a mensagem', () => {
      mockHistory([], true);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByRole('status')).toHaveTextContent('Loading your matches...');
      expect(screen.queryByText('No matches yet')).not.toBeInTheDocument();
    });

    it('carregando com partidas ja mostra a lista', () => {
      mockHistory([makeEntry()], true);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Queen/ })).toBeInTheDocument();
    });

    it('sem partidas mostra o estado vazio', () => {
      mockHistory([]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByText('No matches yet')).toBeInTheDocument();
      expect(screen.getByText('Play a game and it will show up here.')).toBeInTheDocument();
    });

    it('cabecalho com titulo e botao voltar', () => {
      mockHistory([]);
      const onBack = vi.fn();
      renderLang(<HistoryScreen onBack={onBack} />);
      expect(screen.getByRole('heading', { level: 1, name: 'Match history' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('textos em portugues', () => {
      mockHistory([]);
      renderLang(<HistoryScreen onBack={vi.fn()} />, 'pt');
      expect(screen.getByRole('heading', { level: 1, name: 'Histórico de partidas' })).toBeInTheDocument();
      expect(screen.getByText('Nenhuma partida ainda')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Todas' })).toBeInTheDocument();
    });
  });

  describe('lista de partidas', () => {
    it('cada partida e um botao com fonte, modo, dificuldade, data, pontos, acertos e precisao', () => {
      mockHistory([makeEntry()]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      const card = screen.getByRole('button', { name: /Queen/ });
      expect(within(card).getByText('Queen')).toBeInTheDocument();
      expect(within(card).getByText('Classic')).toBeInTheDocument();
      expect(within(card).getByText('Medium')).toBeInTheDocument();
      expect(within(card).getByText(/^Today, 0?3:30.PM$/)).toBeInTheDocument();
      expect(within(card).getByText('1,250')).toBeInTheDocument();
      expect(within(card).getByText('3/4 correct')).toBeInTheDocument();
      expect(within(card).getByText('75%')).toBeInTheDocument();
      expect(card.querySelector('img')).toHaveAttribute('src', 'https://img/queen.jpg');
    });

    it('sem imagem mostra o emoji do tipo de fonte', () => {
      mockHistory([makeEntry({ sourceImage: undefined, sourceType: 'playlist' })]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByText('🎧')).toBeInTheDocument();
    });

    it('mantem a ordem recebida (mais recentes primeiro)', () => {
      mockHistory([
        makeEntry({ id: 'new', sourceName: 'Newest' }),
        makeEntry({ id: 'old', sourceName: 'Oldest' }),
      ]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      const cards = screen.getAllByRole('button', { name: /Newest|Oldest/ });
      expect(cards).toHaveLength(2);
      expect(cards[0]).toHaveTextContent('Newest');
      expect(cards[1]).toHaveTextContent('Oldest');
    });

    it('data: hoje, ontem e antiga', () => {
      mockHistory([
        makeEntry({ id: 'a', sourceName: 'A', playedAt: new Date(2026, 10, 27, 9, 5).getTime() }),
        makeEntry({ id: 'b', sourceName: 'B', playedAt: new Date(2026, 10, 26, 21, 0).getTime() }),
        makeEntry({ id: 'c', sourceName: 'C', playedAt: new Date(2026, 9, 3, 12, 0).getTime() }),
      ]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByText(/^Today, 0?9:05.AM$/)).toBeInTheDocument();
      expect(screen.getByText(/^Yesterday, 0?9:00.PM$/)).toBeInTheDocument();
      expect(screen.getByText('Oct 3, 2026')).toBeInTheDocument();
    });

    it('selo de resultado: vitoria, derrota e empate (versus)', () => {
      mockHistory([
        makeEntry({ id: 'w', kind: 'local_versus', result: 'win', opponents: ['Bob'] }),
        makeEntry({ id: 'l', kind: 'local_versus', result: 'loss', opponents: ['Bob'] }),
        makeEntry({ id: 'd', kind: 'local_versus', result: 'draw', opponents: ['Bob'] }),
      ]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByText(/Victory/)).toBeInTheDocument();
      expect(screen.getByText(/Defeat/)).toBeInTheDocument();
      expect(screen.getByText(/Draw/)).toBeInTheDocument();
      expect(screen.getAllByText('vs Bob')).toHaveLength(3);
    });

    it('partida solo nao tem selo de resultado', () => {
      mockHistory([makeEntry({ result: null })]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.queryByText(/Victory|Defeat|Draw|MMR/)).not.toBeInTheDocument();
    });

    it('online ranqueada mostra variacao de MMR com sinal (positiva e negativa)', () => {
      const online = { matchId: 'm', playlist: 'p', isRanked: true, placement: null, mmrBefore: 1000, mmrAfter: 1025, tierAfter: 3 };
      mockHistory([
        makeEntry({ id: 'up', kind: 'online', result: 'win', opponents: ['Bob', 'Cid'], online }),
        makeEntry({ id: 'down', kind: 'online', result: 'loss', online: { ...online, mmrAfter: 982 } }),
        makeEntry({ id: 'flat', kind: 'online', result: 'draw', online: { ...online, mmrAfter: 1000 } }),
      ]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByText('+25 MMR')).toBeInTheDocument();
      expect(screen.getByText('-18 MMR')).toBeInTheDocument();
      expect(screen.getByText('0 MMR')).toBeInTheDocument();
      expect(screen.getByText('vs Bob, Cid')).toBeInTheDocument();
    });

    it('online sem MMR (casual ou sem dados) nao mostra variacao, mas mostra colocacao', () => {
      const casual = { matchId: 'm', playlist: 'casual', isRanked: false, placement: 2, mmrBefore: null, mmrAfter: null, tierAfter: null };
      mockHistory([
        makeEntry({ id: 'casual', kind: 'online', result: null, online: casual }),
        makeEntry({ id: 'nodata', kind: 'online', result: 'win', online: { ...casual, isRanked: true, placement: null } }),
      ]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.queryByText(/MMR/)).not.toBeInTheDocument();
      expect(screen.getByText('Place #2')).toBeInTheDocument();
    });
  });

  describe('filtros', () => {
    const entries = [
      makeEntry({ id: 's', sourceName: 'SoloGame', kind: 'solo' }),
      makeEntry({ id: 'v', sourceName: 'VersusGame', kind: 'local_versus', result: 'win', opponents: ['Bob'] }),
      makeEntry({ id: 'o', sourceName: 'OnlineGame', kind: 'online', result: 'loss' }),
    ];

    it('Todas e o padrao e lista tudo', () => {
      mockHistory(entries);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: /SoloGame/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /VersusGame/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /OnlineGame/ })).toBeInTheDocument();
    });

    it.each([
      ['Solo', 'SoloGame', ['VersusGame', 'OnlineGame']],
      ['Versus', 'VersusGame', ['SoloGame', 'OnlineGame']],
      ['Online', 'OnlineGame', ['SoloGame', 'VersusGame']],
    ])('filtro %s mostra so %s', (label, shown, hidden) => {
      mockHistory(entries);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      const group = screen.getByRole('group', { name: 'Filter matches' });
      fireEvent.click(within(group).getByRole('button', { name: label }));
      expect(within(group).getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
      expect(within(group).getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: new RegExp(shown) })).toBeInTheDocument();
      for (const name of hidden) expect(screen.queryByRole('button', { name: new RegExp(name) })).not.toBeInTheDocument();

      fireEvent.click(within(group).getByRole('button', { name: 'All' }));
      expect(screen.getByRole('button', { name: /SoloGame/ })).toBeInTheDocument();
    });

    it('filtro sem resultados mostra mensagem propria e some ao voltar para Todas', () => {
      mockHistory([entries[0]]);
      renderLang(<HistoryScreen onBack={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Online' }));
      expect(screen.getByText('No matches here')).toBeInTheDocument();
      expect(screen.getByText('Try another filter.')).toBeInTheDocument();
      expect(screen.queryByText('No matches yet')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'All' }));
      expect(screen.queryByText('No matches here')).not.toBeInTheDocument();
    });
  });

  describe('detalhe', () => {
    const entries = [
      makeEntry({
        id: 'a',
        sourceName: 'Queen',
        rounds: [makeRound({ title: 'Bohemian Rhapsody' })],
      }),
      makeEntry({ id: 'b', sourceName: 'ABBA', rounds: [makeRound({ title: 'Waterloo' })] }),
    ];

    it('tocar no cartao abre o detalhe e voltar retorna a lista (com filtro preservado)', () => {
      mockHistory(entries);
      const onBack = vi.fn();
      renderLang(<HistoryScreen onBack={onBack} />);
      fireEvent.click(screen.getByRole('button', { name: 'Solo' }));
      fireEvent.click(screen.getByRole('button', { name: /ABBA/ }));

      expect(screen.getByRole('heading', { level: 1, name: 'ABBA' })).toBeInTheDocument();
      expect(screen.getByText('Waterloo')).toBeInTheDocument();
      expect(screen.queryByText('Match history')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(onBack).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { level: 1, name: 'Match history' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Solo' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('initialEntryId existente abre direto o detalhe dessa partida', () => {
      mockHistory(entries);
      const onBack = vi.fn();
      renderLang(<HistoryScreen onBack={onBack} initialEntryId="a" />);
      expect(screen.getByRole('heading', { level: 1, name: 'Queen' })).toBeInTheDocument();
      expect(screen.getByText('Bohemian Rhapsody')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(screen.getByRole('heading', { level: 1, name: 'Match history' })).toBeInTheDocument();
    });

    it('closeDetailToParent faz o voltar do detalhe sair da tela', () => {
      mockHistory(entries);
      const onBack = vi.fn();
      renderLang(<HistoryScreen onBack={onBack} initialEntryId="a" closeDetailToParent />);
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('embedded esconde o titulo duplicado da lista', () => {
      mockHistory(entries);
      renderLang(<HistoryScreen onBack={vi.fn()} embedded />);
      expect(screen.queryByRole('heading', { name: 'Match history' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
    });

    it('initialEntryId inexistente (ou nulo) mostra a lista normalmente', () => {
      mockHistory(entries);
      const { unmount } = renderLang(<HistoryScreen onBack={vi.fn()} initialEntryId="nope" />);
      expect(screen.getByRole('heading', { level: 1, name: 'Match history' })).toBeInTheDocument();
      unmount();

      renderLang(<HistoryScreen onBack={vi.fn()} initialEntryId={null} />);
      expect(screen.getByRole('heading', { level: 1, name: 'Match history' })).toBeInTheDocument();
    });
  });
});
