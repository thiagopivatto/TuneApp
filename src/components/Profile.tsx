import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { Source } from '../types/game';
import {
  FriendEntry,
  MusicTaste,
  PlayerRating,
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
  bannerGradient,
  createDefaultRatingsMap,
  createEmptyTaste,
  fetchFriendsList,
  fetchLeaderboard,
  fetchPublicProfile,
  respondToFriendRequest,
  sendFriendRequest,
} from '../services/profile';
import { DECADE_IDS, getGenres } from '../services/music';
import Search from './Search';
import PagedGrid from './home/PagedGrid';
import RankEmblem from './rank/RankEmblem';
import MusicConnectionsPanel from './profile/MusicConnectionsPanel';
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
    setTab('identity');
    setFriendMsg(null);
  }, [isOpen]);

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

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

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

  const tabs: { id: Tab; label: string }[] = isInspectingOther
    ? [
        { id: 'identity', label: t('tabOverview') },
        { id: 'ranked', label: 'Ranked' },
        { id: 'music', label: t('tabMusicDna') },
        { id: 'achievements', label: t('achievements') },
      ]
    : [
        { id: 'identity', label: t('tabOverview') },
        { id: 'ranked', label: 'Ranked' },
        { id: 'music', label: t('tabMusicDna') },
        { id: 'friends', label: t('tabFriends') },
        { id: 'achievements', label: t('achievements') },
      ];

  const activeBanner = shownProfile?.bannerId ?? editBanner;
  const activeAvatar = shownProfile?.avatarUrl ?? editAvatar;
  const activeName = shownProfile?.displayName ?? auth.displayName;
  const activeTitle = shownProfile?.titleId ?? editTitle;
  const activeRegion = shownProfile?.region ?? editRegion;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 z-50 font-['Outfit']"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t('profile')}
            initial={{ scale: 0.93, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.93, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col gap-2 p-[clamp(0.65rem,1.8vh,1.2rem)] rounded-2xl bg-[#0f1729]/95 border border-[#ffffff18] w-full max-w-[46rem] h-[min(94dvh,45rem)] overflow-hidden"
          >
            {/* Banner de cabecalho do perfil */}
            <div
              className={`shrink-0 relative rounded-xl p-2.5 bg-gradient-to-r ${bannerGradient(activeBanner)} overflow-hidden`}
            >
              <div className="absolute inset-0 bg-[#0b1020]/55" />
              <div className="relative z-10 flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-xl bg-[#0f1729]/90 border border-[#ffffff30] flex items-center justify-center text-2xl shrink-0 overflow-hidden">
                  {activeAvatar.startsWith('http') ? (
                    <img src={activeAvatar} alt="" className="w-full h-full object-cover" />
                  ) : (
                    activeAvatar
                  )}
                </div>

                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-extrabold text-white text-base truncate">{activeName}</span>
                    {shownProfile && (
                      <span className="text-xs text-[#cbd5e1] truncate">@{shownProfile.username}</span>
                    )}
                    {!shownProfile && !isInspectingOther && (
                      <span className="px-2 py-0.5 rounded-full bg-[#ffd16625] border border-[#ffd16670] text-[0.65rem] font-bold text-[#ffd166]">
                        {t('guestBadge')}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-[#ffffff20] text-[0.65rem] font-bold text-white">
                      {activeRegion}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mt-0.5 text-xs text-[#4ff4f9] font-semibold">
                    <span>{t(`title_${activeTitle}` as TranslationKey)}</span>
                    <span>
                      · {t('level')} { shownProfile?.level ?? levelInfo.level }
                    </span>
                    {shownProfile && !isInspectingOther && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(shownProfile.friendCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1500);
                        }}
                        className="px-1.5 py-0.2 rounded bg-[#0f1729]/70 border border-[#ffffff25] text-[0.65rem] text-white hover:border-[#4ff4f9]"
                      >
                        {copiedCode ? '✓' : shownProfile.friendCode}
                      </button>
                    )}
                  </div>
                </div>

                {isInspectingOther && (
                  <button
                    type="button"
                    onClick={() => setViewingUserId(null)}
                    className="h-[2rem] px-2.5 rounded-lg bg-[#0f1729]/80 text-xs font-bold text-[#4ff4f9] border border-[#4ff4f950]"
                  >
                    ← {t('profile')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('cancel')}
                  className="w-7 h-7 rounded-lg bg-[#0f1729]/70 text-white hover:text-[#4ff4f9] flex items-center justify-center shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Abas principais */}
            <div
              className="shrink-0 grid gap-1"
              style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
              role="tablist"
            >
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`h-[2.05rem] px-1 rounded-lg text-xs font-bold border truncate transition-colors ${
                    tab === item.id
                      ? 'bg-[#4ff4f922] border-[#4ff4f9] text-[#4ff4f9]'
                      : 'bg-[#ffffff08] border-[#ffffff15] text-[#ffffffb0] hover:bg-[#ffffff12]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Conteudo da aba (zero scroll) */}
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col" role="tabpanel">
              {tab === 'identity' && (
                <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
                  <div className="grid grid-cols-4 gap-1.5 shrink-0">
                    <div className="p-2 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-center">
                      <div className="text-base font-extrabold text-white">{gamesPlayed}</div>
                      <div className="text-[0.65rem] text-[#ffffff80] truncate">{t('gamesPlayed')}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-center">
                      <div className="text-base font-extrabold text-white">
                        {shownProfile ? shownProfile.wins : `${localProgress.totalAnswered > 0 ? Math.round((localProgress.totalCorrect / localProgress.totalAnswered) * 100) : 0}%`}
                      </div>
                      <div className="text-[0.65rem] text-[#ffffff80] truncate">
                        {shownProfile ? t('winsLabel') : t('accuracy')}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-center">
                      <div className="text-base font-extrabold text-white">🔥 {bestCombo}</div>
                      <div className="text-[0.65rem] text-[#ffffff80] truncate">{t('bestCombo')}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-center">
                      <div className="text-base font-extrabold text-white tabular-nums">
                        {fastestMs === null ? '—' : `${(fastestMs / 1000).toFixed(3)}s`}
                      </div>
                      <div className="text-[0.65rem] text-[#ffffff80] truncate">{t('fastestAnswer')}</div>
                    </div>
                  </div>

                  {isInspectingOther ? (
                    <div className="flex-1 min-h-0 p-3 rounded-xl bg-[#ffffff06] border border-[#ffffff12] flex flex-col justify-center gap-2">
                      <p className="text-sm text-[#cbd5e1] italic">
                        {shownProfile?.bio ? `"${shownProfile.bio}"` : t('noBioYet')}
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {RANKED_PLAYLISTS.map((pl) => {
                          const r = shownRatings[pl];
                          return (
                            <div key={pl} className="p-2 rounded-xl bg-[#ffffff08] flex items-center gap-2">
                              <RankEmblem tier={r.tier} size="xs" />
                              <div className="min-w-0 leading-tight">
                                <div className="text-[0.65rem] text-[#ffffff80] truncate">
                                  {t(`playlist_${pl}` as TranslationKey)}
                                </div>
                                <div className="text-xs font-bold text-white tabular-nums">{r.mmr} MMR</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 p-2.5 rounded-xl bg-[#ffffff06] border border-[#ffffff12]">
                      {auth.isGuest && (
                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#4ff4f915] border border-[#4ff4f940]">
                          <span className="text-xs text-[#cbd5e1] truncate">{t('guestUpgradePrompt')}</span>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              auth.openAuthModal('signup');
                            }}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-[#4ff4f9] text-[#0f1729] text-xs font-bold"
                          >
                            {t('authSignUpTab')}
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          value={editName}
                          maxLength={22}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder={t('displayNamePlaceholder')}
                          className="h-[2.1rem] px-2.5 rounded-lg bg-[#ffffff0a] border border-[#ffffff20] text-xs text-white focus:outline-none focus:border-[#4ff4f9]"
                        />
                        <div className="flex gap-1">
                          {REGIONS.map((reg) => (
                            <button
                              key={reg}
                              type="button"
                              onClick={() => setEditRegion(reg)}
                              className={`flex-1 h-[2.1rem] rounded-lg text-xs font-bold border ${
                                editRegion === reg
                                  ? 'bg-[#4ff4f925] border-[#4ff4f9] text-white'
                                  : 'bg-[#ffffff08] border-[#ffffff15] text-[#ffffff90]'
                              }`}
                            >
                              {reg}
                            </button>
                          ))}
                        </div>
                      </div>

                      {!auth.isGuest && (
                        <input
                          value={editBio}
                          maxLength={100}
                          onChange={(e) => setEditBio(e.target.value)}
                          placeholder={t('bioPlaceholder')}
                          className="h-[2rem] px-2.5 rounded-lg bg-[#ffffff0a] border border-[#ffffff20] text-xs text-white placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                        />
                      )}

                      <div className="flex items-center gap-1 overflow-hidden">
                        {AVATAR_PRESETS.slice(0, 12).map((icon) => (
                          <button
                            key={icon}
                            type="button"
                            onClick={() => setEditAvatar(icon)}
                            className={`flex-1 h-[1.95rem] rounded-lg text-sm flex items-center justify-center border ${
                              editAvatar === icon
                                ? 'bg-[#4ff4f925] border-[#4ff4f9]'
                                : 'bg-[#ffffff08] border-[#ffffff10]'
                            }`}
                          >
                            {icon}
                          </button>
                        ))}
                      </div>

                      {!auth.isGuest && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="flex gap-1">
                            {BANNER_PRESETS.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => setEditBanner(b.id)}
                                aria-label={b.id}
                                className={`flex-1 h-[1.6rem] rounded-md bg-gradient-to-r ${b.gradient} ${
                                  editBanner === b.id ? 'ring-2 ring-white' : 'opacity-65'
                                }`}
                              />
                            ))}
                          </div>
                          <select
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="h-[1.6rem] px-2 rounded-md bg-[#0f1729] border border-[#ffffff25] text-xs text-[#4ff4f9]"
                          >
                            {TITLE_IDS.map((tid) => (
                              <option key={tid} value={tid}>
                                {t(`title_${tid}` as TranslationKey)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingProfile}
                          onClick={() => void handleSaveIdentity()}
                          className="h-[2rem] px-4 rounded-lg bg-[#4ff4f9] text-[#0f1729] text-xs font-extrabold hover:brightness-110 disabled:opacity-50"
                        >
                          {savingProfile ? '...' : t('saveProfileBtn')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'ranked' && (
                <div className="flex-1 min-h-0 flex flex-col gap-2">
                  <div className="shrink-0 flex items-center justify-between gap-2">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setRankedSub('cards')}
                        className={`h-[1.85rem] px-3 rounded-lg text-xs font-bold border ${
                          rankedSub === 'cards'
                            ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                            : 'bg-[#ffffff08] border-[#ffffff18] text-white'
                        }`}
                      >
                        {t('myRanksTab')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRankedSub('leaderboard')}
                        className={`h-[1.85rem] px-3 rounded-lg text-xs font-bold border ${
                          rankedSub === 'leaderboard'
                            ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                            : 'bg-[#ffffff08] border-[#ffffff18] text-white'
                        }`}
                      >
                        Leaderboard
                      </button>
                    </div>

                    {rankedSub === 'leaderboard' && (
                      <div className="flex gap-1">
                        <select
                          value={lbPlaylist}
                          onChange={(e) => setLbPlaylist(e.target.value as RankedPlaylist)}
                          className="h-[1.85rem] px-2 rounded-lg bg-[#0f1729] border border-[#ffffff25] text-xs text-white"
                        >
                          {RANKED_PLAYLISTS.map((pl) => (
                            <option key={pl} value={pl}>
                              {t(`playlist_${pl}` as TranslationKey)}
                            </option>
                          ))}
                        </select>
                        <select
                          value={lbRegion}
                          onChange={(e) => setLbRegion(e.target.value as RegionId | 'GLOBAL')}
                          className="h-[1.85rem] px-2 rounded-lg bg-[#0f1729] border border-[#ffffff25] text-xs text-white"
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
                  </div>

                  {rankedSub === 'cards' ? (
                    auth.isGuest && !isInspectingOther ? (
                      <div className="flex-1 min-h-0 rounded-2xl bg-[#ffffff06] border border-[#ffd16650] flex flex-col items-center justify-center gap-2.5 p-4 text-center">
                        <RankEmblem tier={0} size="lg" />
                        <h3 className="text-base font-extrabold text-white">{t('rankedLockedGuestTitle')}</h3>
                        <p className="text-xs text-[#cbd5e1] max-w-sm">{t('rankedLockedGuestDesc')}</p>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            auth.openAuthModal('signup', t('rankedLockedGuestTitle'));
                          }}
                          className="h-[2.4rem] px-5 rounded-xl font-bold text-xs bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-[#0f1729]"
                        >
                          {t('authCreateAccountBtn')}
                        </button>
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-h-0">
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
                              <div
                                key={pl}
                                className="p-2.5 rounded-xl bg-[#ffffff08] border border-[#ffffff15] flex sm:flex-col items-center justify-between gap-2 text-center"
                              >
                                <div className="text-xs font-bold text-[#c8b6ff]">
                                  {t(`playlist_${pl}` as TranslationKey)}
                                </div>
                                <RankEmblem tier={r.tier} size="md" />
                                <div className="min-w-0 flex-1 sm:flex-initial w-full">
                                  <div className="text-xs font-extrabold text-white truncate">{fullName}</div>
                                  <div className="text-sm font-black text-[#4ff4f9] tabular-nums">{r.mmr} MMR</div>
                                  {r.tier === 0 ? (
                                    <div className="text-[0.65rem] text-[#ffffff80]">
                                      {t('placementProgress', {
                                        n: Math.min(PLACEMENT_MATCHES, r.matchesPlayed),
                                        total: PLACEMENT_MATCHES,
                                      })}
                                    </div>
                                  ) : (
                                    <div className="mt-1 h-1.5 rounded-full bg-[#ffffff15] overflow-hidden">
                                      <div
                                        className="h-full bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff]"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  )}
                                  <div className="text-[0.65rem] text-[#ffffff70] mt-0.5">
                                    {r.wins}W - {r.losses}L · Peak {r.peakMmr}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Barra de Recompensas da Temporada estilo Rocket League */}
                        <div className="shrink-0 p-2.5 rounded-xl bg-[#ffffff08] border border-[#ffd16640] flex items-center gap-3">
                          <RankEmblem tier={highestReward === 8 ? 22 : highestReward * 3} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#ffd166]">
                                {t('seasonRewardShort')}:{' '}
                                {t(familyLabelKey(SEASON_REWARD_FAMILIES[highestReward] ?? 'unranked'))}
                              </span>
                              {highestReward < 8 && (
                                <span className="text-[#cbd5e1] tabular-nums">{highestRewardWins}/10 W</span>
                              )}
                            </div>
                            <div className="mt-1 h-2 rounded-full bg-[#ffffff14] overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#fbbf24] to-[#f472b6]"
                                style={{ width: `${highestReward >= 8 ? 100 : highestRewardWins * 10}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="flex-1 min-h-0">
                      {leaderboard.length === 0 ? (
                        <p className="text-xs text-[#ffffff70] py-4 text-center">{t('noRanking')}</p>
                      ) : (
                        <PagedGrid
                          items={leaderboard}
                          getKey={(row) => row.userId}
                          rowRem={2.75}
                          maxCols={1}
                          renderItem={(row) => (
                            <div className="h-full flex items-center gap-2.5 px-2.5 rounded-xl bg-[#ffffff08] border border-[#ffffff10] text-xs">
                              <span className="w-6 font-extrabold text-[#ffd166] tabular-nums">#{row.rank}</span>
                              <RankEmblem tier={row.tier} size="xs" />
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingUserId(row.userId);
                                  setTab('identity');
                                }}
                                className="font-bold text-white hover:text-[#4ff4f9] truncate text-left flex-1"
                              >
                                {row.displayName}{' '}
                                <span className="text-[#ffffff70] font-normal">@{row.username}</span>
                              </button>
                              <span className="px-1.5 py-0.5 rounded bg-[#ffffff12] text-[0.65rem] text-[#cbd5e1]">
                                {row.region}
                              </span>
                              <span className="font-extrabold text-[#4ff4f9] tabular-nums w-16 text-right">
                                {row.mmr} MMR
                              </span>
                            </div>
                          )}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {tab === 'music' && (
                <div className="flex-1 min-h-0 flex flex-col gap-2">
                  <div className="shrink-0 flex gap-1">
                    {(
                      [
                        { id: 'favorites', label: t('musicFavoritesSub') },
                        ...(!isInspectingOther ? [{ id: 'platforms' as const, label: t('musicPlatformsSub') }] : []),
                        { id: 'learned', label: t('musicLearnedSub') },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setMusicSub(sub.id)}
                        className={`h-[1.8rem] px-2.5 rounded-lg text-xs font-bold border ${
                          musicSub === sub.id
                            ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                            : 'bg-[#ffffff08] border-[#ffffff18] text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>

                  {musicSub === 'favorites' && (
                    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
                      {!isInspectingOther && (
                        <div className="shrink-0">
                          <Search
                            onSelect={(src) => void toggleFavoriteSource(src, src.type === 'genre' ? 'genre' : 'artist')}
                            includePlaylist={false}
                          />
                        </div>
                      )}

                      <div className="shrink-0 flex flex-wrap gap-1">
                        {DECADE_IDS.map((dec) => {
                          const active = shownTaste.favoriteDecades.includes(dec);
                          return (
                            <button
                              key={dec}
                              type="button"
                              disabled={isInspectingOther}
                              onClick={() => void toggleDecade(dec)}
                              className={`px-2 py-0.5 rounded-full text-[0.7rem] font-semibold border ${
                                active
                                  ? 'bg-[#9c6fff35] border-[#9c6fff] text-white'
                                  : 'bg-[#ffffff08] border-[#ffffff15] text-[#ffffff90]'
                              }`}
                            >
                              {t(`decade_${dec}` as TranslationKey)}
                            </button>
                          );
                        })}
                        {!isInspectingOther &&
                          catalogGenres.slice(0, 6).map((g) => {
                            const active = shownTaste.favoriteGenres.some((fg) => fg.id === g.id);
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => void toggleFavoriteSource(g, 'genre')}
                                className={`px-2 py-0.5 rounded-full text-[0.7rem] font-semibold border ${
                                  active
                                    ? 'bg-[#4ff4f928] border-[#4ff4f9] text-[#4ff4f9]'
                                    : 'bg-[#ffffff08] border-[#ffffff15] text-[#ffffff90]'
                                }`}
                              >
                                + {g.name}
                              </button>
                            );
                          })}
                      </div>

                      <div className="flex-1 min-h-0">
                        {shownTaste.favoriteArtists.length === 0 && shownTaste.favoriteGenres.length === 0 ? (
                          <p className="text-xs text-[#ffffff70] py-3">{t('noFavoritesYet')}</p>
                        ) : (
                          <PagedGrid
                            items={[...shownTaste.favoriteArtists, ...shownTaste.favoriteGenres]}
                            getKey={(item) => `${item.type}:${item.id}`}
                            rowRem={2.9}
                            renderItem={(item) => (
                              <div className="h-full flex items-center gap-2 px-2 rounded-xl bg-[#ffffff08] border border-[#ffffff14]">
                                {item.image ? (
                                  <img src={item.image} alt="" className="w-7 h-7 rounded-lg object-cover shrink-0" />
                                ) : (
                                  <span className="text-sm">🎵</span>
                                )}
                                <span className="text-xs font-semibold text-white truncate flex-1">{item.name}</span>
                                {!isInspectingOther && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void toggleFavoriteSource(item, item.type === 'genre' ? 'genre' : 'artist')
                                    }
                                    className="text-xs text-[#ffffff70] hover:text-[#ff8a8a]"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            )}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {musicSub === 'platforms' && !isInspectingOther && (
                    <div className="flex-1 min-h-0">
                      <MusicConnectionsPanel taste={shownTaste} onChange={auth.updateTaste} />
                    </div>
                  )}

                  {musicSub === 'learned' && (
                    <div className="flex-1 min-h-0">
                      {shownTaste.learnedAffinities.length === 0 ? (
                        <p className="text-xs text-[#ffffff70] py-3">{t('noLearnedYet')}</p>
                      ) : (
                        <PagedGrid
                          items={shownTaste.learnedAffinities}
                          getKey={(a) => a.key}
                          rowRem={3}
                          renderItem={(a) => {
                            const acc = a.plays > 0 ? Math.round((a.correct / a.plays) * 100) : 0;
                            return (
                              <div className="h-full flex items-center gap-2 px-2.5 rounded-xl bg-[#ffffff08] border border-[#ffffff12]">
                                {a.image ? (
                                  <img src={a.image} alt="" className="w-7 h-7 rounded-lg object-cover shrink-0" />
                                ) : (
                                  <span>🎧</span>
                                )}
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="text-xs font-bold text-white truncate">{a.name}</div>
                                  <div className="text-[0.65rem] text-[#ffffff80]">
                                    {acc}% · {(a.avgMs / 1000).toFixed(2)}s
                                  </div>
                                </div>
                              </div>
                            );
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {tab === 'friends' && (
                <div className="flex-1 min-h-0 flex flex-col gap-2">
                  {auth.isGuest ? (
                    <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center p-4 rounded-xl bg-[#ffffff06] border border-[#ffffff14]">
                      <p className="text-xs text-[#cbd5e1] max-w-xs">{t('friendsNeedAccount')}</p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          auth.openAuthModal('signup');
                        }}
                        className="h-[2.3rem] px-4 rounded-xl bg-[#4ff4f9] text-[#0f1729] text-xs font-bold"
                      >
                        {t('authSignUpTab')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="shrink-0 flex gap-1.5">
                        <input
                          value={friendQuery}
                          onChange={(e) => setFriendQuery(e.target.value)}
                          placeholder={t('friendAddPlaceholder')}
                          className="flex-1 min-w-0 h-[2.1rem] px-3 rounded-xl bg-[#ffffff0a] border border-[#ffffff20] text-xs text-white placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddFriend()}
                          className="h-[2.1rem] px-3 rounded-xl bg-[#4ff4f9] text-[#0f1729] text-xs font-bold"
                        >
                          + {t('addFriendBtn')}
                        </button>
                      </div>
                      {friendMsg && <div className="shrink-0 text-xs text-[#4ff4f9]">{friendMsg}</div>}

                      <div className="flex-1 min-h-0">
                        {friends.length === 0 ? (
                          <p className="text-xs text-[#ffffff70] py-3">{t('noFriendsYet')}</p>
                        ) : (
                          <PagedGrid
                            items={friends}
                            getKey={(f) => f.friendshipId}
                            rowRem={3.1}
                            maxCols={1}
                            renderItem={(f) => {
                              const live = auth.onlinePresence[f.profile.id];
                              const state = live?.status ?? 'offline';
                              const dot =
                                state === 'online'
                                  ? 'bg-[#2fd27a]'
                                  : state === 'queue'
                                    ? 'bg-[#ffd166]'
                                    : state === 'playing'
                                      ? 'bg-[#a855f7]'
                                      : 'bg-[#64748b]';
                              return (
                                <div className="h-full flex items-center gap-2.5 px-2.5 rounded-xl bg-[#ffffff08] border border-[#ffffff12] text-xs">
                                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dot}`} />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setViewingUserId(f.profile.id);
                                      setTab('identity');
                                    }}
                                    className="font-bold text-white hover:text-[#4ff4f9] truncate flex-1 text-left"
                                  >
                                    {f.profile.displayName}{' '}
                                    <span className="text-[#ffffff70] font-normal">@{f.profile.username}</span>
                                  </button>

                                  {f.status === 'pending_incoming' && (
                                    <div className="flex gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void handleRespondFriend(f.friendshipId, true)}
                                        className="px-2 py-1 rounded bg-[#2fd27a] text-[#0f1729] font-bold"
                                      >
                                        ✓
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleRespondFriend(f.friendshipId, false)}
                                        className="px-2 py-1 rounded bg-[#ff6b6b30] text-[#ff8a8a] font-bold"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  )}

                                  {f.status === 'pending_outgoing' && (
                                    <span className="text-[#ffffff60]">{t('pendingShort')}</span>
                                  )}

                                  {f.status === 'accepted' && activeRoomCode && state !== 'offline' && (
                                    <button
                                      type="button"
                                      onClick={() => void auth.sendRoomInvite(f.profile.id, activeRoomCode, 'Room')}
                                      className="px-2.5 py-1 rounded-lg bg-[#4ff4f9] text-[#0f1729] font-bold"
                                    >
                                      {t('inviteBtn')}
                                    </button>
                                  )}

                                  {f.status === 'accepted' && live?.roomCode && onJoinFriendRoom && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onJoinFriendRoom(live.roomCode!);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-[#9c6fff] text-white font-bold"
                                    >
                                      {t('joinRoomBtn')}
                                    </button>
                                  )}
                                </div>
                              );
                            }}
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {tab === 'achievements' && (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="shrink-0 text-xs font-semibold text-[#cbd5e1] mb-1">
                    {t('achievements')} ({unlockedAch.length}/{ACHIEVEMENTS.length})
                  </div>
                  <div className="flex-1 min-h-0">
                    <PagedGrid
                      items={ACHIEVEMENTS}
                      getKey={(achievement) => achievement.id}
                      rowRem={3.8}
                      renderItem={(achievement) => {
                        const unlocked = unlockedAch.includes(achievement.id);
                        return (
                          <div
                            className={`h-full flex items-center gap-2 px-2 rounded-xl border ${
                              unlocked
                                ? 'bg-[#ffd16618] border-[#ffd16680]'
                                : 'bg-[#ffffff05] border-[#ffffff10] opacity-55'
                            }`}
                          >
                            <span className={`text-lg ${unlocked ? '' : 'grayscale'}`} aria-hidden="true">
                              {unlocked ? achievement.icon : '🔒'}
                            </span>
                            <div className="min-w-0 leading-tight">
                              <div className="font-semibold text-white text-xs truncate">
                                {t(`ach_${achievement.id}` as TranslationKey)}
                              </div>
                              <div className="text-[0.68rem] text-[#ffffff90] line-clamp-2">
                                {t(`ach_${achievement.id}_desc` as TranslationKey)}
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Rodape compacto */}
            <div className="shrink-0 flex items-center justify-between gap-2 pt-1 border-t border-[#ffffff12]">
              {!isInspectingOther ? (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetLocal}
                    className="px-3 h-[2.3rem] rounded-xl border border-[#ff6b6b60] text-[#ff8a8a] hover:bg-[#ff6b6b20] text-xs font-semibold"
                  >
                    {t('resetProgress')}
                  </button>
                  {auth.isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => void auth.signOut()}
                      className="px-3 h-[2.3rem] rounded-xl border border-[#ffffff25] text-[#cbd5e1] hover:bg-[#ffffff14] text-xs font-semibold"
                    >
                      {t('signOutBtn')}
                    </button>
                  )}
                </div>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 max-w-[14rem] ml-auto h-[2.3rem] rounded-xl font-bold text-sm bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729] active:scale-95"
              >
                {t('gotIt')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
