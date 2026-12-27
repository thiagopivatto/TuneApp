import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminScreen from '../../../src/components/admin/AdminScreen';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';

const m = vi.hoisted(() => ({
  loadAdminDesk: vi.fn(),
  renamePlayer: vi.fn(),
  setPlayerBanned: vi.fn(),
}));

vi.mock('../../../src/services/admin', () => ({
  loadAdminDesk: m.loadAdminDesk,
  renamePlayer: m.renamePlayer,
  setPlayerBanned: m.setPlayerBanned,
}));

const en = translations.en;

const desk = {
  players: [
    { id: 'u1', username: 'ana', displayName: 'Ana', banned: false },
    { id: 'u2', username: 'bia', displayName: 'Bia', banned: true },
  ],
  rooms: [{ id: 'm1', code: 'ABCD', status: 'lobby', playlist: 'casual' }],
  notices: [{ id: 'n1', kind: 'room_invite', status: 'pending' }],
};

beforeEach(() => {
  m.loadAdminDesk.mockReset();
  m.renamePlayer.mockReset();
  m.setPlayerBanned.mockReset();
  m.loadAdminDesk.mockResolvedValue(desk);
  m.renamePlayer.mockResolvedValue(undefined);
  m.setPlayerBanned.mockResolvedValue(undefined);
});

describe('AdminScreen', () => {
  it('mostra listas vazias enquanto carrega e quando a mesa falha', async () => {
    m.loadAdminDesk.mockRejectedValue(new Error('falhou'));
    renderWithProviders(<AdminScreen onClose={() => undefined} />);

    expect(screen.getByRole('heading', { name: en.adminTitle })).toBeInTheDocument();
    await waitFor(() => expect(m.loadAdminDesk).toHaveBeenCalled());
    expect(screen.getAllByText(en.adminEmpty)).toHaveLength(3);
  });

  it('lista jogadores, salas e avisos e permite voltar', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<AdminScreen onClose={onClose} />);

    await waitFor(() => expect(screen.getByText('@ana')).toBeInTheDocument());
    expect(screen.getByText('@bia')).toBeInTheDocument();
    expect(screen.getByText('ABCD · lobby · casual')).toBeInTheDocument();
    expect(screen.getByText('room_invite · pending')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.adminBan })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.adminUnban })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: en.adminBack }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renomeia, bane e libera um jogador', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminScreen onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByDisplayValue('Ana')).toBeInTheDocument());

    const inputs = screen.getAllByLabelText(en.adminRename);
    await user.clear(inputs[0]);
    await user.type(inputs[0], 'Anita');
    await user.click(screen.getAllByRole('button', { name: en.adminRename })[0]);
    await waitFor(() => expect(m.renamePlayer).toHaveBeenCalledWith('u1', 'Anita'));

    await user.click(screen.getByRole('button', { name: en.adminBan }));
    await waitFor(() => expect(m.setPlayerBanned).toHaveBeenCalledWith('u1', true));

    await user.click(screen.getByRole('button', { name: en.adminUnban }));
    await waitFor(() => expect(m.setPlayerBanned).toHaveBeenCalledWith('u2', false));
    expect(m.loadAdminDesk.mock.calls.length).toBeGreaterThan(1);
  });

  it('mostra vazio quando a mesa nao tem jogadores, salas nem avisos', async () => {
    m.loadAdminDesk.mockResolvedValue({ players: [], rooms: [], notices: [] });
    renderWithProviders(<AdminScreen onClose={() => undefined} />);
    await waitFor(() => expect(m.loadAdminDesk).toHaveBeenCalled());
    expect(screen.getAllByText(en.adminEmpty)).toHaveLength(3);
  });

  it('usa nome vazio e o displayName quando o mapa de nomes nao tem o jogador', async () => {
    const user = userEvent.setup();
    m.loadAdminDesk.mockResolvedValue({
      players: [{ id: 'u3', username: 'caio', displayName: undefined, banned: false }],
      rooms: [],
      notices: [],
    });
    renderWithProviders(<AdminScreen onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByText('@caio')).toBeInTheDocument());

    const input = screen.getByLabelText(en.adminRename);
    expect(input).toHaveValue('');
    await user.click(screen.getByRole('button', { name: en.adminRename }));
    await waitFor(() => expect(m.renamePlayer).toHaveBeenCalledWith('u3', undefined));
  });
});
