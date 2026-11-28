import { useEffect, useState } from 'react';
import { Difficulty, GameMode, GameSettings, Source } from '../types/game';
import { OnlineQueueType, RegionId } from '../types/online';
import { levelFromScore } from '../game/scoring';
import { loadProgress } from '../storage/progress';
import MainMenu, { HomeTab } from './home/MainMenu';
import { MatchSettingsFields } from './home/SettingsModal';
import MusicPicker from './home/MusicPicker';
import OnlineMenu, { OnlineAction } from './home/OnlineMenu';
import { CASUAL_PLAYER_OPTIONS, PREFS_KEY, StoredPrefs, loadPrefs } from './home/prefs';
import RulesModal from './RulesModal';
import Profile from './Profile';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useVolume } from '../context/VolumeContext';
import { playTransitionSound } from '../utils/sound';

export interface OnlineLaunchRequest {
  kind: 'queue' | 'create_room' | 'join_room';
  playlist: OnlineQueueType;
  regions: RegionId[];
  roomCode?: string;
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  preferredSource: Source | null;
  listed?: boolean;
  maxPlayers?: number;
}

interface Props {
  onGameStart: (source: Source, settings: GameSettings) => Promise<void>;
  onOnlineStart: (request: OnlineLaunchRequest) => Promise<void>;
  isLoading: boolean;
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
  onOpenHistory: () => void;
  onOpenStats: () => void;
}

/** menu = inicio; setup-room = tipos e ajustes depois de criar; pick-room = musica ja na sala. */
type View = 'menu' | 'setup-room' | 'pick-room';

export default function Home({
  onGameStart,
  onOnlineStart,
  isLoading,
  inspectUserId = null,
  onClearInspectUser,
  onOpenHistory,
  onOpenStats,
}: Props) {
  const { t } = useLanguage();
  const { isMuted, volume } = useVolume();
  const auth = useAuth();

  const [prefs, setPrefs] = useState<StoredPrefs>(() => {
    const loaded = loadPrefs(auth.region);
    return loaded.multiplayer === 'solo' ? loaded : { ...loaded, multiplayer: 'solo' };
  });
  const [view, setView] = useState<View>('menu');
  const [tab, setTab] = useState<HomeTab>(() => (loadPrefs(auth.region).arena === 'online' ? 'online' : 'solo'));
  const [roomCode, setRoomCode] = useState('');
  const [roomSource, setRoomSource] = useState<Source | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [setupKind, setSetupKind] = useState<'friends' | 'casual'>('friends');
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

  const go = (next: View) => {
    playTransitionSound(volume, isMuted);
    setView(next);
  };

  const openSolo = () => {
    playTransitionSound(volume, isMuted);
    setTab('solo');
    setView('menu');
    update({ arena: 'local', multiplayer: 'solo' });
  };

  const openOnline = () => {
    playTransitionSound(volume, isMuted);
    setTab('online');
    setView('menu');
    update({ arena: 'online' });
  };

  const startGame = (source: Source) => {
    void onGameStart(source, {
      mode: prefs.mode,
      difficulty: prefs.difficulty,
      questionsCount: prefs.questionsCount,
      marathonMs: prefs.marathonSeconds * 1000,
      multiplayer: 'solo',
      playerNames: [auth.displayName || t('you')],
    });
  };

  const confirmRoom = (source: Source) => {
    if (!auth.isConfigured) {
      auth.openAuthModal('signup', t('supabaseMissingHint'));
      return;
    }
    const casual = setupKind === 'casual';
    const mode = prefs.mode === 'complete' ? 'classic' : prefs.mode;
    update({ arena: 'online', onlineQueue: casual ? 'casual' : 'private', onlineTab: casual ? 'casual' : 'friends' });
    void onOnlineStart({
      kind: 'create_room',
      playlist: casual ? 'casual' : 'private',
      regions: prefs.regions,
      roomCode: '',
      mode,
      difficulty: prefs.difficulty,
      questionsCount: mode === 'marathon' ? 24 : prefs.questionsCount,
      preferredSource: source,
      listed: casual,
      maxPlayers: prefs.casualMaxPlayers,
    });
  };

  const joinOpenRoom = (code: string) => {
    if (!auth.isConfigured) {
      auth.openAuthModal('signup', t('supabaseMissingHint'));
      return;
    }
    setRoomCode(code);
    update({ arena: 'online', onlineQueue: 'casual', onlineTab: 'casual' });
    void onOnlineStart({
      kind: 'join_room',
      playlist: 'casual',
      regions: prefs.regions,
      roomCode: code,
      mode: 'classic',
      difficulty: 'medium',
      questionsCount: 10,
      preferredSource: null,
    });
  };

  const chooseRoomSource = (source: Source) => {
    setRoomSource(source);
    setTab('online');
    go('menu');
  };

  const startOnline = (action: OnlineAction) => {
    // Defensivo: os botoes ficam `disabled` enquanto carrega, entao o clique nunca chega aqui.
    /* v8 ignore next -- @preserve */
    if (isLoading) return;

    const ranked = action === 'queue' || prefs.onlineTab === 'ranked';
    if (action === 'create_room' || action === 'create_casual') {
      if (!auth.isConfigured) {
        auth.openAuthModal('signup', t('supabaseMissingHint'));
        return;
      }
      setSetupKind(action === 'create_casual' ? 'casual' : 'friends');
      setTab('online');
      go('setup-room');
      return;
    }

    if (action === 'join_room') {
      if (!auth.isConfigured) {
        auth.openAuthModal('signup', t('supabaseMissingHint'));
        return;
      }
      update({ arena: 'online', onlineQueue: 'private', onlineTab: 'friends' });
      void onOnlineStart({
        kind: 'join_room',
        playlist: 'private',
        regions: prefs.regions,
        roomCode: roomCode.trim().toUpperCase(),
        mode: prefs.mode === 'artist' ? 'artist' : 'classic',
        difficulty: prefs.difficulty,
        questionsCount: prefs.questionsCount,
        preferredSource: null,
      });
      return;
    }

    if (ranked && auth.isGuest) {
      auth.openAuthModal('signup', t('rankedLockedGuestTitle'));
      return;
    }

    if (!auth.isConfigured) {
      auth.openAuthModal('signup', t('supabaseMissingHint'));
      return;
    }

    void onOnlineStart({
      kind: 'queue',
      playlist: 'duel_1v1',
      regions: prefs.regions,
      mode: prefs.rankedMode,
      difficulty: 'medium',
      questionsCount: prefs.rankedMode === 'marathon' ? 24 : 10,
      preferredSource: null,
    });
  };

  return (
    <div className="h-full min-h-0">
      {view === 'menu' && (
        <MainMenu
          level={level}
          tab={tab}
          onSolo={openSolo}
          onOnline={openOnline}
          onHistory={onOpenHistory}
          onStats={onOpenStats}
          onProfile={() => setShowProfile(true)}
          onRules={() => setShowRules(true)}
          settings={tab === 'online' ? undefined : <MatchSettingsFields prefs={prefs} onChange={update} fill />}
        >
          {tab === 'online' ? (
            <OnlineMenu
              embedded
              prefs={prefs}
              onPrefsChange={update}
              roomCode={roomCode}
              onRoomCodeChange={setRoomCode}
              isLoading={isLoading}
              onBack={() => openSolo()}
              onAction={startOnline}
              onJoinOpenRoom={joinOpenRoom}
            />
          ) : (
            <MusicPicker
              embedded
              prefs={prefs}
              onPrefsChange={update}
              taste={auth.taste}
              isLoading={isLoading}
              onBack={() => undefined}
              onConfirm={startGame}
              onOpenProfile={() => setShowProfile(true)}
            />
          )}
        </MainMenu>
      )}

      {view === 'setup-room' && (
        <MainMenu
          level={level}
          tab="online"
          onSolo={openSolo}
          onOnline={() => go('menu')}
          onHistory={onOpenHistory}
          onStats={onOpenStats}
          onProfile={() => setShowProfile(true)}
          onRules={() => setShowRules(true)}
          settings={
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <MatchSettingsFields prefs={prefs} onChange={update} fill />
              <section>
                <h3 className="font-display text-lg font-bold">{t('casualPlayers')}</h3>
                <p className="mb-2 text-xs font-semibold leading-snug opacity-70">{t('casualPlayersHint')}</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('casualPlayers')}>
                  {CASUAL_PLAYER_OPTIONS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      role="radio"
                      aria-checked={prefs.casualMaxPlayers === count}
                      aria-label={t('casualPlayerOption', { n: count })}
                      onClick={() => update({ casualMaxPlayers: count })}
                      className={`h-10 min-w-10 rounded-xl border-[3px] border-ink px-2 text-sm font-bold ${
                        prefs.casualMaxPlayers === count ? 'bg-candy-yellow' : 'bg-white'
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          }
        >
          <MusicPicker
            embedded
            room
            prefs={prefs}
            onPrefsChange={update}
            taste={auth.taste}
            isLoading={isLoading}
            initialSource={roomSource}
            onBack={() => go('menu')}
            onConfirm={confirmRoom}
            onOpenProfile={() => setShowProfile(true)}
          />
        </MainMenu>
      )}

      {view === 'pick-room' && (
        <MusicPicker
          room
          prefs={prefs}
          onPrefsChange={update}
          taste={auth.taste}
          isLoading={isLoading}
          initialSource={roomSource}
          onBack={() => {
            setTab('online');
            go('menu');
          }}
          onConfirm={chooseRoomSource}
          onOpenProfile={() => setShowProfile(true)}
        />
      )}

      <RulesModal isOpen={showRules} onClose={() => setShowRules(false)} />
      <Profile
        isOpen={showProfile}
        inspectUserId={inspectUserId}
        onClose={() => {
          setShowProfile(false);
          onClearInspectUser?.();
        }}
        onJoinFriendRoom={(code) => {
          update({ arena: 'online', onlineQueue: 'private', onlineTab: 'friends' });
          setRoomCode(code);
          setTab('online');
          setView('menu');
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
