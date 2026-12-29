import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  loadAdminDesk,
  renamePlayer,
  setPlayerBanned,
  type AdminNotice,
  type AdminPlayer,
  type AdminRoom,
} from '../../services/admin';
import { Button } from '../ui';

interface Props {
  onClose: () => void;
}

/** Jogadores, salas abertas e avisos. Não altera placar nem partida ao vivo. */
export default function AdminScreen({ onClose }: Props) {
  const { t } = useLanguage();
  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [rooms, setRooms] = useState<AdminRoom[]>([]);
  const [notices, setNotices] = useState<AdminNotice[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});

  const reload = () => {
    void loadAdminDesk()
      .then((desk) => {
        setPlayers(desk.players);
        setRooms(desk.rooms);
        setNotices(desk.notices);
        setNames(Object.fromEntries(desk.players.map((player) => [player.id, player.displayName])));
      })
      .catch(() => {
        setPlayers([]);
        setRooms([]);
        setNotices([]);
      });
  };

  useEffect(() => {
    reload();
  }, []);

  return (
    <div className="bento-screen mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col gap-3 overflow-y-auto p-4 text-ink">
      <div className="bento-topbar flex items-center justify-between px-4 py-2">
        <h1 className="font-display text-2xl font-bold text-white text-outline">{t('adminTitle')}</h1>
        <Button variant="light" size="sm" onClick={onClose}>
          {t('adminBack')}
        </Button>
      </div>
      <section className="bento-card rounded-3xl border border-white/15 bg-white p-3">
        <h2 className="font-display text-lg font-bold">{t('adminPlayers')}</h2>
        {players.length === 0 ? (
          <p className="text-sm font-semibold">{t('adminEmpty')}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {players.map((player) => (
              <li key={player.id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-sm font-bold">
                  @{player.username}
                </span>
                <input
                  aria-label={t('adminRename')}
                  value={names[player.id] ?? ''}
                  onChange={(event) => setNames((current) => ({ ...current, [player.id]: event.target.value }))}
                  className="h-9 w-32 rounded-xl border-2 border-ink px-2 text-sm font-bold"
                />
                <Button
                  variant="blue"
                  size="sm"
                  onClick={() => void renamePlayer(player.id, names[player.id] ?? player.displayName).then(reload)}
                >
                  {t('adminRename')}
                </Button>
                <Button
                  variant={player.banned ? 'green' : 'red'}
                  size="sm"
                  onClick={() => void setPlayerBanned(player.id, !player.banned).then(reload)}
                >
                  {player.banned ? t('adminUnban') : t('adminBan')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="bento-card rounded-3xl border border-white/15 bg-white p-3">
        <h2 className="font-display text-lg font-bold">{t('adminRooms')}</h2>
        {rooms.length === 0 ? (
          <p className="text-sm font-semibold">{t('adminEmpty')}</p>
        ) : (
          <ul className="mt-2 text-sm font-bold">
            {rooms.map((room) => (
              <li key={room.id}>
                {room.code} · {room.status} · {room.playlist}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="bento-card rounded-3xl border border-white/15 bg-white p-3">
        <h2 className="font-display text-lg font-bold">{t('adminNotices')}</h2>
        {notices.length === 0 ? (
          <p className="text-sm font-semibold">{t('adminEmpty')}</p>
        ) : (
          <ul className="mt-2 text-sm font-bold">
            {notices.map((notice) => (
              <li key={notice.id}>
                {notice.kind} · {notice.status}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
