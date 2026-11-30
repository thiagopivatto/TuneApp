import { supabase } from '../lib/supabase';
import type { GameMode } from '../types/game';
import type { RegionId } from '../types/online';

export interface DirectMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  reactions: { userId: string; emoji: string }[];
}

export interface SocialNotice {
  id: string;
  kind: 'room_invite' | 'friend_request';
  status: 'pending' | 'accepted' | 'declined';
  payload: Record<string, unknown>;
}

export interface ActiveMatch {
  id: string;
  status: 'lobby' | 'voting' | 'loading' | 'playing';
  code: string;
  playlist: string;
  region: RegionId;
  mode: GameMode;
}

const EMOJIS = ['🔥', '😂', '👏', '🎵', '💜', '😮'] as const;
export const CHAT_EMOJIS = EMOJIS;

export async function fetchThread(me: string, friendId: string): Promise<DirectMessage[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('direct_messages')
    .select('id, sender_id, recipient_id, body, created_at')
    .or(
      `and(sender_id.eq.${me},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${me})`
    )
    .order('created_at', { ascending: true })
    .limit(40);
  if (error || !Array.isArray(data)) return [];
  const ids = data.map((row) => String(row.id));
  const reactions = new Map<string, { userId: string; emoji: string }[]>();
  if (ids.length > 0) {
    const { data: reactionRows } = await supabase
      .from('message_reactions')
      .select('message_id, user_id, emoji')
      .in('message_id', ids);
    for (const row of reactionRows ?? []) {
      const id = String(row.message_id);
      const list = reactions.get(id) ?? [];
      list.push({ userId: String(row.user_id), emoji: String(row.emoji) });
      reactions.set(id, list);
    }
  }
  return data.map((row) => ({
    id: String(row.id),
    senderId: String(row.sender_id),
    recipientId: String(row.recipient_id),
    body: String(row.body),
    createdAt: String(row.created_at),
    reactions: reactions.get(String(row.id)) ?? [],
  }));
}

export async function sendDirectMessage(me: string, friendId: string, body: string): Promise<void> {
  if (!supabase) return;
  const text = body.trim().slice(0, 280);
  if (!text) return;
  await supabase.from('direct_messages').insert({ sender_id: me, recipient_id: friendId, body: text });
}

export async function reactToMessage(messageId: string, userId: string, emoji: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('message_reactions').upsert({ message_id: messageId, user_id: userId, emoji });
}

export async function fetchNotices(userId: string): Promise<SocialNotice[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, status, payload')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    id: String(row.id),
    kind: row.kind === 'friend_request' ? 'friend_request' : 'room_invite',
    status: 'pending',
    payload: (row.payload ?? {}) as Record<string, unknown>,
  }));
}

export async function saveNotice(
  userId: string,
  kind: 'room_invite' | 'friend_request',
  payload: Record<string, unknown>
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('notifications').insert({ user_id: userId, kind, payload, status: 'pending' });
  } catch {
    // A tabela só existe depois da migration 006 no Supabase.
  }
}

export async function respondNotice(id: string, accept: boolean): Promise<void> {
  if (!supabase) return;
  await supabase.from('notifications').update({ status: accept ? 'accepted' : 'declined' }).eq('id', id);
}

/** Partida em jogo ou carregando, e ainda recente. Lobby e rodada parada há horas não contam. */
const LIVE_MS = 6 * 60 * 60 * 1000;

export async function findActiveMatch(actorKey: string): Promise<ActiveMatch | null> {
  if (!supabase || !actorKey) return null;
  const { data: seats } = await supabase.from('match_players').select('match_id').eq('actor_key', actorKey);
  const ids = (seats ?? []).map((row) => String(row.match_id));
  if (ids.length === 0) return null;
  const { data } = await supabase
    .from('matches')
    .select('id, status, code, playlist, region, mode, created_at, round_started_at')
    .in('id', ids)
    .in('status', ['loading', 'playing'])
    .order('created_at', { ascending: false })
    .limit(1);
  const row = data?.[0];
  if (!row) return null;
  const status = String(row.status);
  if (status !== 'loading' && status !== 'playing') return null;
  const activity = Date.parse(String(row.round_started_at ?? row.created_at));
  if (!Number.isFinite(activity) || Date.now() - activity > LIVE_MS) return null;
  return {
    id: String(row.id),
    status: status as 'loading' | 'playing',
    code: String(row.code),
    playlist: String(row.playlist),
    region: (row.region as RegionId) ?? 'SA',
    mode: (row.mode as GameMode) ?? 'classic',
  };
}
