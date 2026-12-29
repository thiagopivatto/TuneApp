import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { MotionConfig } from 'framer-motion';
import { GameMode, GameSettings, Source } from './types/game';
import { OnlineQueueType, RANKED_PLAYLISTS, RankedPlaylist, RegionId } from './types/online';
import Home, { OnlineLaunchRequest } from './components/Home';
import Game from './components/Game';
import GameOver from './components/GameOver';
import LoadingSpinner from './components/LoadingSpinner';
import Background from './components/Background';
import { Button, Card } from './components/ui';
import AuthModal from './components/auth/AuthModal';
import OnlineLobby from './components/online/OnlineLobby';
import OnlineGame from './components/online/OnlineGame';
import Profile from './components/Profile';
import StatsScreen from './components/stats/StatsScreen';
import { buildQuestions, getTracksForSource } from './services/music';
import { buildTasteCandidates } from './services/profile';
import { createRoom, fetchMatchBundle, joinRoom } from './online/matchmaking';
import { GameSession, GameSummary } from './game/summary';
import { GameRecordResult, addRecent, recordGame } from './storage/progress';
import { addHistoryEntry } from './storage/history';
import { buildHistoryEntry } from './game/historyEntry';
import { saveHistoryEntryCloud } from './services/history';
import { unlockAudio } from './audio/context';
import { audioEngine } from './audio/audioEngine';
import { VolumeProvider } from './context/VolumeContext';
import { invitesEnabled } from './components/home/SettingsSheet';
import Mark from './components/brand/Mark';
import AdminScreen from './components/admin/AdminScreen';
import { canOpenAdmin } from './services/admin';
import { supabase } from './lib/supabase';
import type { ActiveMatch } from './services/social';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { applyComfort, readReduceMotion, subscribeComfort } from './ui/comfort';

type Screen =
  | 'home'
  | 'loading'
  | 'playing'
  | 'online_lobby'
  | 'online_playing'
  | 'over';

interface ActiveLobbyState {
  mode: 'queue' | 'room';
  matchId: string | null;
  /** Fila real da sala (ranqueada, casual ou amigos); na busca em fila nunca é `private`. */
  queuePlaylist: OnlineQueueType;
  regions: RegionId[];
  preferredSource: Source | null;
  queueMode?: GameMode;
}

function AppContent() {
  const { t } = useLanguage();
  const auth = useAuth();

  const [screen, setScreen] = useState<Screen>('home');
  const [adminRoute, setAdminRoute] = useState(() => window.location.pathname === '/admin');
  const [session, setSession] = useState<GameSession | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [lobbyState, setLobbyState] = useState<ActiveLobbyState | null>(null);
  const [onlineMatchId, setOnlineMatchId] = useState<string | null>(null);
  const [lastOnlineReq, setLastOnlineReq] = useState<OnlineLaunchRequest | null>(null);
  const [result, setResult] = useState<{ summary: GameSummary; record: GameRecordResult; entryId: string } | null>(
    null
  );
  const [scoreDetails, setScoreDetails] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [inviteModalRoomCode, setInviteModalRoomCode] = useState<string | null>(null);

  // Erro devolvido pelo provedor social na URL (ex.: provider desativado) vira um aviso na tela.
  const { authError, clearAuthError } = auth;
  useEffect(() => {
    if (!authError) return;
    setError(t('authSocialReturnError', { reason: authError }));
    clearAuthError();
  }, [authError, clearAuthError, t]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(timer);
  }, [error]);

  const handleOnlineStart = useCallback(
    async (req: OnlineLaunchRequest) => {
      if (auth.profile?.banned) {
        setError(t('bannedNotice'));
        return;
      }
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
          // A fila real da sala: ranqueada usa a fila escolhida; as demais são casual ou amigos.
          const roomPlaylist =
            req.ranked && RANKED_PLAYLISTS.includes(req.playlist as RankedPlaylist)
              ? (req.playlist as RankedPlaylist)
              : req.playlist === 'casual'
                ? 'casual'
                : 'private';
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
            maxPlayers: req.maxPlayers,
            listed: req.listed,
            playlist: roomPlaylist,
            isRanked: req.ranked === true,
            settings: req.settings,
          });
          setLobbyState({
            mode: 'room',
            matchId: id,
            queuePlaylist: roomPlaylist === 'private' ? 'casual' : roomPlaylist,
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
            queuePlaylist: req.playlist,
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
          queueMode: req.mode,
        });
        setScreen('online_lobby');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setError(
          msg.includes('BANNED')
            ? t('bannedNotice')
            : msg.includes('ROOM_NOT_FOUND')
              ? t('roomNotFoundError')
              : msg.includes('AUTH_REQUIRED_FOR_RANKED')
                ? t('rankedLockedGuestTitle')
                : msg.includes('RANKED_ROOM_UNAVAILABLE')
                  ? t('rankedRoomUnavailable')
                  : t('startGameError')
        );
        setScreen('home');
      }
    },
    [auth, t]
  );

  /* ---- Auto-entrar por link compartilhado /CODIGO (e legado ?room=CODIGO) ---- */
  useEffect(() => {
    if (auth.loading) return;
    const params = new URLSearchParams(window.location.search);
    const queryRoom = params.get('room');
    const pathRoom = window.location.pathname.match(/^\/([A-Za-z0-9]{4,8})\/?$/)?.[1];
    const roomParam = queryRoom ?? (pathRoom && pathRoom.toLowerCase() !== 'admin' ? pathRoom : null);
    if (!roomParam) return;

    if (queryRoom) window.history.replaceState({}, '', window.location.pathname);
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
    if (auth.profile?.banned) {
      setError(t('bannedNotice'));
      return;
    }
    unlockAudio();

    try {
      setScreen('loading');
      setError(null);

      const loaded = await getTracksForSource(source, settings.mode, auth.taste);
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

  /** Reabre a MESMA sala (mesmo id, código e jogadores) no lobby. Devolve false se não deu. */
  const returnToLobby = async (source: Source): Promise<boolean> => {
    const matchId = result?.summary.online?.matchId;
    if (matchId && supabase) {
      const bundle = await Promise.resolve().then(() => fetchMatchBundle(matchId)).catch(() => null);
      if (bundle?.match?.status === 'lobby') {
        setLobbyState({
          mode: 'room',
          matchId,
          queuePlaylist: result?.summary.online?.playlist ?? 'casual',
          regions: [auth.region],
          preferredSource: source,
        });
        setResult(null);
        setScreen('online_lobby');
        return true;
      }
      const { error } = await supabase.rpc('rematch_match', {
        p_match_id: matchId,
        p_actor_key: auth.actorKey,
        p_source: source,
      });
      if (!error) {
        setLobbyState({
          mode: 'room',
          matchId,
          queuePlaylist: result?.summary.online?.playlist ?? 'casual',
          regions: [auth.region],
          preferredSource: source,
        });
        setResult(null);
        setScreen('online_lobby');
        return true;
      }
      setError(t('startGameError'));
    }
    return false;
  };

  const handleRematch = async (source: Source) => {
    if (await returnToLobby(source)) return;
    // Com partida online existente, nao cria outra sala silenciosamente: o erro
    // ja foi mostrado e a tela de resultados continua disponivel para tentar de novo.
    if (!result?.summary.online && lastOnlineReq) {
      await handleOnlineStart({ ...lastOnlineReq, preferredSource: source });
    }
  };

  const handlePlayAgain = async () => {
    const summary = result?.summary;
    if (summary?.online) {
      // "Voltar para o lobby": mesma sala, mesmo código e mesmos jogadores, com a música atual.
      if (await returnToLobby(summary.session.source)) return;
      return Promise.resolve();
    }
    if (!session) return Promise.resolve();
    return startGame(session.source, session.settings, 'over');
  };

  const handleFinish = useCallback(
    (summary: GameSummary) => {
      const record = recordGame(summary);
      void auth.recordMatchTaste(summary);
      const entry = buildHistoryEntry(summary);
      addHistoryEntry(entry);
      if (auth.isAuthenticated && auth.user) void saveHistoryEntryCloud(auth.user.id, entry);
      if (auth.isAuthenticated && record.newAchievements.length > 0) {
        const merged = Array.from(new Set([...(auth.profile?.achievements ?? []), ...record.progress.achievements]));
        void auth.updateProfile({ achievements: merged });
      }
      setResult({ summary, record, entryId: entry.id });
      setScreen('over');
    },
    [auth]
  );

  const resumeMatch = (match: ActiveMatch) => {
    audioEngine.stopAll();
    if (match.status === 'playing') {
      setOnlineMatchId(match.id);
      setScreen('online_playing');
      return;
    }
    setLobbyState({
      mode: 'room',
      matchId: match.id,
      queuePlaylist: match.playlist as OnlineQueueType,
      regions: [match.region],
      preferredSource: null,
      queueMode: match.mode,
    });
    setScreen('online_lobby');
  };

  const handleHome = useCallback(() => {
    audioEngine.stopAll();
    if (/^\/[A-Za-z0-9]{4,8}\/?$/.test(window.location.pathname) && window.location.pathname !== '/admin') {
      window.history.replaceState({}, '', '/');
    }
    auth.setPresenceActivity('online');
    setScreen('home');
    setSession(null);
    setLobbyState(null);
    setOnlineMatchId(null);
    setResult(null);
    setError(null);
    setScoreDetails(null);
  }, [auth]);

  const showAdmin = adminRoute && canOpenAdmin(auth.profile);

  return (
    <div className="relative h-screen-safe overflow-hidden">
      <Background />
      <div className="relative z-10 h-full">
        {showAdmin ? (
          <AdminScreen
            onClose={() => {
              window.history.replaceState({}, '', '/');
              setAdminRoute(false);
            }}
          />
        ) : screen === 'home' && (
          <Home
            onGameStart={handleGameStart}
            onOnlineStart={handleOnlineStart}
            isLoading={false}
            onResumeMatch={resumeMatch}
            inspectUserId={inspectUserId}
            onClearInspectUser={() => setInspectUserId(null)}
          />
        )}

        {screen === 'loading' && (
          <div className="bento-screen h-full flex flex-col items-center justify-center gap-4 px-6">
            <div className="bento-panel flex flex-col items-center gap-3 px-10 py-8 text-white">
              <Mark light />
              <LoadingSpinner size="large" />
              <p className="font-display text-xl font-semibold text-white text-outline">{t('loading')}</p>
            </div>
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
            queueMode={lobbyState.queueMode ?? 'classic'}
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

        {screen === 'over' && result && scoreDetails && (
          <StatsScreen
            onBack={() => setScoreDetails(null)}
            initialEntryId={scoreDetails}
            closeDetailToParent
          />
        )}

        {screen === 'over' && result && !scoreDetails && (
          <GameOver
            summary={result.summary}
            record={result.record}
            onPlayAgain={handlePlayAgain}
            onRematch={(source) => void handleRematch(source)}
            onPlaySource={(source) => {
              if (!session) return Promise.resolve();
              return startGame(source, session.settings, 'over');
            }}
            onBackToHome={handleHome}
            onInspectProfile={(uid) => setInspectUserId(uid)}
            onViewDetails={() => setScoreDetails(result.entryId)}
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
      {auth.incomingInvite && invitesEnabled() && (
        <Card
          tone="white"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-xs flex items-center gap-3 !p-3"
        >
          <span className="text-3xl">
            {auth.incomingInvite.fromAvatar.startsWith('http') ? '🎧' : auth.incomingInvite.fromAvatar}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="font-display font-semibold truncate">{auth.incomingInvite.fromName}</div>
            <div className="text-xs font-semibold opacity-70 truncate">
              {t('invitedYouToRoom')} ({auth.incomingInvite.roomCode})
            </div>
          </div>
          <Button
            variant="green"
            size="sm"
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
          >
            {t('joinRoomBtn')}
          </Button>
          <button
            type="button"
            onClick={auth.dismissInvite}
            className="min-h-[2.75rem] min-w-[2.75rem] text-sm font-bold opacity-60 hover:opacity-100"
          >
            ✕
          </button>
        </Card>
      )}

      {error && (
        <div
          role="alert"
          className="fixed top-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 bg-candy-red text-white px-4 py-3 rounded-2xl border-[3px] border-ink shadow-pop flex items-center justify-between gap-3"
        >
          <span className="text-sm font-bold">⚠️ {error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label={t('cancel')}
            className="min-h-[2.75rem] min-w-[2.75rem] font-display font-bold text-xl leading-none"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function App() {
  const reduceMotion = useSyncExternalStore(subscribeComfort, readReduceMotion, () => false);

  useEffect(() => {
    applyComfort();
  }, []);

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <LanguageProvider>
        <VolumeProvider>
          <AuthProvider>
            <AppContent />
          </AuthProvider>
        </VolumeProvider>
      </LanguageProvider>
    </MotionConfig>
  );
}

export default App;
