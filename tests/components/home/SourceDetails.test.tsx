import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SourceDetails from '../../../src/components/home/SourceDetails';
import { translations } from '../../../src/i18n/translations';
import type { Source } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';
import { defer, musicMock, resetMusicMock } from '../../helpers/s4-music';
import type { LoadedSource } from '../../../src/services/music';

vi.mock('../../../src/services/music', async () => (await import('../../helpers/s4-music')).mockMusicModule());

const pt = translations.pt;
const SOURCE: Source = { id: 'rock', type: 'genre', name: 'Rock', emoji: '🤘' };

const loaded = (titles: string[]): LoadedSource => ({
  tracks: titles.map((title, index) => ({
    id: `t${index}`,
    title,
    preview: 'p.mp3',
    artist: { id: 'a1', name: 'Artista' },
    album: { id: 'al1', title: 'Album', cover: 'c.jpg' },
    rank: index + 1,
  })),
  label: SOURCE.name,
});

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
});

describe('SourceDetails', () => {
  it('mostra o carregamento e depois o nome, o tempo e as faixas', async () => {
    const pending = defer<LoadedSource>();
    musicMock.getTracksForSource.mockReturnValueOnce(pending.promise);
    renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: pt.sourceDetails })).toBeInTheDocument();
    expect(screen.getByText('Rock')).toBeInTheDocument();
    expect(screen.getByText(/genre · 10s · 0 faixas/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(pt.loading);
    await act(async () => {
      pending.resolve(loaded(['Bohemian Rhapsody', 'Smells Like Teen Spirit']));
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText(/genre · 10s · 2 faixas/)).toBeInTheDocument();
    expect(screen.getByText('Bohemian Rhapsody')).toBeInTheDocument();
    expect(screen.getByText('Smells Like Teen Spirit')).toBeInTheDocument();
    expect(musicMock.getTracksForSource).toHaveBeenCalledWith(SOURCE, 'classic');
  });

  it('sem faixas mostra a mensagem vazia', async () => {
    musicMock.getTracksForSource.mockResolvedValueOnce(loaded([]));
    renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={vi.fn()} />);
    expect(await screen.findByText(pt.sourceDetailsEmpty)).toBeInTheDocument();
    expect(screen.getByText(/0 faixas/)).toBeInTheDocument();
  });

  it('erro na carga trata como lista vazia', async () => {
    musicMock.getTracksForSource.mockRejectedValueOnce(new Error('falhou'));
    renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={vi.fn()} />);
    expect(await screen.findByText(pt.sourceDetailsEmpty)).toBeInTheDocument();
  });

  it('fecha pelo botao do modal', async () => {
    const onClose = vi.fn();
    renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={onClose} />);
    await screen.findByText('Faixa 1');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('desmontar ignora a resposta que chega depois', async () => {
    const pending = defer<LoadedSource>();
    musicMock.getTracksForSource.mockReturnValueOnce(pending.promise);
    const { unmount } = renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={vi.fn()} />);
    unmount();
    await act(async () => {
      pending.resolve(loaded(['Tarde']));
    });
    expect(screen.queryByText('Tarde')).toBeNull();
  });

  it('desmontar ignora o erro que chega depois', async () => {
    const pending = defer<LoadedSource>();
    musicMock.getTracksForSource.mockReturnValueOnce(pending.promise);
    const { unmount } = renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={vi.fn()} />);
    unmount();
    await act(async () => {
      pending.reject(new Error('tarde'));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('trocar a fonte recarrega as faixas', async () => {
    const other: Source = { id: 'pop', type: 'genre', name: 'Pop', emoji: '🎤' };
    musicMock.getTracksForSource
      .mockResolvedValueOnce(loaded(['Rock Song']))
      .mockResolvedValueOnce(loaded(['Pop Song']));
    const { rerender } = renderWithProviders(<SourceDetails source={SOURCE} mode="classic" onClose={vi.fn()} />);
    expect(await screen.findByText('Rock Song')).toBeInTheDocument();
    rerender(<SourceDetails source={other} mode="complete" onClose={vi.fn()} />);
    expect(await screen.findByText('Pop Song')).toBeInTheDocument();
    expect(screen.getByText(/genre · 22s · 1 faixas/)).toBeInTheDocument();
    expect(musicMock.getTracksForSource).toHaveBeenLastCalledWith(other, 'complete');
  });
});
