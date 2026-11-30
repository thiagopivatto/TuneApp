import { supabase } from '../lib/supabase';

export interface AdminPlayer {
  id: string;
  username: string;
  displayName: string;
  banned: boolean;
}

export interface AdminRoom {
  id: string;
  code: string;
  status: string;
  playlist: string;
}

export interface AdminNotice {
  id: string;
  kind: string;
  status: string;
}

export function canOpenAdmin(profile: { isAdmin?: boolean } | null | undefined): boolean {
  return profile?.isAdmin === true;
}

export async function loadAdminDesk(): Promise<{
  players: AdminPlayer[];
  rooms: AdminRoom[];
  notices: AdminNotice[];
}> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const [players, rooms, notices] = await Promise.all([
    supabase.rpc('admin_list_profiles'),
    supabase.from('matches').select('id, code, status, playlist').in('status', ['lobby', 'voting', 'loading', 'playing']).limit(30),
    supabase.rpc('admin_list_notices'),
  ]);
  if (players.error) throw players.error;
  if (rooms.error) throw rooms.error;
  if (notices.error) throw notices.error;
  return {
    players: ((players.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      username: String(row.username),
      displayName: String(row.display_name),
      banned: row.banned === true,
    })),
    rooms: ((rooms.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      code: String(row.code),
      status: String(row.status),
      playlist: String(row.playlist),
    })),
    notices: ((notices.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      kind: String(row.kind),
      status: String(row.status),
    })),
  };
}

export async function setPlayerBanned(userId: string, banned: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_set_banned', { p_user_id: userId, p_banned: banned });
  if (error) throw error;
}

export async function renamePlayer(userId: string, displayName: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_rename_display', {
    p_user_id: userId,
    p_display_name: displayName,
  });
  if (error) throw error;
}
