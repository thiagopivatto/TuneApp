import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HomePulse from '../../../src/components/home/HomePulse';
import { translations } from '../../../src/i18n/translations';
import type { ActiveMatch } from '../../../src/services/social';
import { renderWithProviders } from '../../helpers/g8-render';
import { setAuth } from '../../helpers/g9-auth';

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

const m = vi.hoisted(() => ({
  findActiveMatch: vi.fn(),
}));

vi.mock('../../../src/services/social', () => ({
  findActiveMatch: m.findActiveMatch,
}));

const en = translations.en;

const match: ActiveMatch = {
  id: 'match-1',
  status: 'playing',
  code: 'ABCD',
  playlist: 'casual',
  region: 'SA',
  mode: 'classic',
};

beforeEach(() => {
  m.findActiveMatch.mockReset();
  m.findActiveMatch.mockResolvedValue(null);
});

describe('HomePulse', () => {
  it('nao busca partida para visitante ou sem ator', async () => {
    setAuth({ isGuest: true, actorKey: 'guest:1' });
    const { rerender } = renderWithProviders(<HomePulse onResume={() => undefined} />);
    expect(m.findActiveMatch).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    setAuth({ isGuest: false, actorKey: '' });
    rerender(<HomePulse onResume={() => undefined} />);
    expect(m.findActiveMatch).not.toHaveBeenCalled();
  });

  it('nao mostra o botao quando nao ha partida ativa', async () => {
    setAuth({ isGuest: false, actorKey: 'user:me' });
    renderWithProviders(<HomePulse onResume={() => undefined} />);
    await waitFor(() => expect(m.findActiveMatch).toHaveBeenCalledWith('user:me'));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('mostra o atalho e retoma a partida ao clicar', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    setAuth({ isGuest: false, actorKey: 'user:me' });
    m.findActiveMatch.mockResolvedValue(match);
    renderWithProviders(<HomePulse onResume={onResume} />);

    const button = await screen.findByRole('button', { name: new RegExp(en.socialResume) });
    expect(screen.getByText(en.socialResumeHint)).toBeInTheDocument();
    await user.click(button);
    expect(onResume).toHaveBeenCalledWith(match);
  });

  it('ignora o resultado se o efeito ja foi cancelado', async () => {
    let resolveMatch: (value: ActiveMatch | null) => void = () => undefined;
    m.findActiveMatch.mockImplementation(
      () =>
        new Promise<ActiveMatch | null>((resolve) => {
          resolveMatch = resolve;
        })
    );
    setAuth({ isGuest: false, actorKey: 'user:me' });
    const { unmount } = renderWithProviders(<HomePulse onResume={() => undefined} />);
    await waitFor(() => expect(m.findActiveMatch).toHaveBeenCalled());
    unmount();
    await act(async () => {
      resolveMatch(match);
    });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
