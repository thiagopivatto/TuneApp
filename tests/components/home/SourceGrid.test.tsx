import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SourceGrid, { SourceThumb, sourceKey } from '../../../src/components/home/SourceGrid';
import { translations } from '../../../src/i18n/translations';
import type { Source } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';

const pt = translations.pt;

const items: Source[] = [
  { id: '1', type: 'artist', name: 'Banda', image: 'b.jpg' },
  { id: '2', type: 'playlist', name: 'Lista' },
  { id: '3', type: 'genre', name: 'Pop' },
  { id: '0', type: 'chart', name: 'Top', emoji: '🔝' },
  { id: 'mix', type: 'dna', name: 'Mix', emoji: '💜' },
  { id: '80', type: 'decade', name: 'Anos 80', emoji: '🕺' },
  { id: 'random', type: 'random', name: 'Surpresa', emoji: '🎲' },
];

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('SourceGrid', () => {
  it('sourceKey combina tipo e id', () => {
    expect(sourceKey(items[0])).toBe('artist:1');
  });

  it('mostra nome e subtitulo por tipo (decada e aleatorio nao tem subtitulo)', () => {
    renderWithProviders(<SourceGrid items={items} selected={null} onSelect={vi.fn()} />);
    const card = (name: string) => screen.getByRole('button', { name: new RegExp(name) });
    expect(card('Banda')).toHaveTextContent(pt.selectedArtist);
    expect(card('Lista')).toHaveTextContent(pt.selectedPlaylist);
    expect(card('Pop')).toHaveTextContent(pt.tabGenres);
    expect(card('Top')).toHaveTextContent(pt.topHitsDesc);
    expect(card('Mix')).toHaveTextContent(pt.tabMusicDna);
    expect(card('Anos 80')).toHaveTextContent(/^🕺Anos 80$/);
    expect(card('Surpresa')).toHaveTextContent(/^🎲Surpresa$/);
  });

  it('usa a imagem quando existe, senao o emoji ou a nota padrao', () => {
    renderWithProviders(
      <ul>
        <li data-testid="img">
          <SourceThumb source={items[0]} />
        </li>
        <li data-testid="emoji">
          <SourceThumb source={items[3]} size="lg" />
        </li>
        <li data-testid="note">
          <SourceThumb source={items[1]} />
        </li>
      </ul>
    );
    expect(screen.getByTestId('img').querySelector('img')).toHaveAttribute('src', 'b.jpg');
    expect(screen.getByTestId('emoji')).toHaveTextContent('🔝');
    expect(screen.getByTestId('emoji').firstElementChild?.className).toContain('w-14');
    expect(screen.getByTestId('note')).toHaveTextContent('♪');
  });

  it('marca a fonte selecionada e chama onSelect ao tocar', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderWithProviders(<SourceGrid items={items} selected={items[1]} onSelect={onSelect} />);
    expect(screen.getByRole('button', { name: /Lista/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Lista/ })).toHaveTextContent('✓');
    expect(screen.getByRole('button', { name: /Banda/ })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: /Banda/ }));
    expect(onSelect).toHaveBeenCalledWith(items[0]);
  });

  it('o botao i pede os detalhes da fonte', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SourceGrid items={items} selected={null} onSelect={vi.fn()} />);
    await user.click(screen.getAllByRole('button', { name: pt.sourceDetails })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
