import { useCallback, useEffect, useState } from 'react';
import { GameMode } from '../../types/game';
import { RankedPlaylist } from '../../types/online';
import { PLACEMENT_MATCHES, familyLabelKey, formatRankFullName } from '../../game/mmr';
import { OpenRoom, listOpenRooms } from '../../online/matchmaking';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import LoadingSpinner from '../LoadingSpinner';
import RankEmblem from '../rank/RankEmblem';
import ModePicker from './ModePicker';
import { Button, Card, ScreenHeader } from '../ui';
import { INPUT_CLASS } from './styles';
import { OnlineTab, RankedMode, StoredPrefs } from './prefs';

export type OnlineAction = 'queue' | 'create_room' | 'create_casual' | 'join_room';

const RANKED_MODES: RankedMode[] = ['classic', 'artist', 'year', 'marathon'];

interface Props {
  prefs: StoredPrefs;
  onPrefsChange: (patch: Partial<StoredPrefs>) => void;
  roomCode: string;
  onRoomCodeChange: (code: string) => void;
  isLoading: boolean;
  onBack: () => void;
  onAction: (action: OnlineAction) => void;
  onJoinOpenRoom: (code: string) => void;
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
  embedded = false,
}: Props) {
  const { t } = useLanguage();
  const auth = useAuth();
  const tab = prefs.onlineTab;
  const [rooms, setRooms] = useState<OpenRoom[]>([]);
  const [roomsError, setRoomsError] = useState(false);
  const [roomsLoading, setRoomsLoading] = useState(false);

  const refreshRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError(false);
    try {
      setRooms(await listOpenRooms());
    } catch {
      setRoomsError(true);
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== 'casual') return;
    void refreshRooms();
  }, [tab, refreshRooms]);

  const setTab = (onlineTab: OnlineTab) => onPrefsChange({ onlineTab });
  const rankedPlaylist: RankedPlaylist = 'duel_1v1';
  const rating = auth.ratings[rankedPlaylist];
  const lockedForGuest = tab === 'ranked' && auth.isGuest;

  const queueLabel = isLoading ? (
    <LoadingSpinner size="small" />
  ) : lockedForGuest ? (
    `🔒 ${t('unlockRankedBtn')}`
  ) : (
    t('searchRegionalBtn')
  );

  return (
    <div className="flex h-full min-h-0 w-full max-w-6xl flex-col">
      {!embedded && <ScreenHeader title={t('arenaOnline')} backLabel={t('back')} onBack={onBack} />}
      {embedded && <h2 className="font-display text-lg font-bold text-white text-outline">{t('arenaOnline')}</h2>}

      <div className={`flex min-h-0 flex-1 flex-col gap-2 ${embedded ? 'overflow-y-auto' : 'scroll-y px-3 pb-3 sm:px-5'}`}>
        <div className="grid grid-cols-3 gap-1.5">
          {(['casual', 'ranked', 'friends'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-11 rounded-2xl border-[3px] border-ink px-1 text-sm font-bold ${
                tab === id ? 'bg-candy-yellow text-ink' : 'bg-white/80 text-ink'
              }`}
            >
              {t(id === 'casual' ? 'onlineTabCasual' : id === 'ranked' ? 'onlineTabRanked' : 'onlineTabFriends')}
            </button>
          ))}
        </div>

        {tab === 'casual' && (
          <>
            <p className="text-sm font-semibold leading-snug text-white/90">{t('guestOnlineOk')}</p>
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
                      className="flex w-full items-center gap-2 rounded-2xl border-[3px] border-ink bg-white px-3 py-2 text-left text-ink"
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
            ) : (
              <Card tone="white" className="flex items-center gap-3">
                <RankEmblem tier={rating.tier} size="lg" />
                <div className="min-w-0">
                  <div className="truncate font-display text-lg font-bold leading-tight">
                    {formatRankFullName(
                      rating.tier,
                      rating.division,
                      (family) => t(familyLabelKey(family)),
                      t('divisionShort')
                    )}
                  </div>
                  <div className="text-sm font-bold tabular-nums opacity-70">
                    {rating.mmr} MMR ·{' '}
                    {rating.tier === 0
                      ? t('placementProgress', {
                          n: Math.min(PLACEMENT_MATCHES, rating.matchesPlayed),
                          total: PLACEMENT_MATCHES,
                        })
                      : `${rating.wins}W / ${rating.losses}L`}
                  </div>
                </div>
              </Card>
            )}
            <ModePicker
              value={prefs.rankedMode}
              multiplayer="solo"
              modes={RANKED_MODES}
              onChange={(mode: GameMode) => onPrefsChange({ rankedMode: mode as RankedMode })}
            />
            <p className="text-sm font-semibold leading-snug text-white/90">{t('rankedAlwaysTen')}</p>
            {prefs.rankedMode === 'marathon' && (
              <p className="text-sm font-semibold leading-snug text-white/90">{t('rankedMarathonNote')}</p>
            )}
          </>
        )}

        {tab === 'friends' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <p className="text-sm font-semibold leading-snug text-white/90 sm:col-span-2">{t('guestOnlineOk')}</p>
            <Card tone="white" className="flex flex-col gap-2 !p-3">
              <h2 className="font-display text-base font-bold leading-tight">{t('homeCreateRoom')}</h2>
              <Button variant="primary" size="md" block disabled={isLoading} onClick={() => onAction('create_room')}>
                {isLoading ? <LoadingSpinner size="small" /> : t('homeCreateRoom')}
              </Button>
            </Card>
            <Card tone="white" className="flex flex-col gap-2 !p-3">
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
          </div>
        )}
      </div>

      {tab === 'ranked' && (
        <div className="shrink-0 px-3 pb-3 pt-1 sm:px-5">
          <Button variant="primary" size={embedded ? 'md' : 'lg'} block disabled={isLoading} onClick={() => onAction('queue')}>
            {queueLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
