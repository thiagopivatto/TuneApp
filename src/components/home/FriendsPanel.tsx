import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useGameHistory } from '../../hooks/useGameHistory';
import {
  fetchFriendsList,
  respondToFriendRequest,
  searchProfiles,
  sendFriendRequest,
  type ProfileHit,
} from '../../services/profile';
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
import { Button, Modal } from '../ui';

/** Só aparece o filtro de amigos quando a lista já é grande. */
const FILTER_MIN_FRIENDS = 5;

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

  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [hits, setHits] = useState<ProfileHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [sentIds, setSentIds] = useState<string[]>([]);

  const closeAdd = () => {
    setAddOpen(false);
    setAddQuery('');
    setHits([]);
    setSearched(false);
  };

  // Busca enquanto digita (com uma pequena espera para não chamar o servidor a cada letra).
  useEffect(() => {
    if (!addOpen || !auth.user) return;
    if (addQuery.trim().replace(/^@/, '').length < 2) {
      setHits([]);
      setSearched(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void searchProfiles(auth.user!.id, addQuery)
        .catch(() => [] as ProfileHit[])
        .then((found) => {
          if (cancelled) return;
          setHits(found);
          setSearched(true);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addOpen, addQuery, auth.user?.id]);

  const addHit = async (hit: ProfileHit) => {
    if (!auth.user) return;
    try {
      await sendFriendRequest(auth.user.id, hit.username);
      setSentIds((ids) => [...ids, hit.id]);
      await reload();
    } catch {
      setNote(t('authGenericError'));
    }
  };
  const open = friends.find((friend) => friend.profile.id === openId) ?? null;
  const [friendQuery, setFriendQuery] = useState('');
  const accepted = friends.filter((friend) => friend.status === 'accepted');
  const requests = friends.filter((friend) => friend.status === 'pending_incoming');
  const showFilter = accepted.length > FILTER_MIN_FRIENDS;
  const visibleFriends = accepted.filter((friend) => {
    const text = showFilter ? friendQuery.trim().toLowerCase() : '';
    if (!text) return true;
    return (
      friend.profile.displayName.toLowerCase().includes(text) ||
      friend.profile.username.toLowerCase().includes(text)
    );
  });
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
      <section className="bento-panel flex h-full min-h-0 flex-col gap-2 !p-3 text-white">
        <Button variant="light" size="sm" onClick={onBack}>
          {t('socialBack')}
        </Button>
        <p className="font-display text-lg font-bold">{t('friendsNeedAccount')}</p>
      </section>
    );
  }

  const roomInvites = notices.filter((item) => item.kind === 'room_invite');
  const inboxCount = requests.length + roomInvites.length;

  return (
    <section className="bento-panel flex h-full min-h-0 flex-col gap-2 !p-3 text-white">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">
          {t('socialTitle')} <span className="text-sm opacity-60">{accepted.length}</span>
        </h2>
        <div className="flex items-center gap-2">
          <Button variant="green" size="sm" onClick={() => setAddOpen(true)}>
            + {t('addFriendBtn')}
          </Button>
          <Button variant="light" size="sm" onClick={onBack}>
            {t('socialBack')}
          </Button>
        </div>
      </div>
      {note && (
        <p role="status" className="text-sm font-bold">
          {note}
        </p>
      )}

      {inboxCount > 0 && (
        <ul aria-label={`${t('socialRequests')} / ${t('socialNotices')}`} className="flex flex-col gap-1.5">
          {requests.map((friend) => (
            <li
              key={friend.friendshipId}
              className="bento-interactive flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2"
            >
              <span aria-hidden="true">👋</span>
              <span className="min-w-0 flex-1 truncate text-sm font-bold">{friend.profile.displayName}</span>
              <Button size="sm" variant="green" onClick={() => void respondToFriendRequest(friend.friendshipId, true).then(reload)}>
                {t('profAccept')}
              </Button>
              <Button size="sm" variant="light" onClick={() => void respondToFriendRequest(friend.friendshipId, false).then(reload)}>
                {t('profDecline')}
              </Button>
            </li>
          ))}
          {roomInvites.map((item) => {
            const code = String(item.payload.roomCode ?? '');
            const name = String(item.payload.fromName ?? '');
            return (
              <li key={item.id} className="flex items-center gap-2 rounded-2xl border-[3px] border-ink bg-candy-yellow px-2 py-1">
                <span aria-hidden="true">🎮</span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold">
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
              </li>
            );
          })}
        </ul>
      )}

      {showFilter && (
        <input
          value={friendQuery}
          onChange={(event) => setFriendQuery(event.target.value)}
          placeholder={t('socialFindFriend')}
          aria-label={t('socialFindFriend')}
          className="h-11 rounded-2xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white placeholder:text-white/50 focus:border-candy-yellow focus:outline-none"
        />
      )}

      {accepted.length === 0 ? (
        <p className="py-2 text-center text-sm font-semibold opacity-70">{t('friendsEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {visibleFriends.map((friend) => {
            const live = auth.onlinePresence[friend.profile.id];
            const state: PresenceState = live?.status ?? 'offline';
            const label = state === 'playing' ? t('socialPlaying') : state === 'offline' ? t('socialOffline') : t('socialOnline');
            return (
              <li key={friend.friendshipId} className="bento-interactive flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenId(friend.profile.id)}>
                  <span className="block truncate font-bold">{friend.profile.displayName}</span>
                  <span className="block truncate text-xs font-semibold opacity-70">
                    {label}
                    {live?.roomCode ? ` · ${live.roomCode}` : ''}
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
      )}

      <Modal open={addOpen} onClose={closeAdd} title={t('friendsAddTitle')} closeLabel={t('popupClose')}>
        <div className="flex flex-col gap-2">
          <input
            autoFocus
            value={addQuery}
            onChange={(event) => setAddQuery(event.target.value)}
            placeholder={t('friendsAddHint')}
            aria-label={t('friendsAddHint')}
            className="h-11 rounded-2xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white placeholder:text-white/50 focus:border-candy-yellow focus:outline-none"
          />
          {addQuery.trim().replace(/^@/, '').length < 2 ? (
            <p className="text-xs font-semibold opacity-70">{t('friendsAddShort')}</p>
          ) : searched && hits.length === 0 ? (
            <p className="text-sm font-semibold opacity-70">{t('friendsAddNone')}</p>
          ) : (
            <ul className="flex max-h-[40vh] flex-col gap-1.5 overflow-y-auto">
              {hits.map((hit) => {
                const sent = sentIds.includes(hit.id);
                return (
                  <li key={hit.id} className="bento-interactive flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2">
                    <span className="text-xl" aria-hidden="true">
                      {hit.avatarUrl}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{hit.displayName}</span>
                      <span className="block truncate text-xs font-semibold opacity-70">@{hit.username}</span>
                    </span>
                    <Button size="sm" variant="green" disabled={sent} onClick={() => void addHit(hit)}>
                      {sent ? `✓ ${t('friendsAddSent')}` : t('friendsAddAction')}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Modal>
      {open && (
        <div className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/10 p-3">
          <h3 className="font-display text-lg font-bold">
            {t('socialChat')} · {open.profile.displayName}
          </h3>
          <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
            {messages.map((message) => (
              <li key={message.id} className="rounded-xl bg-white/10 px-2.5 py-1.5 text-sm">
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
              className="h-11 min-w-0 flex-1 rounded-2xl border border-white/15 bg-white/10 px-3 text-sm text-white placeholder:text-white/50 focus:border-candy-yellow focus:outline-none"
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
