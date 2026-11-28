import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { Source } from '../types/game';
import {
  FriendEntry,
  MusicTaste,
  PlayerRating,
  PresenceState,
  RANKED_PLAYLISTS,
  REGIONS,
  RankedPlaylist,
  RegionId,
  UserProfile,
} from '../types/online';
import { ACHIEVEMENTS } from '../game/achievements';
import {
  PLACEMENT_MATCHES,
  SEASON_REWARD_FAMILIES,
  familyLabelKey,
  formatRankFullName,
  getTierProgress,
} from '../game/mmr';
import { levelFromScore } from '../game/scoring';
import { Progress, loadProgress, resetProgress } from '../storage/progress';
import {
  AVATAR_PRESETS,
  BANNER_PRESETS,
  LeaderboardRow,
  TITLE_IDS,
  isTitleUnlocked,
  bannerGradient,
  createDefaultRatingsMap,
  createEmptyTaste,
  fetchFriendsList,
  fetchLeaderboard,
  artistNote,
  fetchPublicProfile,
  respondToFriendRequest,
  sendFriendRequest,
} from '../services/profile';
import { DECADE_IDS, getGenres } from '../services/music';
import Search from './Search';
import RankEmblem from './rank/RankEmblem';
import UserStanding from './game/UserStanding';
import MusicConnectionsPanel from './profile/MusicConnectionsPanel';
import { Avatar, Button, Card, Chip, EmptyState, Modal, StatTile } from './ui';
import type { TranslationKey } from '../i18n/translations';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Quando informado, abre o perfil publico de outro jogador em modo leitura. */
  inspectUserId?: string | null;
  /** Codigo da sala atual (habilita o botao Convidar na aba Amigos). */
  activeRoomCode?: string | null;
  onJoinFriendRoom?: (roomCode: string) => void;
}

type Tab = 'identity' | 'ranked' | 'music' | 'friends' | 'achievements';

const INPUT_CLASS =
  'w-full min-h-[44px] px-3 rounded-2xl bg-white border-[3px] border-ink text-base font-semibold text-ink placeholder:text-ink/50 focus:outline-none focus:ring-4 focus:ring-grape-300';

/** Bolinha + rotulo de presenca (cores do design system). */
const PRESENCE_STYLE: Record<PresenceState, { dot: string; label: TranslationKey }> = {
  online: { dot: 'bg-candy-green', label: 'profStatusOnline' },
  queue: { dot: 'bg-candy-yellow', label: 'profStatusQueue' },
  playing: { dot: 'bg-candy-pink', label: 'profStatusPlaying' },
  offline: { dot: 'bg-grape-300', label: 'profStatusOffline' },
};

/** Barra grossa de progresso (XP, rank, recompensa). */
function Bar({ pct, fill = 'bg-candy-green', children }: { pct: number; fill?: string; children?: ReactNode }) {
  return (
    <div className="relative h-6 rounded-full border-[3px] border-ink bg-white overflow-hidden">
      <div
        className={`h-full ${fill} motion-safe:transition-all`}
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
      {children && (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-extrabold text-ink tabular-nums">
          {children}
        </span>
      )}
    </div>
  );
}

/** Botao em pilula usado nas sub-abas e nos filtros. */
function Pill({
  active,
  onClick,
  disabled,
  children,
  tone = 'bg-candy-yellow',
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  tone?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] px-4 rounded-full border-[3px] border-ink font-display text-sm font-semibold ${
        active ? `${tone} text-ink shadow-pop-sm` : 'bg-white text-ink hover:bg-grape-50'
      } disabled:opacity-60`}
    >
      {children}
    </button>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="text-xs font-extrabold uppercase tracking-wide text-ink/70">{children}</div>;
}

export default function Profile({
  isOpen,
  onClose,
  inspectUserId = null,
  activeRoomCode = null,
  onJoinFriendRoom,
}: Props) {
  const { t } = useLanguage();
  const auth = useAuth();

  const [viewingUserId, setViewingUserId] = useState<string | null>(inspectUserId);
  const isInspectingOther = Boolean(viewingUserId && viewingUserId !== auth.user?.id);

  const [tab, setTab] = useState<Tab>('identity');
  const [rankedSub, setRankedSub] = useState<'cards' | 'leaderboard'>('cards');
  const [musicSub, setMusicSub] = useState<'favorites' | 'platforms' | 'learned'>('favorites');
  const [lbPlaylist, setLbPlaylist] = useState<RankedPlaylist>('duel_1v1');
  const [lbRegion, setLbRegion] = useState<RegionId | 'GLOBAL'>('GLOBAL');

  const [localProgress, setLocalProgress] = useState<Progress>(() => loadProgress());
  const [otherProfile, setOtherProfile] = useState<UserProfile | null>(null);
  const [otherRatings, setOtherRatings] = useState<Record<RankedPlaylist, PlayerRating>>(() =>
    createDefaultRatingsMap()
  );
  const [otherTaste, setOtherTaste] = useState<MusicTaste>(() => createEmptyTaste());

  // Campos de edicao (proprio perfil)
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('🎧');
  const [editBanner, setEditBanner] = useState('cyber_wave');
  const [editTitle, setEditTitle] = useState('rookie_listener');
  const [editRegion, setEditRegion] = useState<RegionId>('SA');
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Leaderboard & Amigos & Generos
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendQuery, setFriendQuery] = useState('');
  const [friendMsg, setFriendMsg] = useState<string | null>(null);
  const [catalogGenres, setCatalogGenres] = useState<Source[]>([]);

  useEffect(() => {
    setViewingUserId(inspectUserId);
  }, [inspectUserId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setLocalProgress(loadProgress());
    setTab(activeRoomCode ? 'friends' : 'identity');
    setFriendMsg(null);
  }, [isOpen, activeRoomCode]);

  useEffect(() => {
    if (!isOpen) return;
    setEditName(auth.displayName);
    setEditBio(auth.profile?.bio ?? '');
    setEditAvatar(auth.avatarUrl);
    setEditBanner(auth.profile?.bannerId ?? 'cyber_wave');
    setEditTitle(auth.titleId);
    setEditRegion(auth.region);
  }, [isOpen, auth.displayName, auth.profile, auth.avatarUrl, auth.titleId, auth.region]);

  useEffect(() => {
    if (!isOpen || !isInspectingOther || !viewingUserId) return;
    void fetchPublicProfile(viewingUserId).then((bundle) => {
      setOtherProfile(bundle.profile);
      setOtherRatings(bundle.ratings);
      setOtherTaste(bundle.taste);
    });
  }, [isOpen, isInspectingOther, viewingUserId]);

  useEffect(() => {
    if (!isOpen || tab !== 'ranked' || rankedSub !== 'leaderboard') return;
    void fetchLeaderboard(lbPlaylist, lbRegion).then(setLeaderboard);
  }, [isOpen, tab, rankedSub, lbPlaylist, lbRegion]);

  useEffect(() => {
    if (!isOpen || tab !== 'friends' || !auth.user) return;
    void fetchFriendsList(auth.user.id).then(setFriends);
  }, [isOpen, tab, auth.user]);

  useEffect(() => {
    if (!isOpen || tab !== 'music' || catalogGenres.length > 0) return;
    void getGenres()
      .then((g) => setCatalogGenres(g.slice(0, 10)))
      .catch(() => undefined);
  }, [isOpen, tab, catalogGenres.length]);

  const shownProfile = isInspectingOther ? otherProfile : auth.profile;
  const shownRatings = isInspectingOther ? otherRatings : auth.ratings;
  const shownTaste = isInspectingOther ? otherTaste : auth.taste;

  const xpTotal = shownProfile ? shownProfile.xp * 5 : localProgress.totalScore;
  const levelInfo = levelFromScore(xpTotal);

  const gamesPlayed = shownProfile ? shownProfile.gamesPlayed : localProgress.gamesPlayed;
  const bestCombo = shownProfile ? shownProfile.bestCombo : localProgress.bestCombo;
  const fastestMs = shownProfile ? shownProfile.fastestMs : localProgress.fastestMs;
  const unlockedAch = useMemo(
    () =>
      Array.from(
        new Set([...(shownProfile?.achievements ?? []), ...(isInspectingOther ? [] : localProgress.achievements)])
      ),
    [shownProfile, isInspectingOther, localProgress.achievements]
  );

  const highestReward = Math.max(
    shownRatings.duel_1v1.seasonRewardLevel,
    shownRatings.doubles_2v2.seasonRewardLevel,
    shownRatings.arena_ffa.seasonRewardLevel
  );
  const highestRewardWins = Math.max(
    shownRatings.duel_1v1.seasonRewardWins,
    shownRatings.doubles_2v2.seasonRewardWins,
    shownRatings.arena_ffa.seasonRewardWins
  );
  const bestTier = Math.max(shownRatings.duel_1v1.tier, shownRatings.doubles_2v2.tier, shownRatings.arena_ffa.tier);

  const handleSaveIdentity = async () => {
    setSavingProfile(true);
    try {
      await auth.updateProfile({
        displayName: editName.trim() || auth.displayName,
        bio: editBio,
        avatarUrl: editAvatar,
        bannerId: editBanner,
        titleId: editTitle,
        region: editRegion,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleFavoriteSource = async (source: Source, kind: 'artist' | 'genre') => {
    // Defensivo: Search, chips de genero e botoes de remover nao sao renderizados no modo leitura, entao esta guarda e inalcancavel.
    /* v8 ignore next -- @preserve */
    if (isInspectingOther) return;
    const list = kind === 'artist' ? shownTaste.favoriteArtists : shownTaste.favoriteGenres;
    const exists = list.some((s) => s.id === source.id && s.type === source.type);
    const nextList = exists
      ? list.filter((s) => !(s.id === source.id && s.type === source.type))
      : [{ ...source, type: kind }, ...list].slice(0, kind === 'artist' ? 24 : 16);
    await auth.updateTaste({
      ...shownTaste,
      favoriteArtists: kind === 'artist' ? nextList : shownTaste.favoriteArtists,
      favoriteGenres: kind === 'genre' ? nextList : shownTaste.favoriteGenres,
    });
  };

  const toggleDecade = async (decade: string) => {
    if (isInspectingOther) return;
    const exists = shownTaste.favoriteDecades.includes(decade);
    const nextDecades = exists
      ? shownTaste.favoriteDecades.filter((d) => d !== decade)
      : [...shownTaste.favoriteDecades, decade];
    await auth.updateTaste({ ...shownTaste, favoriteDecades: nextDecades });
  };

  const handleAddFriend = async () => {
    if (!auth.user || !friendQuery.trim()) return;
    setFriendMsg(null);
    try {
      await sendFriendRequest(auth.user.id, friendQuery);
      setFriendQuery('');
      setFriendMsg(t('friendRequestSent'));
      setFriends(await fetchFriendsList(auth.user.id));
    } catch {
      setFriendMsg(t('friendUserNotFound'));
    }
  };

  const handleRespondFriend = async (id: string, accept: boolean) => {
    if (!auth.user) return;
    await respondToFriendRequest(id, accept);
    setFriends(await fetchFriendsList(auth.user.id));
  };

  const handleResetLocal = () => {
    if (window.confirm(t('resetConfirm'))) setLocalProgress(resetProgress());
  };

  const openPlayer = (userId: string) => {
    setViewingUserId(userId);
    setTab('identity');
  };

  const tabs: { id: Tab; label: string; icon: string }[] = isInspectingOther
    ? [
        { id: 'identity', label: t('tabOverview'), icon: '🙂' },
        { id: 'ranked', label: 'Ranked', icon: '🏆' },
        { id: 'music', label: t('tabMusicDna'), icon: '🎧' },
        { id: 'achievements', label: t('achievements'), icon: '⭐' },
      ]
    : [
        { id: 'identity', label: t('tabOverview'), icon: '🙂' },
        { id: 'ranked', label: 'Ranked', icon: '🏆' },
        { id: 'music', label: t('tabMusicDna'), icon: '🎧' },
        { id: 'friends', label: t('tabFriends'), icon: '👥' },
        { id: 'achievements', label: t('achievements'), icon: '⭐' },
      ];

  const activeBanner = shownProfile?.bannerId ?? editBanner;
  const activeAvatar = shownProfile?.avatarUrl ?? editAvatar;
  const activeName = shownProfile?.displayName ?? auth.displayName;
  const activeTitle = shownProfile?.titleId ?? editTitle;
  const activeRegion = shownProfile?.region ?? editRegion;

  const footer = (
    <div className="flex flex-wrap items-center gap-2">
      {!isInspectingOther && (
        <Button variant="red" size="sm" onClick={handleResetLocal} className="min-h-[44px]">
          {t('resetProgress')}
        </Button>
      )}
      {!isInspectingOther && auth.isAuthenticated && (
        <Button variant="light" size="sm" onClick={() => void auth.signOut()} className="min-h-[44px]">
          {t('signOutBtn')}
        </Button>
      )}
      <Button variant="primary" onClick={onClose} className="min-h-[44px] flex-1 sm:flex-none sm:min-w-[10rem] ml-auto">
        {t('gotIt')}
      </Button>
    </div>
  );

  return (
    <Modal open={isOpen} onClose={onClose} title={t('profile')} size="xl" closeLabel={t('cancel')} footer={footer}>
      <div className="flex h-full min-h-0 flex-1 flex-col gap-3 overflow-hidden">
        {/* Cabecalho: avatar, nome, titulo, nivel/XP e rank */}
        <Card tone="white" flush className="shrink-0 overflow-hidden shadow-pop-sm">
          <div className={`h-3 bg-gradient-to-r ${bannerGradient(activeBanner)}`} />
          <div className="p-3 flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <Avatar value={activeAvatar} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-x-2 flex-wrap">
                  <span className="font-display text-xl font-bold leading-tight truncate">{activeName}</span>
                  {shownProfile && <span className="text-sm font-semibold opacity-60 truncate">@{shownProfile.username}</span>}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  <Chip tone="yellow">{t(`title_${activeTitle}` as TranslationKey)}</Chip>
                  <Chip tone="blue">
                    {t('level')} {shownProfile?.level ?? levelInfo.level}
                  </Chip>
                  <Chip tone="grape">{activeRegion}</Chip>
                  {!shownProfile && !isInspectingOther && <Chip tone="orange">{t('guestBadge')}</Chip>}
                  {shownProfile && !isInspectingOther && (
                    <button
                      type="button"
                      title={t('profFriendCode')}
                      onClick={() => {
                        void navigator.clipboard?.writeText(shownProfile.friendCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1500);
                      }}
                      className="inline-flex items-center min-h-[28px] px-2.5 rounded-full border-2 border-ink bg-grape-50 text-xs font-extrabold tracking-wide hover:bg-grape-100"
                    >
                      {copiedCode ? `✓ ${t('profCopied')}` : shownProfile.friendCode}
                    </button>
                  )}
                </div>
              </div>
              {bestTier > 0 && <RankEmblem tier={bestTier} size="md" />}
            </div>

            <Bar pct={levelInfo.progress * 100}>
              {t('profXp', { n: levelInfo.currentXp, total: levelInfo.nextLevelXp })}
            </Bar>

            {isInspectingOther && (
              <Button variant="light" size="sm" onClick={() => setViewingUserId(null)} className="self-start min-h-[44px]">
                ← {t('profile')}
              </Button>
            )}
          </div>
        </Card>

        {/* Abas em pilulas (rolam na horizontal em telas estreitas) */}
        <div
          role="tablist"
          className="flex shrink-0 gap-2 overflow-x-auto bg-paper py-1"
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`shrink-0 min-h-[44px] px-4 rounded-full border-[3px] border-ink font-display text-base font-semibold inline-flex items-center gap-1.5 ${
                tab === item.id ? 'bg-grape-600 text-white shadow-pop-sm' : 'bg-white text-ink hover:bg-grape-50'
              }`}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-1">
          {tab === 'identity' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <StatTile icon="🎮" label={t('gamesPlayed')} value={gamesPlayed} />
                <StatTile
                  icon={shownProfile ? '🏆' : '🎯'}
                  label={shownProfile ? t('winsLabel') : t('accuracy')}
                  value={
                    shownProfile
                      ? shownProfile.wins
                      : `${localProgress.totalAnswered > 0 ? Math.round((localProgress.totalCorrect / localProgress.totalAnswered) * 100) : 0}%`
                  }
                />
                <StatTile icon="🔥" label={t('bestCombo')} value={bestCombo} />
                <StatTile
                  icon="⚡"
                  label={t('fastestAnswer')}
                  value={fastestMs === null ? '—' : `${(fastestMs / 1000).toFixed(3)}s`}
                />
              </div>

              {(() => {
                const top = shownTaste.learnedAffinities
                  .filter((item) => item.type === 'artist')
                  .map((item) => ({ ...item, note: artistNote(item.plays, item.correct) }))
                  .sort((a, b) => b.note - a.note || b.plays - a.plays)
                  .slice(0, 6);
                if (top.length === 0) return null;
                return (
                  <Card tone="white" className="!p-3">
                    <h3 className="mb-2 font-display text-lg font-bold">{t('topArtists')}</h3>
                    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {top.map((item) => (
                        <li key={item.key} className="flex min-h-12 items-center gap-2 rounded-2xl border-[3px] border-ink bg-grape-50 px-2">
                          {item.image ? (
                            <img src={item.image} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center text-xl">
                              🎤
                            </span>
                          )}
                          <span className="min-w-0 flex-1 truncate text-sm font-bold">{item.name}</span>
                          <span className="shrink-0 text-sm font-bold tabular-nums">{t('artistNoteLabel', { n: item.note })}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })()}

              {isInspectingOther ? (
                <Card tone="white" className="!p-3 flex flex-col gap-3 shadow-pop-sm">
                  <p className="text-base font-semibold italic opacity-80">
                    {shownProfile?.bio ? `"${shownProfile.bio}"` : t('noBioYet')}
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {RANKED_PLAYLISTS.map((pl) => {
                      const r = shownRatings[pl];
                      return (
                        <li
                          key={pl}
                          className="flex items-center gap-2 p-2 rounded-2xl border-[3px] border-ink bg-grape-50"
                        >
                          <RankEmblem tier={r.tier} size="xs" />
                          <div className="min-w-0 leading-tight">
                            <div className="text-xs font-bold opacity-70 truncate">
                              {t(`playlist_${pl}` as TranslationKey)}
                            </div>
                            <div className="text-sm font-extrabold tabular-nums">{r.mmr} MMR</div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              ) : (
                <Card tone="white" className="!p-3 flex flex-col gap-4 shadow-pop-sm">
                  {auth.isGuest && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border-[3px] border-ink bg-candy-yellow">
                      <span className="flex-1 min-w-[10rem] text-sm font-bold">{t('guestUpgradePrompt')}</span>
                      <Button
                        variant="green"
                        size="sm"
                        onClick={() => {
                          onClose();
                          auth.openAuthModal('signup');
                        }}
                        className="min-h-[44px]"
                      >
                        {t('authSignUpTab')}
                      </Button>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <input
                      value={editName}
                      maxLength={22}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder={t('displayNamePlaceholder')}
                      aria-label={t('displayNamePlaceholder')}
                      className={INPUT_CLASS}
                    />
                    {!auth.isGuest && (
                      <input
                        value={editBio}
                        maxLength={100}
                        onChange={(e) => setEditBio(e.target.value)}
                        placeholder={t('bioPlaceholder')}
                        aria-label={t('bioPlaceholder')}
                        className={INPUT_CLASS}
                      />
                    )}
                  </div>

                  <h3 className="font-display text-lg font-bold">{t('profEdit')}</h3>

                  <div className="flex flex-col gap-1.5">
                    <SectionLabel>{t('profAvatar')}</SectionLabel>
                    <div className="grid grid-cols-6 gap-2">
                      {AVATAR_PRESETS.slice(0, 12).map((icon) => (
                        <button
                          key={icon}
                          type="button"
                          aria-pressed={editAvatar === icon}
                          onClick={() => setEditAvatar(icon)}
                          className={`min-h-[44px] aspect-square rounded-2xl border-[3px] border-ink text-2xl flex items-center justify-center ${
                            editAvatar === icon ? 'bg-candy-yellow shadow-pop-sm' : 'bg-white hover:bg-grape-50'
                          }`}
                        >
                          {icon}
                        </button>
                      ))}
                    </div>
                  </div>

                  {!auth.isGuest && (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <SectionLabel>{t('profBanner')}</SectionLabel>
                        <div className="grid grid-cols-6 gap-2">
                          {BANNER_PRESETS.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              aria-label={b.id}
                              aria-pressed={editBanner === b.id}
                              onClick={() => setEditBanner(b.id)}
                              className={`min-h-[44px] rounded-2xl border-[3px] border-ink bg-gradient-to-r ${b.gradient} ${
                                editBanner === b.id ? 'ring-4 ring-grape-500' : 'opacity-70'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <SectionLabel>{t('profTitle')}</SectionLabel>
                        <select
                          value={editTitle}
                          aria-label={t('profTitle')}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className={INPUT_CLASS}
                        >
                          {TITLE_IDS.map((tid) => {
                            const unlocked = isTitleUnlocked(tid, unlockedAch);
                            return (
                              <option key={tid} value={tid} disabled={!unlocked && tid !== editTitle}>
                                {t(`title_${tid}` as TranslationKey)}
                                {unlocked || tid === editTitle ? '' : ` · ${t('profTitleLocked')}`}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </>
                  )}

                  <Button
                    variant="green"
                    size="lg"
                    block
                    disabled={savingProfile}
                    onClick={() => void handleSaveIdentity()}
                  >
                    {savingProfile ? '...' : t('saveProfileBtn')}
                  </Button>
                </Card>
              )}
            </>
          )}

          {tab === 'ranked' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Pill active={rankedSub === 'cards'} onClick={() => setRankedSub('cards')}>
                  {t('myRanksTab')}
                </Pill>
                <Pill active={rankedSub === 'leaderboard'} onClick={() => setRankedSub('leaderboard')}>
                  Leaderboard
                </Pill>
              </div>

              {rankedSub === 'leaderboard' && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={lbPlaylist}
                    aria-label="Playlist"
                    onChange={(e) => setLbPlaylist(e.target.value as RankedPlaylist)}
                    className={INPUT_CLASS}
                  >
                    {RANKED_PLAYLISTS.map((pl) => (
                      <option key={pl} value={pl}>
                        {t(`playlist_${pl}` as TranslationKey)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={lbRegion}
                    aria-label={t('profRegion')}
                    onChange={(e) => setLbRegion(e.target.value as RegionId | 'GLOBAL')}
                    className={INPUT_CLASS}
                  >
                    <option value="GLOBAL">Global</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {rankedSub === 'cards' ? (
                auth.isGuest && !isInspectingOther ? (
                  <Card tone="yellow" className="flex flex-col items-center gap-3 text-center">
                    <RankEmblem tier={0} size="lg" />
                    <h3 className="font-display text-xl font-bold">{t('rankedLockedGuestTitle')}</h3>
                    <p className="text-sm font-semibold max-w-sm">{t('rankedLockedGuestDesc')}</p>
                    <Button
                      variant="green"
                      size="lg"
                      onClick={() => {
                        onClose();
                        auth.openAuthModal('signup', t('rankedLockedGuestTitle'));
                      }}
                    >
                      {t('authCreateAccountBtn')}
                    </Button>
                  </Card>
                ) : (
                  <>
                    <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {RANKED_PLAYLISTS.map((pl) => {
                        const r = shownRatings[pl];
                        const fullName = formatRankFullName(
                          r.tier,
                          r.division,
                          (fam) => t(familyLabelKey(fam)),
                          t('divisionShort')
                        );
                        const pct = Math.round(getTierProgress(r.mmr, r.tier) * 100);
                        return (
                          <li key={pl}>
                            <Card
                              tone="white"
                              className="!p-3 h-full flex sm:flex-col items-center gap-3 sm:text-center shadow-pop-sm"
                            >
                              <RankEmblem tier={r.tier} size="md" />
                              <div className="min-w-0 flex-1 sm:flex-initial w-full flex flex-col gap-1">
                                <div className="text-xs font-extrabold uppercase tracking-wide text-grape-600">
                                  {t(`playlist_${pl}` as TranslationKey)}
                                </div>
                                <div className="font-display text-lg font-bold leading-tight truncate">{fullName}</div>
                                <div className="text-base font-extrabold tabular-nums">{r.mmr} MMR</div>
                                {r.tier === 0 ? (
                                  <div className="text-xs font-semibold opacity-70">
                                    {t('placementProgress', {
                                      n: Math.min(PLACEMENT_MATCHES, r.matchesPlayed),
                                      total: PLACEMENT_MATCHES,
                                    })}
                                  </div>
                                ) : (
                                  <Bar pct={pct} fill="bg-candy-blue" />
                                )}
                                <div className="text-xs font-semibold opacity-70">
                                  {r.wins}W - {r.losses}L · Peak {r.peakMmr}
                                </div>
                              </div>
                            </Card>
                          </li>
                        );
                      })}
                    </ul>

                    {/* Recompensas da temporada */}
                    <Card tone="white" className="!p-3 flex items-center gap-3 shadow-pop-sm">
                      <RankEmblem tier={highestReward === 8 ? 22 : highestReward * 3} size="sm" />
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-display font-bold">
                            {t('seasonRewardShort')}:{' '}
                            {t(familyLabelKey(SEASON_REWARD_FAMILIES[highestReward] ?? 'unranked'))}
                          </span>
                          {highestReward < 8 && (
                            <span className="font-extrabold tabular-nums">{highestRewardWins}/10 W</span>
                          )}
                        </div>
                        <Bar
                          pct={highestReward >= 8 ? 100 : highestRewardWins * 10}
                          fill="bg-candy-orange"
                        />
                      </div>
                    </Card>
                  </>
                )
              ) : leaderboard.length === 0 ? (
                <EmptyState icon="🏆" title={t('noRanking')} />
              ) : (
                <ul className="flex flex-col gap-2">
                  {leaderboard.map((row) => (
                    <li
                      key={row.userId}
                      className="flex items-center gap-2 px-2.5 min-h-[52px] rounded-2xl border-[3px] border-ink bg-white"
                    >
                      <span className="w-9 shrink-0 font-display text-lg font-bold text-grape-600 tabular-nums">
                        #{row.rank}
                      </span>
                      <button
                        type="button"
                        onClick={() => openPlayer(row.userId)}
                        className="flex-1 min-w-0 min-h-[44px] text-left font-bold truncate hover:text-grape-600"
                      >
                        {row.displayName} <span className="text-sm font-semibold opacity-60">@{row.username}</span>
                        <UserStanding tier={row.tier} division={row.division} level={row.level} xp={row.xp} />
                      </button>
                      <Chip tone="grape">{row.region}</Chip>
                      <span className="shrink-0 font-extrabold tabular-nums">{row.mmr} MMR</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === 'music' && (
            <>
              <div className="flex flex-wrap gap-2">
                <Pill active={musicSub === 'favorites'} onClick={() => setMusicSub('favorites')}>
                  {t('musicFavoritesSub')}
                </Pill>
                {!isInspectingOther && (
                  <Pill active={musicSub === 'platforms'} onClick={() => setMusicSub('platforms')}>
                    {t('musicPlatformsSub')}
                  </Pill>
                )}
                <Pill active={musicSub === 'learned'} onClick={() => setMusicSub('learned')}>
                  {t('musicLearnedSub')}
                </Pill>
              </div>

              {musicSub === 'favorites' && (
                <>
                  {!isInspectingOther && (
                    <Search
                      onSelect={(src) => void toggleFavoriteSource(src, src.type === 'genre' ? 'genre' : 'artist')}
                      includePlaylist={false}
                    />
                  )}

                  <div className="flex flex-wrap gap-2">
                    {DECADE_IDS.map((dec) => (
                      <Pill
                        key={dec}
                        active={shownTaste.favoriteDecades.includes(dec)}
                        disabled={isInspectingOther}
                        tone="bg-candy-pink !text-white"
                        onClick={() => void toggleDecade(dec)}
                      >
                        {t(`decade_${dec}` as TranslationKey)}
                      </Pill>
                    ))}
                    {!isInspectingOther &&
                      catalogGenres.slice(0, 6).map((g) => (
                        <Pill
                          key={g.id}
                          active={shownTaste.favoriteGenres.some((fg) => fg.id === g.id)}
                          tone="bg-candy-blue"
                          onClick={() => void toggleFavoriteSource(g, 'genre')}
                        >
                          + {g.name}
                        </Pill>
                      ))}
                  </div>

                  {shownTaste.favoriteArtists.length === 0 && shownTaste.favoriteGenres.length === 0 ? (
                    <EmptyState icon="🎵" title={t('noFavoritesYet')} />
                  ) : (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[...shownTaste.favoriteArtists, ...shownTaste.favoriteGenres].map((item) => (
                        <li
                          key={`${item.type}:${item.id}`}
                          className="flex items-center gap-2 px-2 min-h-[52px] rounded-2xl border-[3px] border-ink bg-white"
                        >
                          {item.image ? (
                            <img src={item.image} alt="" className="w-9 h-9 rounded-xl object-cover shrink-0" />
                          ) : (
                            <span aria-hidden="true" className="w-9 h-9 shrink-0 flex items-center justify-center text-xl">
                              🎵
                            </span>
                          )}
                          <span className="text-sm font-bold truncate flex-1">{item.name}</span>
                          {!isInspectingOther && (
                            <Button
                              variant="light"
                              size="sm"
                              aria-label={t('profRemove')}
                              title={t('profRemove')}
                              onClick={() =>
                                void toggleFavoriteSource(item, item.type === 'genre' ? 'genre' : 'artist')
                              }
                              className="shrink-0 min-h-[44px] min-w-[44px] !px-2"
                            >
                              ✕
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {musicSub === 'platforms' && !isInspectingOther && (
                <MusicConnectionsPanel taste={shownTaste} onChange={auth.updateTaste} />
              )}

              {musicSub === 'learned' &&
                (shownTaste.learnedAffinities.length === 0 ? (
                  <EmptyState icon="🧠" title={t('noLearnedYet')} />
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {shownTaste.learnedAffinities.map((a) => {
                      const acc = a.plays > 0 ? Math.round((a.correct / a.plays) * 100) : 0;
                      return (
                        <li
                          key={a.key}
                          className="flex items-center gap-2 px-2 min-h-[52px] rounded-2xl border-[3px] border-ink bg-white"
                        >
                          {a.image ? (
                            <img src={a.image} alt="" className="w-9 h-9 rounded-xl object-cover shrink-0" />
                          ) : (
                            <span aria-hidden="true" className="w-9 h-9 shrink-0 flex items-center justify-center text-xl">
                              🎧
                            </span>
                          )}
                          <div className="min-w-0 flex-1 leading-tight">
                            <div className="text-sm font-bold truncate">{a.name}</div>
                            <div className="text-xs font-semibold opacity-70">
                              {acc}% · {(a.avgMs / 1000).toFixed(2)}s
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ))}
            </>
          )}

          {tab === 'friends' &&
            (auth.isGuest ? (
              <EmptyState
                icon="👥"
                title={t('friendsNeedAccount')}
                action={
                  <Button
                    variant="green"
                    onClick={() => {
                      onClose();
                      auth.openAuthModal('signup');
                    }}
                  >
                    {t('authSignUpTab')}
                  </Button>
                }
              />
            ) : (
              <>
                <div className="flex gap-2">
                  <input
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder={t('friendAddPlaceholder')}
                    aria-label={t('friendAddPlaceholder')}
                    className={`${INPUT_CLASS} flex-1 min-w-0`}
                  />
                  <Button variant="green" onClick={() => void handleAddFriend()} className="shrink-0 min-h-[44px]">
                    + {t('addFriendBtn')}
                  </Button>
                </div>
                {friendMsg && (
                  <div
                    role="status"
                    className="px-3 py-2 rounded-2xl border-[3px] border-ink bg-candy-yellow text-sm font-bold"
                  >
                    {friendMsg}
                  </div>
                )}

                {friends.length === 0 ? (
                  <EmptyState icon="🤝" title={t('noFriendsYet')} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {friends.map((f) => {
                      const live = auth.onlinePresence[f.profile.id];
                      const state: PresenceState = live?.status ?? 'offline';
                      const presence = PRESENCE_STYLE[state];
                      return (
                        <li
                          key={f.friendshipId}
                          className="flex flex-wrap items-center gap-2 p-2 rounded-2xl border-[3px] border-ink bg-white"
                        >
                          <div className="relative shrink-0">
                            <Avatar value={f.profile.avatarUrl} size="md" />
                            <span
                              data-presence={state}
                              className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-[3px] border-ink ${presence.dot}`}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => openPlayer(f.profile.id)}
                            className="flex-1 min-w-[8rem] min-h-[44px] text-left leading-tight"
                          >
                            <span className="block font-bold truncate">{f.profile.displayName}</span>
                            <span className="block text-xs font-semibold opacity-60 truncate">
                              @{f.profile.username} · {t(presence.label)}
                            </span>
                            <UserStanding
                              tier={f.tier}
                              division={f.division}
                              level={f.profile.level}
                              xp={f.profile.xp}
                            />
                          </button>

                          {f.status === 'pending_incoming' && (
                            <div className="flex gap-2">
                              <Button
                                variant="green"
                                size="sm"
                                icon="✓"
                                onClick={() => void handleRespondFriend(f.friendshipId, true)}
                                className="min-h-[44px]"
                              >
                                {t('profAccept')}
                              </Button>
                              <Button
                                variant="light"
                                size="sm"
                                icon="✕"
                                onClick={() => void handleRespondFriend(f.friendshipId, false)}
                                className="min-h-[44px]"
                              >
                                {t('profDecline')}
                              </Button>
                            </div>
                          )}

                          {f.status === 'pending_outgoing' && (
                            <Chip tone="grape">{t('pendingShort')}</Chip>
                          )}

                          {f.status === 'accepted' && activeRoomCode && state !== 'offline' && (
                            <Button
                              variant="blue"
                              size="sm"
                              onClick={() => void auth.sendRoomInvite(f.profile.id, activeRoomCode, 'Room')}
                              className="min-h-[44px]"
                            >
                              {t('inviteBtn')}
                            </Button>
                          )}

                          {f.status === 'accepted' && live?.roomCode && onJoinFriendRoom && (
                            <Button
                              variant="pink"
                              size="sm"
                              onClick={() => {
                                onClose();
                                onJoinFriendRoom(live.roomCode!);
                              }}
                              className="min-h-[44px]"
                            >
                              {t('joinRoomBtn')}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            ))}

          {tab === 'achievements' && (
            <>
              <div className="font-display text-lg font-bold">
                {t('achievements')} ({unlockedAch.length}/{ACHIEVEMENTS.length})
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ACHIEVEMENTS.map((achievement) => {
                  const unlocked = unlockedAch.includes(achievement.id);
                  return (
                    <li
                      key={achievement.id}
                      data-unlocked={unlocked}
                      className={`flex items-center gap-3 p-2.5 min-h-[60px] rounded-2xl border-[3px] border-ink ${
                        unlocked ? 'bg-candy-yellow' : 'bg-white opacity-60'
                      }`}
                    >
                      <span aria-hidden="true" className={`text-3xl ${unlocked ? '' : 'grayscale'}`}>
                        {unlocked ? achievement.icon : '🔒'}
                      </span>
                      <div className="min-w-0 leading-tight">
                        <div className="font-display font-bold truncate">
                          {t(`ach_${achievement.id}` as TranslationKey)}
                        </div>
                        <div className="text-xs font-semibold opacity-80 line-clamp-2">
                          {t(`ach_${achievement.id}_desc` as TranslationKey)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
