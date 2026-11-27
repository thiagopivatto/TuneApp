import { useCallback, useEffect, useState } from 'react';
import { GameSettings, Source } from './types/game';
import { OnlineQueueType, RegionId } from './types/online';
import Home, { OnlineLaunchRequest } from './components/Home';
import Game from './components/Game';
import GameOver from './components/GameOver';
import LoadingSpinner from './components/LoadingSpinner';
import Background from './components/Background';
import AuthModal from './components/auth/AuthModal';
import OnlineLobby from './components/online/OnlineLobby';
import OnlineGame from './components/online/OnlineGame';
import Profile from './components/Profile';
import { buildQuestions, getTracksForSource } from './services/music';
import { buildTasteCandidates } from './services/profile';
import { createRoom, joinRoom } from './online/matchmaking';
import { GameSession, GameSummary } from './game/summary';
import { GameRecordResult, addRecent, recordGame } from './storage/progress';
import { unlockAudio } from './audio/context';
import { audioEngine } from './audio/audioEngine';
import { VolumeProvider } from './context/VolumeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';

type Screen = 'home' | 'loading' | 'playing' | 'online_lobby' | 'online_playing' | 'over';

interface ActiveLobbyState {
  mode: 'queue' | 'room';
  matchId: string | null;
  queuePlaylist: Exclude<OnlineQueueType, 'private'>;
  regions: RegionId[];
  preferredSource: Source | null;
}

function AppContent() {
  const { t } = useLanguage();
  const auth = useAuth();

  const [screen, setScreen] = useState<Screen>('home');
  const [session, setSession] = useState<GameSession | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [lobbyState, setLobbyState] = useState<ActiveLobbyState | null>(null);
  const [onlineMatchId, setOnlineMatchId] = useState<string | null>(null);
  const [lastOnlineReq, setLastOnlineReq] = useState<OnlineLaunchRequest | null>(null);
  const [result, setResult] = useState<{ summary: GameSummary; record: GameRecordResult } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [inviteModalRoomCode, setInviteModalRoomCode] = useState<string | null>(null);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(timer);
  }, [error]);

  const handleOnlineStart = useCallback(
    async (req: OnlineLaunchRequest) => {
      unlockAudio();
      setError(null);
      setLastOnlineReq(req);

      if (!auth.isConfigured) {
        auth.openAuthModal('signup', t('supabaseMissingHint'));
        return;
      }

      const tasteCandidates = buildTasteCandidates(auth.taste);

      try {
        if (req.kind === 'create_room') {
          setScreen('loading');
          const id = await createRoom({
            actorKey: auth.actorKey,
            displayName: auth.displayName,
            avatarUrl: auth.avatarUrl,
            titleId: auth.titleId,
            region: req.regions[0] ?? auth.region,
            mode: req.mode,
            difficulty: req.difficulty,
            questionsCount: req.questionsCount,
            tasteCandidates,
          });
          setLobbyState({
            mode: 'room',
            matchId: id,
            queuePlaylist: 'casual',
            regions: req.regions,
            preferredSource: req.preferredSource,
          });
          setScreen('online_lobby');
          return;
        }

        if (req.kind === 'join_room') {
          if (!req.roomCode) return;
          setScreen('loading');
          const id = await joinRoom({
            code: req.roomCode,
            actorKey: auth.actorKey,
            displayName: auth.displayName,
            avatarUrl: auth.avatarUrl,
            titleId: auth.titleId,
          });
          setLobbyState({
            mode: 'room',
            matchId: id,
            queuePlaylist: 'casual',
            regions: req.regions,
            preferredSource: null,
          });
          setScreen('online_lobby');
          return;
        }

        setLobbyState({
          mode: 'queue',
          matchId: null,
          queuePlaylist: req.playlist === 'private' ? 'casual' : req.playlist,
          regions: req.regions,
          preferredSource: null,
        });
        setScreen('online_lobby');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setError(msg.includes('ROOM_NOT_FOUND') ? t('roomNotFoundError') : t('startGameError'));
        setScreen('home');
      }
    },
    [auth, t]
  );

  /* --------- Auto-entrar quando abrir link compartilhado ?room=CODIGO ----- */
  useEffect(() => {
    if (auth.loading) return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (!roomParam) return;

    window.history.replaceState({}, '', window.location.pathname);
    if (auth.isConfigured) {
      void handleOnlineStart({
        kind: 'join_room',
        playlist: 'private',
        regions: [auth.region],
        roomCode: roomParam.trim().toUpperCase(),
        mode: 'classic',
        difficulty: 'medium',
        questionsCount: 10,
        preferredSource: null,
      });
    }
  }, [auth.loading, auth.isConfigured, auth.region, handleOnlineStart]);

  const startGame = async (source: Source, settings: GameSettings, fallback: 'home' | 'over') => {
    unlockAudio();

    try {
      setScreen('loading');
      setError(null);

      const loaded = await getTracksForSource(source, settings.mode);
      const { questions, spares } = buildQuestions(loaded.tracks, settings);

      setSession({ source, label: loaded.label, image: loaded.image, settings, questions, spares });
      setGameKey((key) => key + 1);
      addRecent(source);
      setScreen('playing');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      const message =
        code === 'NOT_ENOUGH_TRACKS'
          ? t('notEnoughTracks')
          : code === 'NOT_ENOUGH_ARTISTS'
            ? t('notEnoughArtists')
            : t('startGameError');
      setError(message);
      setScreen(fallback);
    }
  };

  const handleGameStart = (source: Source, settings: GameSettings) => startGame(source, settings, 'home');

  const handlePlayAgain = () => {
    if (result?.summary.online && lastOnlineReq) {
      return handleOnlineStart(
        lastOnlineReq.kind === 'join_room' ? { ...lastOnlineReq, kind: 'queue', playlist: 'casual' } : lastOnlineReq
      );
    }
    if (!session) return Promise.resolve();
    return startGame(session.source, session.settings, 'over');
  };

  const handleFinish = useCallback(
    (summary: GameSummary) => {
      const record = recordGame(summary);
      void auth.recordMatchTaste(summary);
      if (auth.isAuthenticated && record.newAchievements.length > 0) {
        const merged = Array.from(new Set([...(auth.profile?.achievements ?? []), ...record.progress.achievements]));
        void auth.updateProfile({ achievements: merged });
      }
      setResult({ summary, record });
      setScreen('over');
    },
    [auth]
  );

  const handleHome = useCallback(() => {
    audioEngine.stopAll();
    auth.setPresenceActivity('online');
    setScreen('home');
    setSession(null);
    setLobbyState(null);
    setOnlineMatchId(null);
    setResult(null);
    setError(null);
  }, [auth]);

  return (
    <div className="relative h-screen-safe overflow-hidden">
      <Background />
      <div className="relative z-10 h-full">
        {screen === 'home' && (
          <Home
            onGameStart={handleGameStart}
            onOnlineStart={handleOnlineStart}
            isLoading={false}
            inspectUserId={inspectUserId}
            onClearInspectUser={() => setInspectUserId(null)}
          />
        )}

        {screen === 'loading' && (
          <div className="h-full flex flex-col items-center justify-center gap-4 font-['Outfit']">
            <LoadingSpinner size="large" />
            <p className="text-[#4ff4f9] text-lg">{t('loading')}</p>
          </div>
        )}

        {screen === 'online_lobby' && lobbyState && (
          <OnlineLobby
            mode={lobbyState.mode}
            initialMatchId={lobbyState.matchId}
            queuePlaylist={lobbyState.queuePlaylist}
            regions={lobbyState.regions}
            tasteCandidates={buildTasteCandidates(auth.taste)}
            preferredSource={lobbyState.preferredSource}
            onMatchPlaying={(mId) => {
              setOnlineMatchId(mId);
              setScreen('online_playing');
            }}
            onCancel={handleHome}
            onOpenFriendsInvite={(code) => setInviteModalRoomCode(code)}
            onInspectProfile={(uid) => setInspectUserId(uid)}
          />
        )}

        {screen === 'online_playing' && onlineMatchId && (
          <OnlineGame matchId={onlineMatchId} onFinish={handleFinish} onQuit={handleHome} />
        )}

        {screen === 'playing' && session && (
          <Game key={gameKey} session={session} onFinish={handleFinish} onQuit={handleHome} />
        )}

        {screen === 'over' && result && (
          <GameOver
            summary={result.summary}
            record={result.record}
            onPlayAgain={handlePlayAgain}
            onBackToHome={handleHome}
            onInspectProfile={(uid) => setInspectUserId(uid)}
          />
        )}
      </div>

      {/* Perfil aberto fora da Home (no Lobby ou GameOver) */}
      {screen !== 'home' && (inspectUserId !== null || inviteModalRoomCode !== null) && (
        <Profile
          isOpen
          inspectUserId={inspectUserId}
          activeRoomCode={inviteModalRoomCode}
          onClose={() => {
            setInspectUserId(null);
            setInviteModalRoomCode(null);
          }}
        />
      )}

      <AuthModal />

      {/* Toast em tempo real de convite de sala */}
      {auth.incomingInvite && (
        <div className="fixed bottom-4 right-4 z-50 max-w-xs w-full p-3 rounded-2xl bg-[#0f1729]/95 border border-[#4ff4f9] shadow-2xl font-['Outfit'] flex items-center gap-3">
          <span className="text-2xl">
            {auth.incomingInvite.fromAvatar.startsWith('http') ? '🎧' : auth.incomingInvite.fromAvatar}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-xs font-extrabold text-white truncate">{auth.incomingInvite.fromName}</div>
            <div className="text-[0.7rem] text-[#4ff4f9] truncate">
              {t('invitedYouToRoom')} ({auth.incomingInvite.roomCode})
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const code = auth.incomingInvite!.roomCode;
              auth.dismissInvite();
              void handleOnlineStart({
                kind: 'join_room',
                playlist: 'private',
                regions: [auth.region],
                roomCode: code,
                mode: 'classic',
                difficulty: 'medium',
                questionsCount: 10,
                preferredSource: null,
              });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#4ff4f9] text-[#0f1729] text-xs font-extrabold"
          >
            {t('joinRoomBtn')}
          </button>
          <button
            type="button"
            onClick={auth.dismissInvite}
            className="text-xs text-[#ffffff80] hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="fixed top-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 bg-red-500/95 text-white px-5 py-3 rounded-xl shadow-lg flex items-center justify-between gap-4 font-['Outfit']"
        >
          <span className="text-sm font-medium">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label={t('cancel')}
            className="text-white/80 hover:text-white font-bold text-lg leading-none"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <LanguageProvider>
      <VolumeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </VolumeProvider>
    </LanguageProvider>
  );
}

export default App;
