import { ReactNode, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { DIFFICULTIES, Difficulty, GameMode, GameSettings, Multiplayer, Source } from '../types/game';
import {
  OnlineQueueType,
  RANKED_PLAYLISTS,
  REGIONS,
  RankedPlaylist,
  RegionId,
} from '../types/online';
import { getBaseTimeLimit, multiplayerAllowed } from '../game/rules';
import {
  PLACEMENT_MATCHES,
  SEASON_REWARD_FAMILIES,
  familyLabelKey,
  formatRankFullName,
} from '../game/mmr';
import { levelFromScore } from '../game/scoring';
import { loadProgress } from '../storage/progress';
import { buildTasteCandidates } from '../services/profile';
import SourcePicker from './home/SourcePicker';
import ModePicker from './home/ModePicker';
import LoadingSpinner from './LoadingSpinner';
import RulesModal from './RulesModal';
import VolumeModal from './VolumeModal';
import Profile from './Profile';
import LanguageSelector from './LanguageSelector';
import RankEmblem from './rank/RankEmblem';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useVolume } from '../context/VolumeContext';
import { playTransitionSound } from '../utils/sound';
import type { TranslationKey } from '../i18n/translations';

export interface OnlineLaunchRequest {
  kind: 'queue' | 'create_room' | 'join_room';
  playlist: OnlineQueueType;
  regions: RegionId[];
  roomCode?: string;
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  preferredSource: Source | null;
}

interface Props {
  onGameStart: (source: Source, settings: GameSettings) => Promise<void>;
  onOnlineStart: (request: OnlineLaunchRequest) => Promise<void>;
  isLoading: boolean;
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
}

interface StoredPrefs {
  arena: 'local' | 'online';
  onlineQueue: OnlineQueueType;
  regions: RegionId[];
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  multiplayer: Multiplayer;
  names: [string, string];
}

const PREFS_KEY = 'tuneapp.prefs.v2';
const QUESTION_OPTIONS = [5, 10, 15];
const LAST_STEP = 2;

const DIFFICULTY_LABELS: Record<Difficulty, TranslationKey> = {
  easy: 'diff_easy',
  medium: 'diff_medium',
  hard: 'diff_hard',
};

const DIFFICULTY_DESCS: Record<Difficulty, TranslationKey> = {
  easy: 'diff_easy_desc',
  medium: 'diff_medium_desc',
  hard: 'diff_hard_desc',
};

const MULTI_INFO: Record<Multiplayer, { icon: string; label: TranslationKey; desc: TranslationKey }> = {
  solo: { icon: '🎧', label: 'multi_solo', desc: 'multi_solo_desc' },
  duel: { icon: '⚔️', label: 'multi_duel', desc: 'multi_duel_desc' },
  turns: { icon: '🔁', label: 'multi_turns', desc: 'multi_turns_desc' },
};

const STEP_TITLES: TranslationKey[] = ['stepPlayers', 'stepMode', 'stepSource'];

function loadPrefs(defaultRegion: RegionId): StoredPrefs {
  const fallback: StoredPrefs = {
    arena: 'local',
    onlineQueue: 'duel_1v1',
    regions: [defaultRegion],
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 10,
    multiplayer: 'solo',
    names: ['', ''],
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = { ...fallback, ...(JSON.parse(raw) as Partial<StoredPrefs>) };
    if (!multiplayerAllowed(parsed.mode, parsed.multiplayer)) parsed.mode = 'classic';
    if (!Array.isArray(parsed.regions) || parsed.regions.length === 0) parsed.regions = [defaultRegion];
    return parsed;
  } catch {
    return fallback;
  }
}

function Column({
  step,
  active,
  title,
  children,
}: {
  step: number;
  active: boolean;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`${active ? 'flex step-in' : 'hidden'} lg:flex lg:step-in flex-col min-h-0 p-3.5 rounded-2xl bg-[#ffffff08] backdrop-blur-xl border border-[#ffffff12]`}
    >
      <h2 className="flex items-center gap-2 text-base font-bold text-white mb-2.5 shrink-0">
        <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#4ff4f9] to-[#9c6fff] text-[#0f1729] text-sm flex items-center justify-center">
          {step}
        </span>
        {title}
      </h2>
      <div className="flex-1 min-h-0">{children}</div>
    </section>
  );
}

function Segment<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          title={option.hint}
          onClick={() => onChange(option.value)}
          className={`flex-1 min-w-0 h-[2.25rem] px-2 rounded-xl border text-sm font-semibold transition-all active:scale-[0.96] ${
            value === option.value
              ? 'bg-[#4ff4f920] border-[#4ff4f9] text-white shadow-[0_0_10px_rgba(79,244,249,0.2)]'
              : 'bg-[#ffffff08] border-[#ffffff12] text-[#ffffffb0] hover:bg-[#ffffff12]'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function Home({
  onGameStart,
  onOnlineStart,
  isLoading,
  inspectUserId = null,
  onClearInspectUser,
}: Props) {
  const { t } = useLanguage();
  const { isMuted, volume } = useVolume();
  const auth = useAuth();
  const reduceMotion = useReducedMotion();

  const [prefs, setPrefs] = useState<StoredPrefs>(() => loadPrefs(auth.region));
  const [source, setSource] = useState<Source | null>(null);
  const [roomAction, setRoomAction] = useState<'create' | 'join'>('create');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [step, setStep] = useState(0);
  const [showRules, setShowRules] = useState(false);
  const [showVolume, setShowVolume] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [level, setLevel] = useState(() => levelFromScore(loadProgress().totalScore).level);

  useEffect(() => {
    if (inspectUserId) setShowProfile(true);
  }, [inspectUserId]);

  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    if (!showProfile) {
      setLevel(auth.profile?.level ?? levelFromScore(loadProgress().totalScore).level);
    }
  }, [showProfile, auth.profile?.level]);

  const update = (patch: Partial<StoredPrefs>) => setPrefs((current) => ({ ...current, ...patch }));

  const changeMultiplayer = (multiplayer: Multiplayer) => {
    const mode = multiplayerAllowed(prefs.mode, multiplayer) ? prefs.mode : 'classic';
    update({ multiplayer, mode });
  };

  const toggleRegion = (reg: RegionId) => {
    const exists = prefs.regions.includes(reg);
    const next = exists ? prefs.regions.filter((r) => r !== reg) : [...prefs.regions, reg];
    if (next.length > 0) update({ regions: next });
  };

  const goToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(LAST_STEP, next));
    if (clamped !== step) {
      playTransitionSound(volume, isMuted);
      setStep(clamped);
    }
  };

  const isOnline = prefs.arena === 'online';
  const isPrivateRoom = isOnline && prefs.onlineQueue === 'private';
  const isMatchmaking = isOnline && !isPrivateRoom;
  const isRankedQueue = isOnline && RANKED_PLAYLISTS.includes(prefs.onlineQueue as RankedPlaylist);
  const rankedLockedForGuest = isRankedQueue && auth.isGuest;

  const multi = prefs.multiplayer !== 'solo';
  const survival = prefs.mode === 'survival';

  const tastePool = useMemo(() => buildTasteCandidates(auth.taste), [auth.taste]);

  const canStart = isLoading
    ? false
    : !isOnline
      ? source !== null
      : isPrivateRoom && roomAction === 'join'
        ? roomCodeInput.trim().length >= 4
        : true;

  const playerNames = multi
    ? [prefs.names[0].trim() || auth.displayName || t('player1'), prefs.names[1].trim() || t('player2')]
    : [auth.displayName || t('you')];

  const handlePrimaryAction = () => {
    // Defensivo: o botao fica `disabled` (canStart=false) enquanto carrega, entao o clique nunca chega aqui.
    /* v8 ignore next -- @preserve */
    if (isLoading) return;

    if (!isOnline) {
      // Defensivo: sem fonte o botao fica `disabled`, entao o clique nunca chega aqui.
      /* v8 ignore next -- @preserve */
      if (!source) return;
      void onGameStart(source, {
        mode: prefs.mode,
        difficulty: prefs.difficulty,
        questionsCount: prefs.questionsCount,
        multiplayer: prefs.multiplayer,
        playerNames,
      });
      return;
    }

    if (rankedLockedForGuest) {
      auth.openAuthModal('signup', t('rankedLockedGuestTitle'));
      return;
    }

    if (!auth.isConfigured) {
      auth.openAuthModal('signup', t('supabaseMissingHint'));
      return;
    }

    if (isPrivateRoom) {
      void onOnlineStart({
        kind: roomAction === 'join' ? 'join_room' : 'create_room',
        playlist: 'private',
        regions: prefs.regions,
        roomCode: roomCodeInput.trim().toUpperCase(),
        mode: prefs.mode === 'artist' ? 'artist' : 'classic',
        difficulty: prefs.difficulty,
        questionsCount: prefs.questionsCount,
        preferredSource: source,
      });
      return;
    }

    void onOnlineStart({
      kind: 'queue',
      playlist: prefs.onlineQueue,
      regions: prefs.regions,
      mode: 'classic',
      difficulty: 'medium',
      questionsCount: 10,
      preferredSource: null,
    });
  };

  const baseSeconds = Math.round(getBaseTimeLimit(prefs.mode, prefs.difficulty) / 1000);
  const selectedRankedRating = RANKED_PLAYLISTS.includes(prefs.onlineQueue as RankedPlaylist)
    ? auth.ratings[prefs.onlineQueue as RankedPlaylist]
    : auth.ratings.duel_1v1;

  const iconButton =
    'h-[2.3rem] sm:h-[2.4rem] px-2 sm:px-2.5 rounded-xl text-sm font-medium transition-all bg-[#ffffff08] border border-[#ffffff20] text-[#4ff4f9] hover:bg-[#ffffff12] hover:border-[#4ff4f940] active:scale-95 flex items-center gap-1.5 shrink-0';

  const footerLabel = !isOnline
    ? source
      ? t('startGame')
      : t('pickSourceFirst')
    : rankedLockedForGuest
      ? `🔒 ${t('unlockRankedBtn')}`
      : isPrivateRoom
        ? roomAction === 'join'
          ? t('joinRoomBtn')
          : t('createRoomBtn')
        : t('searchRegionalBtn');

  return (
    <div className="h-full flex flex-col px-[clamp(0.6rem,2vw,2rem)] py-[clamp(0.5rem,1.6vh,1.2rem)] gap-[clamp(0.45rem,1.3vh,0.9rem)] font-['Outfit'] max-w-[90rem] mx-auto">
      <motion.header
        initial={reduceMotion ? false : { opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="shrink-0 flex items-center justify-between gap-2"
      >
        <div className="min-w-0">
          <h1 className="text-[clamp(1.35rem,3.3vh,2.2rem)] leading-none font-extrabold bg-gradient-to-r from-[#4ff4f9] via-[#4facff] to-[#9c6fff] text-transparent bg-clip-text">
            {t('title')}
          </h1>
          <p className="hidden sm:block text-xs text-[#ffffff90] mt-1">{t('tagline')}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className={iconButton}
            aria-label={t('profile')}
          >
            <span aria-hidden="true">
              {auth.avatarUrl.startsWith('http') ? '🎧' : auth.avatarUrl}
            </span>
            <span className="hidden md:inline font-bold text-white max-w-[8rem] truncate">
              {auth.displayName}
            </span>
            <span className="hidden sm:inline text-xs text-[#4ff4f9]">
              Lv.{level}
            </span>
          </button>

          {auth.isGuest && (
            <button
              type="button"
              onClick={() => auth.openAuthModal('signup')}
              aria-label={t('signInOrUpShort')}
              className="h-[2.3rem] sm:h-[2.4rem] px-2.5 sm:px-3 rounded-xl text-xs font-extrabold bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-[#0f1729] hover:scale-[1.02] active:scale-95 shrink-0"
            >
              <span className="sm:hidden" aria-hidden="true">👤+</span>
              <span className="hidden sm:inline">{t('signInOrUpShort')}</span>
            </button>
          )}

          <button type="button" onClick={() => setShowVolume(true)} aria-label={t('volume')} className={iconButton}>
            <span aria-hidden="true">{isMuted || volume === 0 ? '🔇' : '🔊'}</span>
          </button>
          <button type="button" onClick={() => setShowRules(true)} aria-label={t('rules')} className={iconButton}>
            <span aria-hidden="true">❓</span>
            <span className="hidden sm:inline">{t('rules')}</span>
          </button>
          <LanguageSelector />
        </div>
      </motion.header>

      {/* Indicador de etapas (telas estreitas) */}
      <div className="lg:hidden shrink-0 flex items-center gap-2" role="tablist" aria-label="steps">
        {STEP_TITLES.map((title, index) => (
          <button
            key={title}
            type="button"
            role="tab"
            aria-selected={step === index}
            onClick={() => goToStep(index)}
            className={`flex-1 h-[2.1rem] rounded-lg text-xs font-semibold border transition-all ${
              step === index
                ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                : index < step
                  ? 'bg-[#4ff4f920] text-[#4ff4f9] border-[#4ff4f960]'
                  : 'bg-[#ffffff08] text-[#ffffffa0] border-[#ffffff15]'
            }`}
          >
            {index + 1}. {t(title)}
          </button>
        ))}
      </div>

      <main className="flex-1 min-h-0 grid gap-3 lg:grid-cols-3 grid-cols-1 grid-rows-[minmax(0,1fr)]">
        {/* COLUNA 1: QUEM JOGA (LOCAL vs ONLINE) */}
        <Column key="players" step={1} active={step === 0} title={t('stepPlayers')}>
          <div className="h-full flex flex-col gap-2 min-h-0">
            <Segment<'local' | 'online'>
              label={t('stepPlayers')}
              value={prefs.arena}
              onChange={(arena) => update({ arena })}
              options={[
                { value: 'local', label: `🎮 ${t('arenaLocal')}` },
                { value: 'online', label: `🌐 ${t('arenaOnline')}` },
              ]}
            />

            {!isOnline ? (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                {(['solo', 'duel', 'turns'] as Multiplayer[]).map((value) => {
                  const info = MULTI_INFO[value];
                  const active = prefs.multiplayer === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => changeMultiplayer(value)}
                      className={`flex items-center gap-3 px-3 py-2 rounded-xl border text-left transition-all hover:-translate-y-0.5 active:scale-[0.98] ${
                        active
                          ? 'bg-[#4ff4f920] border-[#4ff4f9] shadow-[0_0_12px_rgba(79,244,249,0.25)]'
                          : 'bg-[#ffffff08] border-[#ffffff12] hover:bg-[#ffffff12]'
                      }`}
                    >
                      <span className="text-2xl" aria-hidden="true">
                        {info.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-white text-sm">{t(info.label)}</span>
                        <span className="block text-xs text-[#ffffffa0] leading-snug">{t(info.desc)}</span>
                      </span>
                    </button>
                  );
                })}

                {multi && (
                  <div className="grid grid-cols-2 gap-2 mt-auto">
                    {[0, 1].map((index) => (
                      <input
                        key={index}
                        value={prefs.names[index]}
                        maxLength={14}
                        placeholder={t(index === 0 ? 'player1' : 'player2')}
                        aria-label={t(index === 0 ? 'player1' : 'player2')}
                        onChange={(e) => {
                          const names: [string, string] = [prefs.names[0], prefs.names[1]];
                          names[index] = e.target.value;
                          update({ names });
                        }}
                        className="h-[2.3rem] px-3 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white text-sm placeholder-[#ffffff40] focus:outline-none focus:border-[#4ff4f9]"
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {RANKED_PLAYLISTS.map((pl) => {
                    const active = prefs.onlineQueue === pl;
                    const r = auth.ratings[pl];
                    return (
                      <button
                        key={pl}
                        type="button"
                        onClick={() => update({ onlineQueue: pl })}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all ${
                          active
                            ? 'bg-[#9c6fff28] border-[#9c6fff] shadow-[0_0_12px_rgba(156,111,255,0.25)]'
                            : 'bg-[#ffffff08] border-[#ffffff12] hover:bg-[#ffffff12]'
                        }`}
                      >
                        <RankEmblem tier={auth.isGuest ? 0 : r.tier} size="xs" />
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-xs font-bold text-white truncate">
                            {t(`playlist_${pl}` as TranslationKey)}
                          </div>
                          <div className="text-[0.65rem] text-[#cbd5e1] truncate">
                            {auth.isGuest ? `🔒 ${t('rankedTag')}` : `${r.mmr} MMR`}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => update({ onlineQueue: 'casual' })}
                    className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all ${
                      prefs.onlineQueue === 'casual'
                        ? 'bg-[#4ff4f920] border-[#4ff4f9]'
                        : 'bg-[#ffffff08] border-[#ffffff12] hover:bg-[#ffffff12]'
                    }`}
                  >
                    <span className="text-lg">🌎</span>
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs font-bold text-white truncate">{t('playlist_casual')}</div>
                      <div className="text-[0.65rem] text-[#6dff9c] truncate">{t('openForGuestTag')}</div>
                    </div>
                  </button>
                </div>

                {/* Sala com Amigos (Convite / Codigo) */}
                <button
                  type="button"
                  onClick={() => update({ onlineQueue: 'private' })}
                  className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                    isPrivateRoom
                      ? 'bg-[#4ff4f920] border-[#4ff4f9]'
                      : 'bg-[#ffffff08] border-[#ffffff12] hover:bg-[#ffffff12]'
                  }`}
                >
                  <span className="text-xl">🔑</span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="text-xs font-bold text-white">{t('playlist_private')}</div>
                    <div className="text-[0.68rem] text-[#ffffffa0] truncate">{t('privateRoomDesc')}</div>
                  </div>
                </button>

                {isPrivateRoom && (
                  <div className="flex gap-1.5 items-center">
                    <button
                      type="button"
                      onClick={() => setRoomAction('create')}
                      className={`h-[2.2rem] px-2.5 rounded-xl text-xs font-bold border ${
                        roomAction === 'create'
                          ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                          : 'bg-[#ffffff08] border-[#ffffff18] text-white'
                      }`}
                    >
                      {t('createRoomShort')}
                    </button>
                    <input
                      value={roomCodeInput}
                      maxLength={8}
                      onFocus={() => setRoomAction('join')}
                      onChange={(e) => {
                        setRoomAction('join');
                        setRoomCodeInput(e.target.value.toUpperCase());
                      }}
                      placeholder={t('enterCodePlaceholder')}
                      className="flex-1 min-w-0 h-[2.2rem] px-2.5 rounded-xl bg-[#ffffff0a] border border-[#ffffff25] text-xs font-bold tracking-widest text-white uppercase placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </Column>

        {/* COLUNA 2: MODO DE JOGO OU RANK + REGIOES */}
        <Column key="mode" step={2} active={step === 1} title={isMatchmaking ? t('stepRankRegion') : t('stepMode')}>
          {!isMatchmaking ? (
            <div className="h-full flex flex-col gap-3">
              <ModePicker
                value={prefs.mode}
                multiplayer={isPrivateRoom ? 'duel' : prefs.multiplayer}
                onChange={(mode) => update({ mode })}
              />

              <div>
                <div className="text-xs font-medium mb-1.5 text-[#4ff4f9]">{t('difficulty')}</div>
                <Segment<Difficulty>
                  label={t('difficulty')}
                  value={prefs.difficulty}
                  onChange={(difficulty) => update({ difficulty })}
                  options={DIFFICULTIES.map((value) => ({
                    value,
                    label: t(DIFFICULTY_LABELS[value]),
                    hint: t(DIFFICULTY_DESCS[value]),
                  }))}
                />
                <p className="text-xs text-[#ffffff90] mt-1 leading-snug">
                  {t(DIFFICULTY_DESCS[prefs.difficulty])} · {t('timePerRound', { n: baseSeconds })}
                </p>
              </div>

              {!survival && (
                <div>
                  <div className="text-xs font-medium mb-1.5 text-[#4ff4f9]">{t('questionsCount')}</div>
                  <Segment<number>
                    label={t('questionsCount')}
                    value={prefs.questionsCount}
                    onChange={(questionsCount) => update({ questionsCount })}
                    options={QUESTION_OPTIONS.map((value) => ({ value, label: `${value}` }))}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col justify-between gap-2.5">
              <div className="p-3 rounded-2xl bg-[#0b1020]/75 border border-[#ffffff16] flex items-center gap-3">
                <RankEmblem tier={auth.isGuest || !isRankedQueue ? 0 : selectedRankedRating.tier} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#c8b6ff]">
                    {t(`playlist_${prefs.onlineQueue}` as TranslationKey)}
                  </div>
                  {rankedLockedForGuest ? (
                    <>
                      <div className="text-sm font-extrabold text-[#ffd166] mt-0.5">
                        🔒 {t('rankedLockedGuestTitle')}
                      </div>
                      <p className="text-[0.7rem] text-[#cbd5e1] leading-snug mt-0.5">
                        {t('rankedLockedGuestDesc')}
                      </p>
                    </>
                  ) : isRankedQueue ? (
                    <>
                      <div className="text-sm font-extrabold text-white truncate">
                        {formatRankFullName(
                          selectedRankedRating.tier,
                          selectedRankedRating.division,
                          (fam) => t(familyLabelKey(fam)),
                          t('divisionShort')
                        )}
                      </div>
                      <div className="text-xs font-bold text-[#4ff4f9] tabular-nums">
                        {selectedRankedRating.mmr} MMR ·{' '}
                        {selectedRankedRating.tier === 0
                          ? t('placementProgress', {
                              n: Math.min(PLACEMENT_MATCHES, selectedRankedRating.matchesPlayed),
                              total: PLACEMENT_MATCHES,
                            })
                          : `${selectedRankedRating.wins}W / ${selectedRankedRating.losses}L`}
                      </div>
                      <div className="text-[0.68rem] text-[#ffd166] mt-0.5">
                        {t('seasonRewardShort')}:{' '}
                        {t(familyLabelKey(SEASON_REWARD_FAMILIES[selectedRankedRating.seasonRewardLevel] ?? 'unranked'))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[#cbd5e1] mt-1">{t('casualQueueDesc')}</p>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#4ff4f9] mb-1.5">{t('selectRegionsLabel')}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {REGIONS.map((reg) => {
                    const checked = prefs.regions.includes(reg);
                    return (
                      <button
                        key={reg}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleRegion(reg)}
                        className={`h-[2.3rem] px-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                          checked
                            ? 'bg-[#4ff4f920] border-[#4ff4f9] text-white'
                            : 'bg-[#ffffff08] border-[#ffffff14] text-[#ffffff80]'
                        }`}
                      >
                        <span>{t(`region_${reg}` as TranslationKey)}</span>
                        <span>{checked ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </Column>

        {/* COLUNA 3: ESCOLHA DA MUSICA OU POOL DE DNA MUSICAL */}
        <Column key="source" step={3} active={step === 2} title={isMatchmaking ? t('stepMusicPool') : t('stepSource')}>
          {!isMatchmaking ? (
            <SourcePicker selected={source} onSelect={setSource} />
          ) : (
            <div className="h-full flex flex-col justify-between gap-2.5">
              <p className="text-xs text-[#cbd5e1] leading-snug">{t('musicPoolExplain')}</p>

              <div className="flex-1 min-h-0 flex flex-col gap-1.5 justify-center">
                {tastePool.length === 0 ? (
                  <div className="p-3 rounded-xl bg-[#ffffff06] border border-dashed border-[#ffffff20] text-center text-xs text-[#ffffff80]">
                    {t('musicPoolEmptyHint')}
                  </div>
                ) : (
                  tastePool.slice(0, 4).map((item) => (
                    <div
                      key={`${item.type}-${item.id}`}
                      className="p-2 rounded-xl bg-[#ffffff08] border border-[#ffffff14] flex items-center gap-2.5"
                    >
                      {item.image ? (
                        <img src={item.image} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />
                      ) : (
                        <span className="text-lg">🎵</span>
                      )}
                      <span className="text-xs font-bold text-white truncate">{item.name}</span>
                    </div>
                  ))
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowProfile(true)}
                className="shrink-0 h-[2.5rem] rounded-xl bg-[#9c6fff25] border border-[#9c6fff80] text-xs font-bold text-white hover:bg-[#9c6fff40]"
              >
                💜 {t('customizeMusicDnaBtn')}
              </button>
            </div>
          )}
        </Column>
      </main>

      <footer className="shrink-0 flex gap-2">
        {step > 0 && (
          <button
            type="button"
            onClick={() => goToStep(step - 1)}
            className="lg:hidden px-4 h-[3rem] rounded-xl font-semibold bg-[#ffffff10] border border-[#ffffff25] text-white active:scale-95"
          >
            ‹ {t('back')}
          </button>
        )}
        {step < LAST_STEP && (
          <button
            type="button"
            onClick={() => goToStep(step + 1)}
            className="lg:hidden flex-1 h-[3rem] rounded-xl font-bold bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729] active:scale-95"
          >
            {t('next')} ›
          </button>
        )}
        <button
          type="button"
          onClick={handlePrimaryAction}
          disabled={!canStart}
          className={`${step === LAST_STEP ? 'flex' : 'hidden lg:flex'} flex-1 h-[3rem] rounded-xl font-bold text-base transition-all duration-300 items-center justify-center ${
            canStart
              ? 'bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-[#0f1729] hover:scale-[1.01] hover:shadow-[0_0_24px_rgba(79,244,249,0.35)] active:scale-[0.98]'
              : 'bg-[#ffffff10] text-[#ffffff40] cursor-not-allowed'
          }`}
        >
          {isLoading ? <LoadingSpinner size="small" /> : footerLabel}
        </button>
      </footer>

      <RulesModal isOpen={showRules} onClose={() => setShowRules(false)} />
      <VolumeModal isOpen={showVolume} onClose={() => setShowVolume(false)} />
      <Profile
        isOpen={showProfile}
        inspectUserId={inspectUserId}
        onClose={() => {
          setShowProfile(false);
          onClearInspectUser?.();
        }}
        onJoinFriendRoom={(code) => {
          update({ arena: 'online', onlineQueue: 'private' });
          setRoomAction('join');
          setRoomCodeInput(code);
          void onOnlineStart({
            kind: 'join_room',
            playlist: 'private',
            regions: prefs.regions,
            roomCode: code,
            mode: 'classic',
            difficulty: 'medium',
            questionsCount: 10,
            preferredSource: null,
          });
        }}
      />
    </div>
  );
}
