import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useGameHistory } from '../../hooks/useGameHistory';
import { fetchFriendsList, respondToFriendRequest, sendFriendRequest } from '../../services/profile';
import {
  CHAT_EMOJIS,
  fetchNotices,
  fetchThread,
  reactToMessage,
  respondNotice,
  sendDirectMessage,
  type DirectMessage,
  type SocialNotice,
} from '../../services/social';
import type { FriendEntry, PresenceState } from '../../types/online';
import { Button } from '../ui';

interface Props {
  onBack: () => void;
  onJoinRoom: (code: string) => void;
}

/** Amigos na área do jogo: pedidos, presença, conversa, ranking e confrontos. */
export default function FriendsPanel({ onBack, onJoinRoom }: Props) {
  const auth = useAuth();
  const { t } = useLanguage();
  const history = useGameHistory();
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [notices, setNotices] = useState<SocialNotice[]>([]);
  const [query, setQuery] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');

  const reload = async () => {
    if (!auth.user) return;
    const [list, pending] = await Promise.all([
      fetchFriendsList(auth.user.id).catch(() => [] as FriendEntry[]),
      fetchNotices(auth.user.id).catch(() => [] as SocialNotice[]),
    ]);
    setFriends(list);
    setNotices(pending);
  };

  useEffect(() => {
    void reload();
  }, [auth.user?.id]);

  useEffect(() => {
    if (!auth.user || !openId) return;
    void fetchThread(auth.user.id, openId).then(setMessages);
  }, [auth.user, openId]);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!auth.user) return;
    try {
      await sendFriendRequest(auth.user.id, query);
      setQuery('');
      setNote(t('socialInvited'));
      await reload();
    } catch {
      setNote(t('authGenericError'));
    }
  };

  const open = friends.find((friend) => friend.profile.id === openId) ?? null;
  const [friendQuery, setFriendQuery] = useState('');
  const accepted = friends.filter((friend) => friend.status === 'accepted');
  const requests = friends.filter((friend) => friend.status === 'pending_incoming');
  const visibleFriends = accepted.filter((friend) => {
    const text = friendQuery.trim().toLowerCase();
    if (!text) return true;
    return (
      friend.profile.displayName.toLowerCase().includes(text) ||
      friend.profile.username.toLowerCase().includes(text)
    );
  });
  const ranked = [...accepted].sort((a, b) => (b.mmr ?? 0) - (a.mmr ?? 0));
  const clashes = open
    ? history.entries.filter((entry) => entry.opponents.some((name) => name === open.profile.displayName)).slice(0, 5)
    : [];

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!auth.user || !openId) return;
    await sendDirectMessage(auth.user.id, openId, draft);
    setDraft('');
    setMessages(await fetchThread(auth.user.id, openId));
  };

  if (auth.isGuest || !auth.user) {
    return (
      <section className="flex flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white p-3 text-ink">
        <Button variant="light" size="sm" onClick={onBack}>
          {t('socialBack')}
        </Button>
        <p className="font-display text-lg font-bold">{t('friendsNeedAccount')}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-3xl border-[3px] border-ink bg-white p-3 text-ink">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">{t('socialTitle')}</h2>
        <Button variant="light" size="sm" onClick={onBack}>
          {t('socialBack')}
        </Button>
      </div>

      <form className="flex gap-2" onSubmit={(event) => void add(event)}>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('friendAddPlaceholder')}
          aria-label={t('friendAddPlaceholder')}
          className="h-10 min-w-0 flex-1 rounded-2xl border-[3px] border-ink px-3 text-sm font-semibold"
        />
        <Button type="submit" variant="green" size="sm">
          + {t('addFriendBtn')}
        </Button>
      </form>
      {note && <p className="text-sm font-bold">{note}</p>}

      <div>
        <h3 className="font-display text-lg font-bold">{t('socialRequests')}</h3>
        {requests.length === 0 ? (
          <p className="text-sm font-semibold opacity-70">{t('adminEmpty')}</p>
        ) : (
          <ul className="mt-1 flex flex-col gap-2">
            {requests.map((friend) => (
              <li key={friend.friendshipId} className="flex flex-wrap items-center gap-2 rounded-2xl border-[3px] border-ink p-2">
                <span className="min-w-0 flex-1 text-sm font-bold">{friend.profile.displayName}</span>
                <Button size="sm" variant="green" onClick={() => void respondToFriendRequest(friend.friendshipId, true).then(reload)}>
                  {t('profAccept')}
                </Button>
                <Button size="sm" variant="light" onClick={() => void respondToFriendRequest(friend.friendshipId, false).then(reload)}>
                  {t('profDecline')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="font-display text-lg font-bold">{t('socialNotices')}</h3>
        {notices.filter((item) => item.kind === 'room_invite').length === 0 ? (
          <p className="text-sm font-semibold opacity-70">{t('adminEmpty')}</p>
        ) : (
          notices
            .filter((item) => item.kind === 'room_invite')
            .map((item) => {
              const code = String(item.payload.roomCode ?? '');
              const name = String(item.payload.fromName ?? '');
              return (
                <div key={item.id} className="mt-1 flex flex-wrap items-center gap-2 rounded-2xl border-[3px] border-ink bg-candy-yellow p-2">
                  <span className="min-w-0 flex-1 text-sm font-bold">
                    {name} · {code}
                  </span>
                  <Button
                    size="sm"
                    variant="green"
                    onClick={() => {
                      void respondNotice(item.id, true);
                      onJoinRoom(code);
                    }}
                  >
                    {t('joinRoomBtn')}
                  </Button>
                  <Button size="sm" variant="light" onClick={() => void respondNotice(item.id, false).then(reload)}>
                    {t('profDecline')}
                  </Button>
                </div>
              );
            })
        )}
      </div>

      <label className="flex flex-col gap-1 text-sm font-bold">
        {t('socialFindFriend')}
        <input
          value={friendQuery}
          onChange={(event) => setFriendQuery(event.target.value)}
          aria-label={t('socialFindFriend')}
          className="h-10 rounded-2xl border-[3px] border-ink px-3 text-sm font-semibold"
        />
      </label>

      <ul className="flex flex-col gap-2">
        {visibleFriends.map((friend) => {
          const live = auth.onlinePresence[friend.profile.id];
          const state: PresenceState = live?.status ?? 'offline';
          const label = state === 'playing' ? t('socialPlaying') : state === 'offline' ? t('socialOffline') : t('socialOnline');
          return (
            <li key={friend.friendshipId} className="flex flex-wrap items-center gap-2 rounded-2xl border-[3px] border-ink p-2">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenId(friend.profile.id)}>
                <span className="block font-bold">{friend.profile.displayName}</span>
                <span className="block text-xs font-semibold opacity-70">
                  {label}
                  {live?.roomCode ? ` · ${live.roomCode}` : ''} · {friend.mmr ?? 0} MMR
                </span>
              </button>
              {live?.roomCode && (
                <Button size="sm" variant="pink" onClick={() => onJoinRoom(live.roomCode!)}>
                  {t('joinRoomBtn')}
                </Button>
              )}
              <Button
                size="sm"
                variant="blue"
                onClick={() => {
                  if (!auth.selfRoom) {
                    setNote(t('socialNeedRoom'));
                    return;
                  }
                  void auth.sendRoomInvite(friend.profile.id, auth.selfRoom, t('onlineTabFriends'));
                  setNote(t('socialInvited'));
                }}
              >
                {t('socialInvite')}
              </Button>
            </li>
          );
        })}
      </ul>

      <div>
        <h3 className="font-display text-lg font-bold">{t('socialRank')}</h3>
        <ol className="mt-1 flex flex-col gap-1">
          {ranked.map((friend, index) => (
            <li key={friend.friendshipId} className="flex justify-between text-sm font-bold">
              <span>
                {index + 1}. {friend.profile.displayName}
              </span>
              <span>{friend.mmr ?? 0} MMR</span>
            </li>
          ))}
        </ol>
      </div>

      {open && (
        <div className="flex flex-col gap-2 rounded-2xl border-[3px] border-ink bg-grape-50 p-2">
          <h3 className="font-display text-lg font-bold">
            {t('socialChat')} · {open.profile.displayName}
          </h3>
          <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
            {messages.map((message) => (
              <li key={message.id} className="rounded-xl bg-white px-2 py-1 text-sm">
                <p>{message.body}</p>
                <div className="flex gap-1">
                  {CHAT_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={emoji}
                      onClick={() => void reactToMessage(message.id, auth.user!.id, emoji).then(() => fetchThread(auth.user!.id, open.profile.id).then(setMessages))}
                    >
                      {emoji}
                    </button>
                  ))}
                  {message.reactions.map((reaction) => (
                    <span key={`${reaction.userId}-${reaction.emoji}`}>{reaction.emoji}</span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex gap-1">
            {CHAT_EMOJIS.map((emoji) => (
              <button key={emoji} type="button" className="text-lg" onClick={() => setDraft((value) => value + emoji)}>
                {emoji}
              </button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(event) => void send(event)}>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              aria-label={t('socialMessage')}
              className="h-10 min-w-0 flex-1 rounded-2xl border-[3px] border-ink px-3 text-sm"
            />
            <Button type="submit" size="sm" variant="primary">
              {t('socialSend')}
            </Button>
          </form>
          <h3 className="font-display text-lg font-bold">{t('socialH2h')}</h3>
          {clashes.length === 0 ? (
            <p className="text-sm font-semibold opacity-70">{t('socialH2hEmpty')}</p>
          ) : (
            <ul>
              {clashes.map((entry) => (
                <li key={entry.id} className="text-sm font-bold">
                  {entry.sourceName} · {entry.score}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
