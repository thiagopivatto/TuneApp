import { fireEvent, screen, within } from '@testing-library/react';
import MatchDetail from '../../../src/components/history/MatchDetail';
import { timeUsedPercent } from '../../../src/components/history/RoundRow';
import { makeEntry, makeRound, renderLang } from '../../helpers/s2-fixtures';

/** Valor (numero grande) de um StatTile a partir do rotulo. */
function tileValue(label: string): string | null {
  const labelEl = screen.getAllByText(label).find((el) => el.className.includes('uppercase'));
  return labelEl?.previousElementSibling?.textContent ?? null;
}

function rowsOf(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('ol > li'));
}

describe('MatchDetail', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 27, 18, 0));
  });

  it('mostra cabecalho com fonte, tipo, modo, dificuldade, data e voltar', () => {
    const onBack = vi.fn();
    renderLang(<MatchDetail entry={makeEntry({ kind: 'local_versus', opponents: ['Bob'] })} onBack={onBack} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Queen' })).toBeInTheDocument();
    expect(screen.getByText('Versus')).toBeInTheDocument();
    expect(screen.getByText('Classic')).toBeInTheDocument();
    expect(screen.getByText('Medium')).toBeInTheDocument();
    expect(screen.getByText(/^Today, 0?3:30.PM$/)).toBeInTheDocument();
    expect(screen.getByText('vs Bob')).toBeInTheDocument();
    expect(document.querySelector('img[src="https://img/queen.jpg"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('sem imagem usa emoji da fonte e sem adversarios nao mostra "vs"', () => {
    renderLang(<MatchDetail entry={makeEntry({ sourceImage: undefined, sourceType: 'genre' })} onBack={vi.fn()} />);
    expect(screen.getByText('🎸')).toBeInTheDocument();
    expect(screen.queryByText(/^vs /)).not.toBeInTheDocument();
  });

  it('grade de numeros: pontos, acertos, precisao, tempo medio, mais rapido e combo', () => {
    renderLang(<MatchDetail entry={makeEntry()} onBack={vi.fn()} />);
    expect(tileValue('Points')).toBe('1,250');
    expect(tileValue('Correct')).toBe('3/4');
    expect(tileValue('Accuracy')).toBe('75%');
    expect(tileValue('Avg time')).toBe('3.482s');
    expect(tileValue('Fastest')).toBe('1.500s');
    expect(tileValue('Best combo')).toBe('3');
  });

  it('arredonda a precisao e mostra "-" sem tempos', () => {
    renderLang(<MatchDetail entry={makeEntry({ accuracy: 66.67, avgMs: null, fastestMs: null })} onBack={vi.fn()} />);
    expect(tileValue('Accuracy')).toBe('67%');
    expect(tileValue('Avg time')).toBe('-');
    expect(tileValue('Fastest')).toBe('-');
  });

  it('formata numeros e textos em portugues', () => {
    renderLang(<MatchDetail entry={makeEntry({ result: 'win' })} onBack={vi.fn()} />, 'pt');
    expect(tileValue('Pontos')).toBe('1.250');
    expect(screen.getByText('Hoje, 15:30')).toBeInTheDocument();
    expect(screen.getByText(/Vitória/)).toBeInTheDocument();
    expect(screen.getByText('Clássico')).toBeInTheDocument();
    expect(screen.getByText('Somente erros')).toBeInTheDocument();
  });

  it('mostra selos de resultado, MMR e colocacao nas partidas online', () => {
    const online = { matchId: 'm', playlist: 'p', isRanked: true, placement: 2, mmrBefore: 1000, mmrAfter: 1025, tierAfter: 3 };
    renderLang(
      <MatchDetail entry={makeEntry({ kind: 'online', result: 'loss', online, opponents: ['A', 'B'] })} onBack={vi.fn()} />,
    );
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText(/Defeat/)).toBeInTheDocument();
    expect(screen.getByText('+25 MMR')).toBeInTheDocument();
    expect(screen.getByText('Place #2')).toBeInTheDocument();
    expect(screen.getByText('vs A, B')).toBeInTheDocument();
  });

  describe('lista de musicas', () => {
    const rounds = [
      makeRound({ index: 0, trackId: 'a', title: 'Song A', artist: 'Queen', album: 'A Night', year: 1975 }),
      makeRound({
        index: 1,
        trackId: 'b',
        title: 'Song B',
        artist: 'ABBA',
        album: 'Arrival',
        year: undefined,
        kind: 'artist',
        correctAnswer: 'ABBA Band',
        answer: 'Wrong Band',
        correct: false,
        elapsedMs: 5000,
        points: 0,
        multiplier: 1,
      }),
      makeRound({
        index: 2,
        trackId: 'c',
        title: 'Song C',
        cover: '',
        kind: 'artist',
        correctAnswer: 'Third Band',
        answer: null,
        correct: false,
        timedOut: true,
        elapsedMs: 10000,
        limitMs: 10000,
        points: -100,
        multiplier: 1,
      }),
      makeRound({ index: 3, trackId: 'd', title: 'Song D', multiplier: 2, points: 1700, elapsedMs: 1000 }),
      makeRound({ index: 4, trackId: 'e', title: 'Song E', multiplier: 1.5, points: 1275 }),
    ];

    it('na ordem em que tocaram, com capa, artista, album e ano', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />);
      const rows = rowsOf(container);
      expect(rows).toHaveLength(5);
      expect(rows.map((r) => within(r).getByText(/^Song [A-E]$/).textContent)).toEqual([
        'Song A',
        'Song B',
        'Song C',
        'Song D',
        'Song E',
      ]);
      expect(within(rows[0]).getByText('Queen · A Night · 1975')).toBeInTheDocument();
      expect(within(rows[1]).getByText('ABBA · Arrival')).toBeInTheDocument();
      expect(rows[0].querySelector('img')).toHaveAttribute('src', 'https://img/cover1.jpg');
      // Sem capa: emoji no lugar.
      expect(rows[2].querySelector('img')).toBeNull();
      expect(within(rows[2]).getByText('🎵')).toBeInTheDocument();
    });

    it('selos de acertou, errou e tempo esgotado', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />);
      const rows = rowsOf(container);
      expect(within(rows[0]).getByText('Correct')).toBeInTheDocument();
      expect(within(rows[1]).getByText('Wrong')).toBeInTheDocument();
      expect(within(rows[2]).getByText("Time's up")).toBeInTheDocument();
    });

    it('mostra sua resposta x resposta certa so quando errou', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />);
      const rows = rowsOf(container);
      expect(within(rows[0]).queryByText('Your answer')).not.toBeInTheDocument();
      expect(within(rows[1]).getByText('Wrong Band')).toBeInTheDocument();
      expect(within(rows[1]).getByText('ABBA Band')).toBeInTheDocument();
      expect(within(rows[1]).getByText('Your answer')).toBeInTheDocument();
      expect(within(rows[1]).getByText('Right answer')).toBeInTheDocument();
      expect(within(rows[2]).getByText('No answer')).toBeInTheDocument();
      expect(within(rows[2]).getByText('Third Band')).toBeInTheDocument();
    });

    it('tempo gasto com barra proporcional ao limite', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />);
      const rows = rowsOf(container);
      expect(within(rows[0]).getByText('3.200s of 10s')).toBeInTheDocument();
      expect(within(rows[1]).getByText('5.000s of 10s')).toBeInTheDocument();
      expect(within(rows[2]).getByText('10.000s of 10s')).toBeInTheDocument();
      const widths = rows.map((r) => (within(r).getByTestId('time-bar') as HTMLElement).style.width);
      expect(widths).toEqual(['32%', '50%', '100%', '10%', '32%']);
    });

    it('pontos com sinal e multiplicador so quando maior que 1', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />);
      const rows = rowsOf(container);
      expect(within(rows[0]).getByText('+850')).toBeInTheDocument();
      expect(within(rows[1]).getByText('0')).toBeInTheDocument();
      expect(within(rows[2]).getByText('-100')).toBeInTheDocument();
      expect(within(rows[3]).getByText('+1700')).toBeInTheDocument();
      expect(within(rows[0]).queryByText(/^x/)).not.toBeInTheDocument();
      expect(within(rows[3]).getByText('x2')).toBeInTheDocument();
      expect(within(rows[4]).getByText('x1.5')).toBeInTheDocument();
    });

    it('multiplicador usa a virgula decimal em portugues', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />, 'pt');
      expect(within(rowsOf(container)[4]).getByText('x1,5')).toBeInTheDocument();
      expect(within(rowsOf(container)[1]).getByText('5.000s de 10s')).toBeInTheDocument();
    });

    it('filtro "Somente erros" alterna entre tudo e so os erros', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds })} onBack={vi.fn()} />);
      const toggle = screen.getByRole('button', { name: 'Only mistakes' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      const rows = rowsOf(container);
      expect(rows).toHaveLength(2);
      expect(within(rows[0]).getByText('Song B')).toBeInTheDocument();
      expect(within(rows[1]).getByText('Song C')).toBeInTheDocument();

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(rowsOf(container)).toHaveLength(5);
    });

    it('sem erros, o filtro mostra o estado vazio', () => {
      const { container } = renderLang(<MatchDetail entry={makeEntry({ rounds: [rounds[0], rounds[3]] })} onBack={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Only mistakes' }));
      expect(rowsOf(container)).toHaveLength(0);
      expect(screen.getByText('No mistakes here!')).toBeInTheDocument();
      expect(screen.getByText('Every song was a hit.')).toBeInTheDocument();
    });
  });

  describe('respostas dos outros jogadores', () => {
    it('lista nome, resposta, selo, tempo e pontos de cada um', () => {
      const round = makeRound({
        others: [
          { name: 'Bob', answer: 'Song One', correct: true, elapsedMs: 2500, points: 700 },
          { name: 'Cid', answer: 'Nope', correct: false, elapsedMs: 4000, points: 0 },
          { name: 'Dani', answer: null, correct: false, elapsedMs: 10000, points: -100 },
        ],
      });
      renderLang(<MatchDetail entry={makeEntry({ rounds: [round] })} onBack={vi.fn()} />);

      expect(screen.getByText('Other players')).toBeInTheDocument();
      const list = screen.getByText('Other players').nextElementSibling as HTMLElement;
      const items = within(list).getAllByRole('listitem');
      expect(items).toHaveLength(3);
      expect(within(items[0]).getByText('Bob')).toBeInTheDocument();
      expect(within(items[0]).getByText('Song One')).toBeInTheDocument();
      expect(within(items[0]).getByText('Correct')).toBeInTheDocument();
      expect(within(items[0]).getByText('2.500s')).toBeInTheDocument();
      expect(within(items[0]).getByText('+700')).toBeInTheDocument();
      expect(within(items[1]).getByText('Wrong')).toBeInTheDocument();
      expect(within(items[1]).getByText('0')).toBeInTheDocument();
      expect(within(items[2]).getByText('No answer')).toBeInTheDocument();
      expect(within(items[2]).getByText('-100')).toBeInTheDocument();
    });

    it('nao mostra o bloco quando nao ha outros jogadores', () => {
      renderLang(
        <MatchDetail
          entry={makeEntry({ rounds: [makeRound({ others: [] }), makeRound({ index: 1, trackId: 'z' })] })}
          onBack={vi.fn()}
        />,
      );
      expect(screen.queryByText('Other players')).not.toBeInTheDocument();
    });
  });

  describe('timeUsedPercent', () => {
    it('proporcao do limite, limitada a 0..100 e segura com limite invalido', () => {
      expect(timeUsedPercent(3200, 10000)).toBe(32);
      expect(timeUsedPercent(15000, 10000)).toBe(100);
      expect(timeUsedPercent(-500, 10000)).toBe(0);
      expect(timeUsedPercent(500, 0)).toBe(0);
    });
  });
});
