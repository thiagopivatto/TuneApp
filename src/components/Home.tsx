import { useEffect, useState } from 'react';
import { Difficulty, GameMode, GameSettings, Source } from '../types/game';
import { OnlineQueueType, RegionId, RoomSettings } from '../types/online';
import { levelFromScore } from '../game/scoring';
import { loadProgress } from '../storage/progress';
import MainMenu, { HomeTab } from './home/MainMenu';
import MusicPicker from './home/MusicPicker';
import OnlineMenu, { OnlineAction } from './home/OnlineMenu';
import SetupWizard from './home/SetupWizard';
import { PREFS_KEY, StoredPrefs, loadPrefs, roomSettingsFromPrefs } from './home/prefs';
import RulesModal from './RulesModal';
import Profile from './Profile';
import StatsScreen from './stats/StatsScreen';
import HomePulse from './home/HomePulse';
import SettingsSheet from './home/SettingsSheet';
import type { ActiveMatch } from '../services/social';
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
  /** Sala ranqueada criada pelo jogador (`playlist` é a fila ranqueada). */
  ranked?: boolean;
  /** Ajustes do solo que a sala respeita (alternativas, capa, trecho, tempo da maratona). */
  settings?: RoomSettings;
}

interface Props {
  onGameStart: (source: Source, settings: GameSettings) => Promise<void>;
  onOnlineStart: (request: OnlineLaunchRequest) => Promise<void>;
  isLoading: boolean;
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
  onResumeMatch?: (match: ActiveMatch) => void;
}

/** menu = inicio; setup-room = tipos e ajustes depois de criar; pick-room = musica ja na sala. */
type View = 'menu' | 'setup-room' | 'pick-room';

export default function Home({
  onGameStart,
  onOnlineStart,
  isLoading,
  inspectUserId = null,
  onClearInspectUser,
  onResumeMatch,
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
  const [showStats, setShowStats] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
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
    setShowStats(false);
    setTab('solo');
    setView('menu');
    update({ arena: 'local', multiplayer: 'solo' });
  };

  const openOnline = () => {
    playTransitionSound(volume, isMuted);
    setShowStats(false);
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
      // Só entra o que muda o jogo: o padrão continua sendo a partida de sempre.
      ...(prefs.powerUps ? { powerUps: true } : {}),
      ...(prefs.hideCover ? { hideCover: true } : {}),
      ...(prefs.choices !== 4 ? { choices: prefs.choices } : {}),
      ...(prefs.snippetStart !== 'start' ? { snippetStart: prefs.snippetStart } : {}),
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
      settings: roomSettingsFromPrefs({ ...prefs, mode }),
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

    const ranked = action === 'queue' || action === 'create_ranked' || prefs.onlineTab === 'ranked';
    if (action === 'create_ranked') {
      if (auth.isGuest) {
        auth.openAuthModal('signup', t('rankedLockedGuestTitle'));
        return;
      }
      if (!auth.isConfigured) {
        auth.openAuthModal('signup', t('supabaseMissingHint'));
        return;
      }
      void onOnlineStart({
        kind: 'create_room',
        playlist: prefs.rankedPlaylist,
        ranked: true,
        regions: prefs.regions,
        roomCode: '',
        mode: prefs.rankedMode,
        difficulty: 'medium',
        questionsCount: prefs.rankedMode === 'marathon' ? 24 : 10,
        preferredSource: null,
        maxPlayers: prefs.rankedPlaylist === 'arena_ffa' ? prefs.casualMaxPlayers : undefined,
      });
      return;
    }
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
      // Na aba Ranqueado o código é de uma sala ranqueada: a aba não muda.
      update(
        prefs.onlineTab === 'ranked'
          ? { arena: 'online' }
          : { arena: 'online', onlineQueue: 'private', onlineTab: 'friends' }
      );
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
      playlist: prefs.rankedPlaylist,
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
          onStats={() => {
            setView('menu');
            setShowStats(true);
          }}
          onSettings={() => setShowSettings(true)}
          onProfile={() => setShowProfile(true)}
          hideTabs={showStats}
        >
          {showStats ? (
            <StatsScreen onBack={() => setShowStats(false)} />
          ) : tab === 'online' ? (
            <>
              <HomePulse onResume={(match) => onResumeMatch?.(match)} />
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
              onJoinFriendRoom={(code) =>
                void onOnlineStart({
                  kind: 'join_room',
                  playlist: 'private',
                  regions: prefs.regions,
                  roomCode: code,
                  mode: prefs.mode,
                  difficulty: prefs.difficulty,
                  questionsCount: prefs.questionsCount,
                  preferredSource: null,
                })
              }
            />
            </>
          ) : (
            <>
              <HomePulse onResume={(match) => onResumeMatch?.(match)} />
              <SetupWizard
                prefs={prefs}
                onChange={update}
                taste={auth.taste}
                isLoading={isLoading}
                onStart={startGame}
                onOpenProfile={() => setShowProfile(true)}
              />
            </>
          )}
        </MainMenu>
      )}

      {view === 'setup-room' && (
        <MainMenu
          level={level}
          tab="online"
          onSolo={openSolo}
          onOnline={() => {
            setShowStats(false);
            go('menu');
          }}
          onStats={() => {
            setView('menu');
            setShowStats(true);
          }}
          onSettings={() => setShowSettings(true)}
          onProfile={() => setShowProfile(true)}
        >
          <SetupWizard
            room
            prefs={prefs}
            onChange={update}
            taste={auth.taste}
            isLoading={isLoading}
            onStart={confirmRoom}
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
      <SettingsSheet
        open={showSettings}
        onClose={() => setShowSettings(false)}
        onOpenProfile={() => setShowProfile(true)}
        onRules={() => setShowRules(true)}
      />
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
