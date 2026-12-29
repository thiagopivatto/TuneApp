import { useCallback, useEffect, useState } from 'react';
import { GameMode } from '../../types/game';
import { RANKED_PLAYLISTS, RankedPlaylist } from '../../types/online';
import { familyLabelKey, formatRankFullName } from '../../game/mmr';
import { OpenRoom, listOpenRooms } from '../../online/matchmaking';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import LoadingSpinner from '../LoadingSpinner';
import ModePicker from './ModePicker';
import { Button, Card, ScreenHeader } from '../ui';
import { INPUT_CLASS } from './styles';
import { getRecents } from '../../storage/progress';
import { OnlineTab, RankedMode, StoredPrefs, resolveQuickSource, roomModeOf, surpriseSource } from './prefs';
import FriendsPanel from './FriendsPanel';
import { playUiClick } from '../../utils/uiSound';

export type OnlineAction = 'queue' | 'create_room' | 'create_casual' | 'create_ranked' | 'join_room';

const RANKED_MODES: RankedMode[] = ['classic', 'artist', 'year', 'marathon'];

interface Props {
  prefs: StoredPrefs;
  onPrefsChange: (patch: Partial<StoredPrefs>) => void;
  roomCode: string;
  onRoomCodeChange: (code: string) => void;
  isLoading: boolean;
  onBack?: () => void;
  onAction: (action: OnlineAction) => void;
  onJoinOpenRoom: (code: string) => void;
  onJoinFriendRoom?: (code: string) => void;
  /** Na tela inicial: sem cabecalho proprio. */
  embedded?: boolean;
}

/** Jogar online: Casual, Ranqueado e Amigos. */
export default function OnlineMenu({
  prefs,
  onPrefsChange,
  roomCode,
  onRoomCodeChange,
  isLoading,
  onBack,
  onAction,
  onJoinOpenRoom,
  onJoinFriendRoom,
  embedded = false,
}: Props) {
  const { t } = useLanguage();
  const auth = useAuth();
  const tab = prefs.onlineTab;
  const [rooms, setRooms] = useState<OpenRoom[]>([]);
  const [roomsError, setRoomsError] = useState(false);
  const [roomsLoading, setRoomsLoading] = useState(false);

  const refreshRooms = useCallback(async (quiet = false) => {
    if (!quiet) setRoomsLoading(true);
    setRoomsError(false);
    try {
      setRooms(await listOpenRooms());
    } catch {
      setRoomsError(true);
    } finally {
      if (!quiet) setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== 'casual') return;
    let stop = false;
    const tick = () => {
      if (stop || document.visibilityState !== 'visible') return;
      void refreshRooms(true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stop = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [tab, refreshRooms]);

  const setTab = (onlineTab: OnlineTab) => onPrefsChange({ onlineTab });
  const rankedPlaylist: RankedPlaylist = prefs.rankedPlaylist;
  const rating = auth.ratings[rankedPlaylist];
  const lockedForGuest = tab === 'ranked' && auth.isGuest;

  const queueLabel = isLoading ? (
    <LoadingSpinner size="small" />
  ) : lockedForGuest ? (
    `🔒 ${t('unlockRankedBtn')}`
  ) : (
    t('searchRegionalBtn')
  );
  const roomMode = roomModeOf(prefs.mode);
  const roomSource = resolveQuickSource(roomMode, getRecents(), surpriseSource(t('surprise')));
  const roomSummary = [
    t(`mode_${roomMode}` as TranslationKey),
    roomSource.name,
    roomMode === 'marathon' ? t('marathonClock', { n: prefs.marathonSeconds }) : t(`diff_${prefs.difficulty}` as TranslationKey),
  ].join(' · ');

  return (
    <div className={`flex h-full min-h-0 w-full flex-col ${embedded ? 'mx-auto max-w-xl flex-1 justify-center' : 'max-w-6xl'}`}>
      {!embedded && onBack && <ScreenHeader title={t('arenaOnline')} backLabel={t('back')} onBack={onBack} />}
      {embedded && <h2 className="font-display text-lg font-bold text-white text-outline">{t('arenaOnline')}</h2>}

      <div className={`flex flex-col gap-2 ${embedded ? 'max-h-full overflow-y-auto' : 'min-h-0 flex-1 scroll-y px-3 pb-3 sm:px-5'}`}>
        <div className="grid grid-cols-3 gap-1.5">
          {(['casual', 'ranked', 'friends'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => {
                playUiClick();
                setTab(id);
              }}
              className={`min-h-11 rounded-2xl border-[3px] border-ink px-1 text-sm font-bold ${
                tab === id ? 'bg-candy-yellow text-ink' : 'bg-white/10 text-white'
              }`}
            >
              {t(id === 'casual' ? 'onlineTabCasual' : id === 'ranked' ? 'onlineTabRanked' : 'onlineTabFriends')}
            </button>
          ))}
        </div>

        {tab === 'casual' && (
          <>
            <p className="text-sm font-semibold leading-snug text-white/90">{t('guestOnlineOk')}</p>
            <p className="text-sm font-bold text-white" data-testid="room-summary">
              {roomSummary}
            </p>
            <Button variant="primary" size="md" block disabled={isLoading} onClick={() => onAction('create_casual')}>
              {isLoading ? <LoadingSpinner size="small" /> : t('homeCreateRoom')}
            </Button>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white text-outline">{t('openRoomsTitle')}</h3>
              <Button variant="light" size="sm" onClick={() => void refreshRooms()} disabled={roomsLoading}>
                {t('openRoomsRefresh')}
              </Button>
            </div>
            {roomsError ? (
              <p className="text-sm font-bold text-white">{t('searchError')}</p>
            ) : rooms.length === 0 ? (
              <p className="text-sm font-semibold text-white/80">{t('openRoomsEmpty')}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {rooms.map((room) => (
                  <li key={room.id}>
                    <button
                      type="button"
                      onClick={() => onJoinOpenRoom(room.code)}
                      className="bento-interactive flex w-full items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2.5 text-left text-white"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-base font-bold">{room.hostName}</span>
                        <span className="block text-xs font-semibold opacity-70">
                          {t(`mode_${room.mode}` as TranslationKey)} · {t(`diff_${room.difficulty}` as TranslationKey)} ·{' '}
                          {t('openRoomSeats', { n: room.playerCount, max: room.maxPlayers })}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-candy-green px-2 py-1 text-xs font-bold">{t('openRoomJoin')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {tab === 'ranked' && (
          <>
            {lockedForGuest ? (
              <Card tone="yellow">
                <div className="font-display text-lg font-bold">🔒 {t('rankedLockedGuestTitle')}</div>
                <p className="mt-1 text-sm font-semibold">{t('rankedLockedGuestDesc')}</p>
              </Card>
            ) : null}
            {!lockedForGuest && (
            <ModePicker
              value={prefs.rankedMode}
              multiplayer="solo"
              modes={RANKED_MODES}
              rank={{
                tier: rating.tier,
                mmr: rating.mmr,
                name: formatRankFullName(
                  rating.tier,
                  rating.division,
                  (family) => t(familyLabelKey(family)),
                  t('divisionShort')
                ),
              }}
              onChange={(mode: GameMode) => onPrefsChange({ rankedMode: mode as RankedMode })}
            />
            )}
            {!lockedForGuest && (
              <div role="group" aria-label={t('rankedPlaylistLabel')} className="grid grid-cols-3 gap-1.5">
                {RANKED_PLAYLISTS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={rankedPlaylist === id}
                    onClick={() => {
                      playUiClick();
                      onPrefsChange({ rankedPlaylist: id });
                    }}
                    className={`min-h-9 rounded-xl border-[3px] border-ink px-1 text-xs font-bold leading-tight ${
                      rankedPlaylist === id ? 'bg-candy-yellow text-ink' : 'bg-white/10 text-white'
                    }`}
                  >
                    {t(`playlist_${id}` as TranslationKey)}
                  </button>
                ))}
              </div>
            )}
            <p className="text-sm font-semibold leading-snug text-white/90">{t('rankedAlwaysTen')}</p>
            {prefs.rankedMode === 'marathon' && (
              <p className="text-sm font-semibold leading-snug text-white/90">{t('rankedMarathonNote')}</p>
            )}
          </>
        )}

        {tab === 'friends' && (
          <>
          {onJoinFriendRoom && (
            <FriendsPanel onBack={() => setTab('casual')} onJoinRoom={onJoinFriendRoom} />
          )}
          <Card tone="white" className="bento-panel flex flex-col gap-2 !p-3 !text-white">
            <p className="text-sm font-semibold leading-snug">{t('guestOnlineOk')}</p>
            <p className="text-sm font-bold" data-testid="room-summary">
              {roomSummary}
            </p>
            <h2 className="font-display text-base font-bold leading-tight">{t('homeCreateRoom')}</h2>
            <Button variant="primary" size="md" block disabled={isLoading} onClick={() => onAction('create_room')}>
              {isLoading ? <LoadingSpinner size="small" /> : t('homeCreateRoom')}
            </Button>
            <h2 className="font-display text-base font-bold leading-tight">{t('joinRoomBtn')}</h2>
            <input
              value={roomCode}
              maxLength={8}
              placeholder={t('enterCodePlaceholder')}
              aria-label={t('enterCodePlaceholder')}
              onChange={(event) => onRoomCodeChange(event.target.value.toUpperCase())}
              className={`h-10 min-w-0 text-center text-sm uppercase tracking-widest ${INPUT_CLASS}`}
            />
            <Button
              variant="green"
              size="md"
              block
              disabled={isLoading || roomCode.trim().length < 4}
              onClick={() => onAction('join_room')}
            >
              {t('joinRoomBtn')}
            </Button>
          </Card>
          </>
        )}
      </div>

      {tab === 'ranked' && (
        <div className="flex shrink-0 flex-col gap-1.5 px-3 pb-3 pt-1 sm:px-5">
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="primary" size="md" block disabled={isLoading} onClick={() => onAction('queue')}>
              {queueLabel}
            </Button>
            <Button variant="light" size="md" block disabled={isLoading} onClick={() => onAction('create_ranked')}>
              {lockedForGuest ? `🔒 ${t('rankedCreateRoomBtn')}` : t('rankedCreateRoomBtn')}
            </Button>
          </div>
          {!lockedForGuest && (
            <div className="flex gap-1.5">
              <input
                value={roomCode}
                maxLength={8}
                placeholder={t('enterCodePlaceholder')}
                aria-label={t('enterCodePlaceholder')}
                onChange={(event) => onRoomCodeChange(event.target.value.toUpperCase())}
                className={`h-10 min-w-0 flex-1 text-center text-sm uppercase tracking-widest ${INPUT_CLASS}`}
              />
              <Button
                variant="green"
                size="md"
                disabled={isLoading || roomCode.trim().length < 4}
                onClick={() => onAction('join_room')}
              >
                {t('joinRoomBtn')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
