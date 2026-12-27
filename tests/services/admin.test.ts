import { AVATAR_GROUPS, AVATAR_PRESETS } from '../../src/services/profile';
import { canOpenAdmin, loadAdminDesk, renamePlayer, setPlayerBanned } from '../../src/services/admin';

const holder = vi.hoisted(() => ({
  client: null as null | {
    rpc: ReturnType<typeof vi.fn>;
    from: ReturnType<typeof vi.fn>;
  },
  rpc: {} as Record<string, { data: unknown; error: unknown }>,
  rooms: { data: [] as unknown, error: null as unknown },
}));

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return holder.client;
  },
  isSupabaseConfigured: true,
}));

function useFake(): void {
  holder.rpc = {
    admin_list_profiles: { data: [], error: null },
    admin_list_notices: { data: [], error: null },
    admin_set_banned: { data: null, error: null },
    admin_rename_display: { data: null, error: null },
  };
  holder.rooms = { data: [], error: null };
  holder.client = {
    rpc: vi.fn(async (name: string) => holder.rpc[name] ?? { data: null, error: null }),
    from: vi.fn(() => {
      const api = {
        select: () => api,
        in: () => api,
        limit: async () => holder.rooms,
      };
      return api;
    }),
  };
}

describe('admin e avatares', () => {
  it('so abre o admin quando o perfil esta marcado', () => {
    expect(canOpenAdmin(null)).toBe(false);
    expect(canOpenAdmin({ isAdmin: false })).toBe(false);
    expect(canOpenAdmin({ isAdmin: true })).toBe(true);
  });

  it('oferece 100 avatares unicos em tres grupos', () => {
    const all = [...AVATAR_GROUPS.music, ...AVATAR_GROUPS.animals, ...AVATAR_GROUPS.faces];
    expect(all).toHaveLength(100);
    expect(new Set(all).size).toBe(100);
    expect(AVATAR_PRESETS).toEqual(all);
  });
});

describe('mesa do admin', () => {
  beforeEach(() => {
    useFake();
  });

  it('falha quando o supabase nao esta configurado', async () => {
    holder.client = null;
    await expect(loadAdminDesk()).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    await expect(setPlayerBanned('u1', true)).resolves.toBeUndefined();
    await expect(renamePlayer('u1', 'Novo')).resolves.toBeUndefined();
  });

  it('carrega jogadores, salas e avisos', async () => {
    holder.rpc.admin_list_profiles = {
      data: [
        { id: 'u1', username: 'ana', display_name: 'Ana', banned: true },
        { id: 'u2', username: 'bia', display_name: 'Bia', banned: false },
      ],
      error: null,
    };
    holder.rooms = {
      data: [{ id: 'm1', code: 'ABCD', status: 'lobby', playlist: 'casual' }],
      error: null,
    };
    holder.rpc.admin_list_notices = {
      data: [{ id: 'n1', kind: 'room_invite', status: 'pending' }],
      error: null,
    };

    await expect(loadAdminDesk()).resolves.toEqual({
      players: [
        { id: 'u1', username: 'ana', displayName: 'Ana', banned: true },
        { id: 'u2', username: 'bia', displayName: 'Bia', banned: false },
      ],
      rooms: [{ id: 'm1', code: 'ABCD', status: 'lobby', playlist: 'casual' }],
      notices: [{ id: 'n1', kind: 'room_invite', status: 'pending' }],
    });
  });

  it('trata dados nulos como listas vazias', async () => {
    holder.rpc.admin_list_profiles = { data: null, error: null };
    holder.rooms = { data: null, error: null };
    holder.rpc.admin_list_notices = { data: null, error: null };
    await expect(loadAdminDesk()).resolves.toEqual({ players: [], rooms: [], notices: [] });
  });

  it('propaga erro de jogadores, salas ou avisos', async () => {
    holder.rpc.admin_list_profiles = { data: null, error: new Error('perfis') };
    await expect(loadAdminDesk()).rejects.toThrow('perfis');

    useFake();
    holder.rooms = { data: null, error: new Error('salas') };
    await expect(loadAdminDesk()).rejects.toThrow('salas');

    useFake();
    holder.rpc.admin_list_notices = { data: null, error: new Error('avisos') };
    await expect(loadAdminDesk()).rejects.toThrow('avisos');
  });

  it('bane e renomeia quando o rpc responde ok', async () => {
    await expect(setPlayerBanned('u1', true)).resolves.toBeUndefined();
    expect(holder.client?.rpc).toHaveBeenCalledWith('admin_set_banned', { p_user_id: 'u1', p_banned: true });

    await expect(renamePlayer('u1', 'Nova')).resolves.toBeUndefined();
    expect(holder.client?.rpc).toHaveBeenCalledWith('admin_rename_display', {
      p_user_id: 'u1',
      p_display_name: 'Nova',
    });
  });

  it('propaga erro ao banir ou renomear', async () => {
    holder.rpc.admin_set_banned = { data: null, error: new Error('ban') };
    await expect(setPlayerBanned('u1', false)).rejects.toThrow('ban');

    holder.rpc.admin_rename_display = { data: null, error: new Error('nome') };
    await expect(renamePlayer('u1', 'X')).rejects.toThrow('nome');
  });
});
