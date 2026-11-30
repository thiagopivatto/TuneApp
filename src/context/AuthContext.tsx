import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { RealtimeChannel, Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  MusicTaste,
  PlayerRating,
  PresenceState,
  RankedPlaylist,
  RegionId,
  RoomInvite,
  UserProfile,
  detectDefaultRegion,
} from '../types/online';
import {
  computeUpdatedAffinities,
  createDefaultRatingsMap,
  fetchUserProfileBundle,
  loadLocalTaste,
  migrateLocalProgressIfNeeded,
  saveCloudMusicTaste,
  saveLocalTaste,
  updateCloudProfile,
} from '../services/profile';
import { syncSpotifyWithToken, syncYouTubeWithToken } from '../services/musicConnections';
import { GameSummary } from '../game/summary';

const GUEST_STORAGE_KEY = 'tuneapp.guest.v1';

interface GuestIdentity {
  id: string;
  displayName: string;
  avatarUrl: string;
  region: RegionId;
}

function loadOrCreateGuest(): GuestIdentity {
  const fallbackCode = Math.floor(1000 + Math.random() * 9000);
  const fallback: GuestIdentity = {
    id: `guest_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`,
    displayName: `Guest#${fallbackCode}`,
    avatarUrl: '🎧',
    region: detectDefaultRegion(),
  };
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = { ...fallback, ...(JSON.parse(raw) as Partial<GuestIdentity>) };
    return parsed;
  } catch {
    return fallback;
  }
}

export type SocialProvider = 'google' | 'spotify' | 'discord';

/** Le o erro que o Supabase/provedor anexa a URL quando o login social falha (query ou hash). */
function readOAuthError(): string | null {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const raw =
    query.get('error_description') || hash.get('error_description') || query.get('error') || hash.get('error');
  return raw || null;
}

interface PresencePayload {
  userId: string;
  status: PresenceState;
  roomCode?: string;
}

interface AuthContextValue {
  loading: boolean;
  isConfigured: boolean;
  isAuthenticated: boolean;
  isGuest: boolean;
  actorKey: string;
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  guest: GuestIdentity;
  displayName: string;
  avatarUrl: string;
  titleId: string;
  region: RegionId;
  ratings: Record<RankedPlaylist, PlayerRating>;
  taste: MusicTaste;
  onlinePresence: Record<string, { status: PresenceState; roomCode?: string }>;
  /** Sala em que este jogador está, quando a presença foi marcada. */
  selfRoom?: string;
  incomingInvite: RoomInvite | null;
  authModalOpen: boolean;
  authModalTab: 'signup' | 'signin';
  authModalReason: string | null;
  /** Erro devolvido pelo provedor ao voltar do login social (ex.: acesso negado), ou null. */
  authError: string | null;
  clearAuthError: () => void;
  openAuthModal: (tab?: 'signup' | 'signin', reason?: string) => void;
  closeAuthModal: () => void;
  dismissInvite: () => void;
  /** `needsConfirmation` = conta criada, mas o jogador precisa confirmar o e-mail antes de entrar. */
  signUpQuick: (input: { username: string; email: string; password: string }) => Promise<{ needsConfirmation: boolean }>;
  signInPassword: (input: { login: string; password: string }) => Promise<void>;
  signInSocial: (provider: SocialProvider, extraScopes?: string) => Promise<void>;
  continueAsGuest: (nickname?: string) => void;
  updateGuest: (patch: Partial<GuestIdentity>) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (
    patch: Partial<{
      username: string;
      displayName: string;
      avatarUrl: string;
      bannerId: string;
      titleId: string;
      bio: string;
      region: RegionId;
      country: string;
      achievements: string[];
    }>
  ) => Promise<void>;
  updateTaste: (next: MusicTaste) => Promise<void>;
  recordMatchTaste: (summary: GameSummary) => Promise<void>;
  setPresenceActivity: (status: PresenceState, roomCode?: string) => void;
  sendRoomInvite: (toUserId: string, roomCode: string, playlistLabel: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [guest, setGuest] = useState<GuestIdentity>(loadOrCreateGuest);
  const [ratings, setRatings] = useState<Record<RankedPlaylist, PlayerRating>>(() => createDefaultRatingsMap());
  const [taste, setTaste] = useState<MusicTaste>(loadLocalTaste);
  const [onlinePresence, setOnlinePresence] = useState<Record<string, { status: PresenceState; roomCode?: string }>>(
    {}
  );
  const [selfRoom, setSelfRoom] = useState<string | undefined>();
  const [incomingInvite, setIncomingInvite] = useState<RoomInvite | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'signup' | 'signin'>('signup');
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Voltando de um login social que falhou: guarda a mensagem e limpa a URL.
  useEffect(() => {
    const message = readOAuthError();
    if (!message) return;
    setAuthError(message);
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const socialChannelRef = useRef<RealtimeChannel | null>(null);
  const presenceActivityRef = useRef<{ status: PresenceState; roomCode?: string }>({ status: 'online' });

  const loadBundleForUser = useCallback(async (authUser: User) => {
    const bundle = await fetchUserProfileBundle(authUser.id);
    if (bundle.profile) {
      await migrateLocalProgressIfNeeded(authUser.id, bundle.profile);
      const refreshed = await fetchUserProfileBundle(authUser.id);
      setProfile(refreshed.profile);
      setRatings(refreshed.ratings);
      setTaste(refreshed.taste);
    } else {
      setProfile(null);
      setRatings(bundle.ratings);
      setTaste(bundle.taste);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        void loadBundleForUser(data.session.user).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      const nextUser = nextSession?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void loadBundleForUser(nextUser);
      } else {
        setProfile(null);
        setRatings(createDefaultRatingsMap());
        setTaste(loadLocalTaste());
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadBundleForUser]);

  /* --------- Auto-sincronizacao musical ao voltar de OAuth Spotify/YT ---- */
  useEffect(() => {
    const pending = localStorage.getItem('tuneapp.pending_music_oauth');
    const providerToken = session?.provider_token;
    if (!pending || !providerToken || !user) return;
    localStorage.removeItem('tuneapp.pending_music_oauth');
    void (async () => {
      try {
        const synced =
          pending === 'spotify'
            ? await syncSpotifyWithToken(providerToken, taste)
            : await syncYouTubeWithToken(providerToken, taste);
        setTaste(synced);
        await saveCloudMusicTaste(user.id, synced);
      } catch {
        // Ignora caso o provedor nao tenha retornado escopos musicais.
      }
    })();
  }, [session, user, taste]);

  /* ---------------- Canal Realtime global: Presenca + Convites ------------ */
  useEffect(() => {
    if (!supabase || !user) {
      setOnlinePresence({});
      return;
    }

    const channel = supabase.channel('tuneapp:social', {
      config: { presence: { key: user.id } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const raw = channel.presenceState<PresencePayload>();
        const map: Record<string, { status: PresenceState; roomCode?: string }> = {};
        for (const [uid, items] of Object.entries(raw)) {
          const latest = items[items.length - 1];
          if (latest) {
            map[uid] = { status: latest.status ?? 'online', roomCode: latest.roomCode };
          }
        }
        setOnlinePresence(map);
      })
      .on('broadcast', { event: 'room_invite' }, ({ payload }) => {
        const data = payload as RoomInvite & { toUserId?: string };
        if (data?.toUserId === user.id) {
          setIncomingInvite({
            id: data.id,
            fromUserId: data.fromUserId,
            fromName: data.fromName,
            fromAvatar: data.fromAvatar,
            roomCode: data.roomCode,
            playlistLabel: data.playlistLabel,
            sentAt: Date.now(),
          });
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            userId: user.id,
            status: presenceActivityRef.current.status,
            roomCode: presenceActivityRef.current.roomCode,
          });
        }
      });

    socialChannelRef.current = channel;
    return () => {
      socialChannelRef.current = null;
      if (supabase) void supabase.removeChannel(channel);
    };
  }, [user]);

  const setPresenceActivity = useCallback(
    (status: PresenceState, roomCode?: string) => {
      presenceActivityRef.current = { status, roomCode };
      setSelfRoom(roomCode);
      if (socialChannelRef.current && user) {
        void socialChannelRef.current.track({ userId: user.id, status, roomCode });
      }
    },
    [user]
  );

  const sendRoomInvite = useCallback(
    async (toUserId: string, roomCode: string, playlistLabel: string) => {
      if (!socialChannelRef.current || !user) return;
      const payload = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        toUserId,
        fromUserId: user.id,
        fromName: profile?.displayName ?? user.email ?? 'Player',
        fromAvatar: profile?.avatarUrl ?? '🎧',
        roomCode,
        playlistLabel,
        sentAt: Date.now(),
      };
      await socialChannelRef.current.send({
        type: 'broadcast',
        event: 'room_invite',
        payload,
      });
      const { saveNotice } = await import('../services/social');
      void saveNotice(toUserId, 'room_invite', payload);
    },
    [user, profile]
  );

  const openAuthModal = useCallback((tab: 'signup' | 'signin' = 'signup', reason?: string) => {
    setAuthModalTab(tab);
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
  }, []);

  const signUpQuick = useCallback(
    async ({ username, email, password }: { username: string; email: string; password: string }) => {
      if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
      const cleanHandle = username.trim().replace(/^@/, '').toLowerCase();
      if (cleanHandle.length < 3) throw new Error('INVALID_USERNAME');

      const { data: taken } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', cleanHandle)
        .maybeSingle();
      if (taken) throw new Error('USERNAME_TAKEN');

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            username: cleanHandle,
            display_name: username.trim().replace(/^@/, ''),
            avatar_url: guest.avatarUrl,
            region: guest.region,
          },
        },
      });
      if (error) throw new Error(error.message);

      // Com "Confirm email" ligado no Supabase nao ha sessao ate o jogador clicar no link do e-mail.
      if (!data.session) return { needsConfirmation: true };

      if (data.user) {
        await loadBundleForUser(data.user);
      }
      return { needsConfirmation: false };
    },
    [guest.avatarUrl, guest.region, loadBundleForUser]
  );

  const signInPassword = useCallback(async ({ login, password }: { login: string; password: string }) => {
    if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
    const typed = login.trim().replace(/^@/, '');
    let email = typed;
    if (!typed.includes('@')) {
      const { data, error } = await supabase.rpc('email_for_username', { p_username: typed });
      if (error || typeof data !== 'string' || data.length === 0) throw new Error('USERNAME_NOT_FOUND');
      email = data;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    setAuthModalOpen(false);
  }, []);

  /**
   * Login social de 1 clique: pede apenas os escopos BASICOS do provedor (os padroes do Supabase).
   * Escopos de musica (YouTube/Spotify) so sao pedidos quando o jogador conecta a plataforma no
   * perfil (services/musicConnections.startPlatformOAuth); pedir isso no login faz o Google bloquear
   * o app nao verificado e o Spotify (modo dev) recusar usuarios fora da lista.
   */
  const signInSocial = useCallback(async (provider: SocialProvider, extraScopes?: string) => {
    if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin,
        scopes: extraScopes,
      },
    });
    if (error) throw new Error(error.message);
  }, []);

  const updateGuest = useCallback((patch: Partial<GuestIdentity>) => {
    setGuest((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignora erro local.
      }
      return next;
    });
  }, []);

  const continueAsGuest = useCallback(
    (nickname?: string) => {
      if (nickname && nickname.trim().length >= 2) {
        updateGuest({ displayName: nickname.trim().slice(0, 20) });
      }
      setAuthModalOpen(false);
    },
    [updateGuest]
  );

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setProfile(null);
    setUser(null);
    setSession(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await loadBundleForUser(user);
  }, [user, loadBundleForUser]);

  const updateProfile = useCallback(
    async (
      patch: Partial<{
        username: string;
        displayName: string;
        avatarUrl: string;
        bannerId: string;
        titleId: string;
        bio: string;
        region: RegionId;
        country: string;
        achievements: string[];
      }>
    ) => {
      if (!user) {
        updateGuest({
          displayName: patch.displayName ?? guest.displayName,
          avatarUrl: patch.avatarUrl ?? guest.avatarUrl,
          region: patch.region ?? guest.region,
        });
        return;
      }
      const updated = await updateCloudProfile(user.id, patch);
      if (updated) setProfile(updated);
    },
    [user, updateGuest, guest]
  );

  const updateTaste = useCallback(
    async (next: MusicTaste) => {
      setTaste(next);
      if (user) {
        await saveCloudMusicTaste(user.id, next);
      } else {
        saveLocalTaste(next);
      }
    },
    [user]
  );

  const recordMatchTaste = useCallback(
    async (summary: GameSummary) => {
      const updated = computeUpdatedAffinities(summary, taste);
      await updateTaste(updated);
    },
    [taste, updateTaste]
  );

  const isAuthenticated = Boolean(user);
  const actorKey = user ? `user:${user.id}` : guest.id;
  const displayName = profile?.displayName ?? guest.displayName;
  const avatarUrl = profile?.avatarUrl ?? guest.avatarUrl;
  const titleId = profile?.titleId ?? 'rookie_listener';
  const region = profile?.region ?? guest.region;

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      isConfigured: isSupabaseConfigured,
      isAuthenticated,
      isGuest: !isAuthenticated,
      actorKey,
      user,
      session,
      profile,
      guest,
      displayName,
      avatarUrl,
      titleId,
      region,
      ratings,
      taste,
      onlinePresence,
      selfRoom,
      incomingInvite,
      authModalOpen,
      authModalTab,
      authModalReason,
      authError,
      clearAuthError,
      openAuthModal,
      closeAuthModal,
      dismissInvite: () => setIncomingInvite(null),
      signUpQuick,
      signInPassword,
      signInSocial,
      continueAsGuest,
      updateGuest,
      signOut,
      refreshProfile,
      updateProfile,
      updateTaste,
      recordMatchTaste,
      setPresenceActivity,
      sendRoomInvite,
    }),
    [
      loading,
      isAuthenticated,
      actorKey,
      user,
      session,
      profile,
      guest,
      displayName,
      avatarUrl,
      titleId,
      region,
      ratings,
      taste,
      onlinePresence,
      selfRoom,
      incomingInvite,
      authModalOpen,
      authModalTab,
      authModalReason,
      authError,
      clearAuthError,
      openAuthModal,
      closeAuthModal,
      signUpQuick,
      signInPassword,
      signInSocial,
      continueAsGuest,
      updateGuest,
      signOut,
      refreshProfile,
      updateProfile,
      updateTaste,
      recordMatchTaste,
      setPresenceActivity,
      sendRoomInvite,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
