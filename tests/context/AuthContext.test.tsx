// Regressao do AuthContext: modo sem Supabase (convidado) e modo configurado (sessao, perfil, realtime).
import { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import type { GameSummary } from '../../src/game/summary';
import type { MusicTaste, RoomInvite } from '../../src/types/online';
import { detectDefaultRegion } from '../../src/types/online';
import {
  FakeSupabase,
  createFakeSupabase,
  makeProfile,
  makeRatings,
  makeSession,
  makeTaste,
  makeUser,
  supabaseHolder,
} from '../helpers/g6-fakeSupabase';

vi.mock('../../src/lib/supabase', async () => {
  const { supabaseHolder: holder } = await import('../helpers/g6-fakeSupabase');
  return {
    get isSupabaseConfigured() {
      return holder.configured;
    },
    get supabase() {
      return holder.client;
    },
  };
});

const svc = vi.hoisted(() => ({
  computeUpdatedAffinities: vi.fn(),
  createDefaultRatingsMap: vi.fn(),
  fetchUserProfileBundle: vi.fn(),
  loadLocalTaste: vi.fn(),
  migrateLocalProgressIfNeeded: vi.fn(),
  saveCloudMusicTaste: vi.fn(),
  saveLocalTaste: vi.fn(),
  updateCloudProfile: vi.fn(),
  syncSpotifyWithToken: vi.fn(),
  syncYouTubeWithToken: vi.fn(),
}));

vi.mock('../../src/services/profile', () => ({
  computeUpdatedAffinities: svc.computeUpdatedAffinities,
  createDefaultRatingsMap: svc.createDefaultRatingsMap,
  fetchUserProfileBundle: svc.fetchUserProfileBundle,
  loadLocalTaste: svc.loadLocalTaste,
  migrateLocalProgressIfNeeded: svc.migrateLocalProgressIfNeeded,
  saveCloudMusicTaste: svc.saveCloudMusicTaste,
  saveLocalTaste: svc.saveLocalTaste,
  updateCloudProfile: svc.updateCloudProfile,
}));

vi.mock('../../src/services/musicConnections', () => ({
  syncSpotifyWithToken: svc.syncSpotifyWithToken,
  syncYouTubeWithToken: svc.syncYouTubeWithToken,
}));

const GUEST_KEY = 'tuneapp.guest.v1';
const LOCAL_TASTE = makeTaste('guest', 'local');
const DEFAULT_RATINGS = makeRatings(0);

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

let fake: FakeSupabase;

function configure(session: Session | null = null) {
  fake = createFakeSupabase();
  fake.state.session = session;
  supabaseHolder.configured = true;
  supabaseHolder.client = fake.client;
}

function mountAuth() {
  return renderHook(() => useAuth(), { wrapper });
}

async function mountLoaded() {
  const hook = mountAuth();
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

beforeEach(() => {
  supabaseHolder.configured = false;
  supabaseHolder.client = null;
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.createDefaultRatingsMap.mockImplementation(() => DEFAULT_RATINGS);
  svc.loadLocalTaste.mockImplementation(() => LOCAL_TASTE);
  svc.fetchUserProfileBundle.mockImplementation(async (id: string) => ({
    profile: null,
    ratings: makeRatings(1),
    taste: makeTaste(id, 'cloud'),
  }));
  svc.migrateLocalProgressIfNeeded.mockResolvedValue(undefined);
  svc.saveCloudMusicTaste.mockResolvedValue(undefined);
  svc.updateCloudProfile.mockResolvedValue(null);
});

describe('useAuth fora do provider', () => {
  it('lanca erro explicativo', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside AuthProvider');
    spy.mockRestore();
  });
});

describe('AuthProvider sem Supabase (modo convidado)', () => {
  it('nao fica em loading e expõe identidade de convidado persistida', () => {
    const { result } = mountAuth();
    const a = result.current;
    expect(a.loading).toBe(false);
    expect(a.isConfigured).toBe(false);
    expect(a.isAuthenticated).toBe(false);
    expect(a.isGuest).toBe(true);
    expect(a.user).toBeNull();
    expect(a.session).toBeNull();
    expect(a.profile).toBeNull();
    expect(a.guest.displayName).toMatch(/^Guest#\d{4}$/);
    expect(a.guest.id).toMatch(/^guest_/);
    expect(a.guest.avatarUrl).toBe('🎧');
    expect(a.actorKey).toBe(a.guest.id);
    expect(a.displayName).toBe(a.guest.displayName);
    expect(a.avatarUrl).toBe('🎧');
    expect(a.region).toBe(detectDefaultRegion());
    expect(a.titleId).toBe('rookie_listener');
    expect(a.ratings).toBe(DEFAULT_RATINGS);
    expect(a.taste).toBe(LOCAL_TASTE);
    expect(a.onlinePresence).toEqual({});
    expect(a.incomingInvite).toBeNull();
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!)).toEqual(a.guest);
  });

  it('reaproveita convidado salvo, completando campos ausentes com o padrao', () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ id: 'guest_x', displayName: 'Maria' }));
    const { result } = mountAuth();
    expect(result.current.guest.id).toBe('guest_x');
    expect(result.current.displayName).toBe('Maria');
    expect(result.current.avatarUrl).toBe('🎧');
    expect(result.current.actorKey).toBe('guest_x');
  });

  it('usa identidade nova quando o JSON salvo esta corrompido', () => {
    localStorage.setItem(GUEST_KEY, '{nao-e-json');
    const { result } = mountAuth();
    expect(result.current.guest.displayName).toMatch(/^Guest#\d{4}$/);
  });

  it('nao quebra quando o localStorage falha ao salvar o convidado', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const { result } = mountAuth();
    expect(result.current.guest.id).toMatch(/^guest_/);
    act(() => result.current.updateGuest({ displayName: 'Zed' }));
    expect(result.current.displayName).toBe('Zed');
    spy.mockRestore();
  });

  it('updateGuest faz merge e persiste', () => {
    const { result } = mountAuth();
    act(() => result.current.updateGuest({ displayName: 'Nova', region: 'ASIA' }));
    expect(result.current.guest.displayName).toBe('Nova');
    expect(result.current.region).toBe('ASIA');
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!)).toMatchObject({ displayName: 'Nova', region: 'ASIA' });
  });

  it('continueAsGuest salva apelido (trim + max 20) e fecha o modal', () => {
    const { result } = mountAuth();
    act(() => result.current.openAuthModal('signin', 'motivo'));
    act(() => result.current.continueAsGuest('   ' + 'x'.repeat(30) + '  '));
    expect(result.current.guest.displayName).toBe('x'.repeat(20));
    expect(result.current.authModalOpen).toBe(false);
  });

  it('continueAsGuest ignora apelido curto ou ausente, mas fecha o modal', () => {
    const { result } = mountAuth();
    const original = result.current.guest.displayName;
    act(() => result.current.openAuthModal());
    act(() => result.current.continueAsGuest(' a '));
    expect(result.current.guest.displayName).toBe(original);
    expect(result.current.authModalOpen).toBe(false);
    act(() => result.current.openAuthModal());
    act(() => result.current.continueAsGuest());
    expect(result.current.guest.displayName).toBe(original);
    expect(result.current.authModalOpen).toBe(false);
  });

  it('openAuthModal/closeAuthModal controlam aba, motivo e visibilidade', () => {
    const { result } = mountAuth();
    expect(result.current.authModalOpen).toBe(false);
    expect(result.current.authModalTab).toBe('signup');
    act(() => result.current.openAuthModal());
    expect(result.current.authModalOpen).toBe(true);
    expect(result.current.authModalTab).toBe('signup');
    expect(result.current.authModalReason).toBeNull();
    act(() => result.current.openAuthModal('signin', 'Ranked exige conta'));
    expect(result.current.authModalTab).toBe('signin');
    expect(result.current.authModalReason).toBe('Ranked exige conta');
    act(() => result.current.closeAuthModal());
    expect(result.current.authModalOpen).toBe(false);
    expect(result.current.authModalReason).toBeNull();
  });

  it('signUpQuick, signInPassword e signInSocial rejeitam com SUPABASE_NOT_CONFIGURED', async () => {
    const { result } = mountAuth();
    await expect(result.current.signUpQuick({ username: 'abc', email: 'a@b.c', password: '123456' })).rejects.toThrow(
      'SUPABASE_NOT_CONFIGURED'
    );
    await expect(result.current.signInPassword({ login: 'a@b.c', password: '123456' })).rejects.toThrow(
      'SUPABASE_NOT_CONFIGURED'
    );
    await expect(result.current.signInSocial('google')).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
  });

  it('signOut sem Supabase apenas limpa o estado', async () => {
    const { result } = mountAuth();
    await act(async () => result.current.signOut());
    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
    expect(result.current.session).toBeNull();
  });

  it('refreshProfile sem usuario nao busca nada', async () => {
    const { result } = mountAuth();
    await act(async () => result.current.refreshProfile());
    expect(svc.fetchUserProfileBundle).not.toHaveBeenCalled();
  });

  it('updateProfile de convidado atualiza a identidade local (campos ausentes preservados)', async () => {
    const { result } = mountAuth();
    const before = result.current.guest;
    await act(async () => result.current.updateProfile({ displayName: 'Ana', avatarUrl: '🎹', region: 'NA' }));
    expect(result.current.guest).toMatchObject({ id: before.id, displayName: 'Ana', avatarUrl: '🎹', region: 'NA' });
    await act(async () => result.current.updateProfile({ bio: 'so bio' }));
    expect(result.current.guest).toMatchObject({ displayName: 'Ana', avatarUrl: '🎹', region: 'NA' });
    expect(svc.updateCloudProfile).not.toHaveBeenCalled();
  });

  it('updateTaste de convidado salva localmente', async () => {
    const { result } = mountAuth();
    const next = makeTaste('guest', 'novo');
    await act(async () => result.current.updateTaste(next));
    expect(result.current.taste).toBe(next);
    expect(svc.saveLocalTaste).toHaveBeenCalledWith(next);
    expect(svc.saveCloudMusicTaste).not.toHaveBeenCalled();
  });

  it('recordMatchTaste calcula afinidades e persiste o novo gosto', async () => {
    const { result } = mountAuth();
    const updated = makeTaste('guest', 'afinidades');
    svc.computeUpdatedAffinities.mockReturnValue(updated);
    const summary = { totalQuestions: 3 } as unknown as GameSummary;
    await act(async () => result.current.recordMatchTaste(summary));
    expect(svc.computeUpdatedAffinities).toHaveBeenCalledWith(summary, LOCAL_TASTE);
    expect(svc.saveLocalTaste).toHaveBeenCalledWith(updated);
    expect(result.current.taste).toBe(updated);
  });

  it('presenca e convites sao no-op sem canal social', async () => {
    const { result } = mountAuth();
    act(() => result.current.setPresenceActivity('queue', 'ROOM'));
    await act(async () => result.current.sendRoomInvite('u2', 'ROOM', 'Casual'));
    expect(result.current.onlinePresence).toEqual({});
  });
});

describe('AuthProvider configurado: sessao e perfil', () => {
  it('comeca em loading e termina sem usuario quando nao ha sessao', async () => {
    configure(null);
    const { result } = mountAuth();
    expect(result.current.loading).toBe(true);
    expect(result.current.isConfigured).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.isGuest).toBe(true);
    expect(fake.channels).toHaveLength(0);
  });

  it('restaura sessao, migra progresso local e usa o bundle atualizado', async () => {
    configure(makeSession());
    const p0 = makeProfile({ displayName: 'Antes' });
    const p1 = makeProfile({ displayName: 'Depois', avatarUrl: '🥁', region: 'NA', titleId: 'champ' });
    const r1 = makeRatings(7);
    const t1 = makeTaste('u1', 'refreshed');
    svc.fetchUserProfileBundle
      .mockResolvedValueOnce({ profile: p0, ratings: makeRatings(0), taste: makeTaste('u1', 'a') })
      .mockResolvedValueOnce({ profile: p1, ratings: r1, taste: t1 });

    const { result } = await mountLoaded();

    expect(svc.migrateLocalProgressIfNeeded).toHaveBeenCalledWith('u1', p0);
    expect(svc.fetchUserProfileBundle).toHaveBeenCalledTimes(2);
    const a = result.current;
    expect(a.profile).toBe(p1);
    expect(a.ratings).toBe(r1);
    expect(a.taste).toBe(t1);
    expect(a.isAuthenticated).toBe(true);
    expect(a.isGuest).toBe(false);
    expect(a.actorKey).toBe('user:u1');
    expect(a.displayName).toBe('Depois');
    expect(a.avatarUrl).toBe('🥁');
    expect(a.titleId).toBe('champ');
    expect(a.region).toBe('NA');
  });

  it('sem perfil no banco usa ratings e taste do bundle e mantem identidade de convidado', async () => {
    configure(makeSession());
    const ratings = makeRatings(3);
    const taste = makeTaste('u1', 'sem-perfil');
    svc.fetchUserProfileBundle.mockResolvedValue({ profile: null, ratings, taste });

    const { result } = await mountLoaded();

    expect(svc.migrateLocalProgressIfNeeded).not.toHaveBeenCalled();
    expect(result.current.profile).toBeNull();
    expect(result.current.ratings).toBe(ratings);
    expect(result.current.taste).toBe(taste);
    expect(result.current.displayName).toBe(result.current.guest.displayName);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('ignora a resposta de getSession se desmontar antes dela chegar', async () => {
    configure(makeSession());
    const d = deferred<{ data: { session: Session | null } }>();
    fake.client.auth.getSession.mockImplementation(() => d.promise);
    const { result, unmount } = mountAuth();
    unmount();
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
    await act(async () => {
      d.resolve({ data: { session: makeSession() } });
      await d.promise;
    });
    expect(svc.fetchUserProfileBundle).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(true);
  });

  it('nao encerra o loading se desmontar durante o carregamento do bundle', async () => {
    configure(makeSession());
    const d = deferred<{ profile: null; ratings: ReturnType<typeof makeRatings>; taste: MusicTaste }>();
    svc.fetchUserProfileBundle.mockImplementation(() => d.promise);
    const { result, unmount } = mountAuth();
    await waitFor(() => expect(svc.fetchUserProfileBundle).toHaveBeenCalled());
    unmount();
    await act(async () => {
      d.resolve({ profile: null, ratings: makeRatings(0), taste: makeTaste('u1') });
      await d.promise;
    });
    expect(result.current.loading).toBe(true);
  });

  it('reage a mudancas de autenticacao: login carrega o bundle, logout restaura padroes', async () => {
    configure(null);
    const { result } = await mountLoaded();
    const profile = makeProfile({ displayName: 'Logado' });
    svc.fetchUserProfileBundle.mockResolvedValue({ profile, ratings: makeRatings(5), taste: makeTaste('u1', 'x') });

    act(() => fake.emitAuth('SIGNED_IN', makeSession()));
    await waitFor(() => expect(result.current.profile).toEqual(profile));
    expect(result.current.user?.id).toBe('u1');
    expect(result.current.session).not.toBeNull();

    act(() => fake.emitAuth('SIGNED_OUT', null));
    expect(result.current.user).toBeNull();
    expect(result.current.session).toBeNull();
    expect(result.current.profile).toBeNull();
    expect(result.current.ratings).toBe(DEFAULT_RATINGS);
    expect(result.current.taste).toBe(LOCAL_TASTE);
  });

  it('desinscreve o listener de auth ao desmontar', async () => {
    configure(null);
    const { unmount } = await mountLoaded();
    unmount();
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('AuthProvider configurado: sincronizacao musical pos-OAuth', () => {
  it('Spotify: sincroniza com o provider_token, atualiza o taste e salva na nuvem', async () => {
    localStorage.setItem('tuneapp.pending_music_oauth', 'spotify');
    configure(makeSession({ provider_token: 'tok-sp' }));
    const synced = makeTaste('u1', 'spotify');
    svc.syncSpotifyWithToken.mockResolvedValue(synced);
    const pendingBundle = deferred<never>();
    svc.fetchUserProfileBundle.mockImplementation(() => pendingBundle.promise);

    const { result } = mountAuth();

    await waitFor(() => expect(svc.saveCloudMusicTaste).toHaveBeenCalledWith('u1', synced));
    expect(svc.syncSpotifyWithToken).toHaveBeenCalledWith('tok-sp', LOCAL_TASTE);
    expect(svc.syncYouTubeWithToken).not.toHaveBeenCalled();
    expect(result.current.taste).toBe(synced);
    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBeNull();
  });

  it('YouTube: usa o sincronizador do YouTube', async () => {
    localStorage.setItem('tuneapp.pending_music_oauth', 'youtube');
    configure(makeSession({ provider_token: 'tok-yt' }));
    const synced = makeTaste('u1', 'youtube');
    svc.syncYouTubeWithToken.mockResolvedValue(synced);

    await mountLoaded();

    await waitFor(() => expect(svc.saveCloudMusicTaste).toHaveBeenCalledWith('u1', synced));
    // O gosto passado depende de o bundle ja ter chegado ou nao; o token e o contrato estavel.
    expect(svc.syncYouTubeWithToken).toHaveBeenCalledTimes(1);
    expect(svc.syncYouTubeWithToken).toHaveBeenCalledWith('tok-yt', expect.objectContaining({ favoriteArtists: [] }));
    expect(svc.syncSpotifyWithToken).not.toHaveBeenCalled();
  });

  it('ignora falhas do provedor (sem escopos musicais) e limpa o marcador', async () => {
    localStorage.setItem('tuneapp.pending_music_oauth', 'spotify');
    configure(makeSession({ provider_token: 'tok' }));
    svc.syncSpotifyWithToken.mockRejectedValue(new Error('403'));

    await mountLoaded();

    await waitFor(() => expect(svc.syncSpotifyWithToken).toHaveBeenCalled());
    expect(svc.saveCloudMusicTaste).not.toHaveBeenCalled();
    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBeNull();
  });

  it('nao faz nada sem marcador pendente', async () => {
    configure(makeSession({ provider_token: 'tok' }));
    await mountLoaded();
    expect(svc.syncSpotifyWithToken).not.toHaveBeenCalled();
    expect(svc.syncYouTubeWithToken).not.toHaveBeenCalled();
  });

  it('mantem o marcador quando a sessao nao tem provider_token', async () => {
    localStorage.setItem('tuneapp.pending_music_oauth', 'spotify');
    configure(makeSession({ provider_token: null }));
    await mountLoaded();
    expect(svc.syncSpotifyWithToken).not.toHaveBeenCalled();
    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBe('spotify');
  });

  it('mantem o marcador quando ha token mas nao ha usuario', async () => {
    localStorage.setItem('tuneapp.pending_music_oauth', 'spotify');
    configure(null);
    await mountLoaded();
    act(() => fake.emitAuth('TOKEN', { provider_token: 'tok', user: null } as unknown as Session));
    expect(svc.syncSpotifyWithToken).not.toHaveBeenCalled();
    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBe('spotify');
  });
});

describe('AuthProvider configurado: canal social em tempo real', () => {
  it('cria o canal com a chave de presenca do usuario e registra os handlers', async () => {
    configure(makeSession());
    await mountLoaded();
    expect(fake.client.channel).toHaveBeenCalledWith('tuneapp:social', { config: { presence: { key: 'u1' } } });
    expect(fake.channels).toHaveLength(1);
    const types = fake.channels[0].handlers.map((x) => `${x.type}/${x.filter.event}`);
    expect(types).toEqual(['presence/sync', 'broadcast/room_invite']);
  });

  it('sync de presenca usa o ultimo item de cada usuario e ignora listas vazias', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    const channel = fake.channels[0];
    channel.presence = {
      a: [
        { userId: 'a', status: 'online' },
        { userId: 'a', status: 'playing', roomCode: 'ROOM1' },
      ],
      b: [{ userId: 'b' }],
      c: [],
    };
    act(() => channel.emit('presence', 'sync'));
    expect(result.current.onlinePresence).toEqual({
      a: { status: 'playing', roomCode: 'ROOM1' },
      b: { status: 'online', roomCode: undefined },
    });
  });

  it('convite recebido para o usuario vira incomingInvite e dismissInvite limpa', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    const channel = fake.channels[0];
    act(() =>
      channel.emit('broadcast', 'room_invite', {
        payload: {
          id: 'inv1',
          toUserId: 'u1',
          fromUserId: 'u9',
          fromName: 'Amigo',
          fromAvatar: '🎺',
          roomCode: 'XYZ',
          playlistLabel: 'Casual',
          sentAt: 1,
        },
      })
    );
    const invite = result.current.incomingInvite as RoomInvite;
    expect(invite).toMatchObject({
      id: 'inv1',
      fromUserId: 'u9',
      fromName: 'Amigo',
      fromAvatar: '🎺',
      roomCode: 'XYZ',
      playlistLabel: 'Casual',
    });
    expect(invite.sentAt).toBeGreaterThan(1);
    act(() => result.current.dismissInvite());
    expect(result.current.incomingInvite).toBeNull();
  });

  it('ignora convites enderecados a outro usuario ou sem payload', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    const channel = fake.channels[0];
    act(() => channel.emit('broadcast', 'room_invite', { payload: { id: 'i', toUserId: 'outro' } }));
    expect(result.current.incomingInvite).toBeNull();
    act(() => channel.emit('broadcast', 'room_invite', { payload: undefined }));
    expect(result.current.incomingInvite).toBeNull();
  });

  it('ao assinar (SUBSCRIBED) anuncia presenca; outros status nao anunciam', async () => {
    configure(makeSession());
    await mountLoaded();
    const channel = fake.channels[0];
    await act(async () => {
      await channel.subscribeCb!('CHANNEL_ERROR');
    });
    expect(channel.track).not.toHaveBeenCalled();
    await act(async () => {
      await channel.subscribeCb!('SUBSCRIBED');
    });
    expect(channel.track).toHaveBeenCalledWith({ userId: 'u1', status: 'online', roomCode: undefined });
  });

  it('setPresenceActivity rastreia a nova atividade e a reutiliza ao reassinar', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    const channel = fake.channels[0];
    act(() => result.current.setPresenceActivity('playing', 'ROOMX'));
    expect(channel.track).toHaveBeenCalledWith({ userId: 'u1', status: 'playing', roomCode: 'ROOMX' });
    channel.track.mockClear();
    await act(async () => {
      await channel.subscribeCb!('SUBSCRIBED');
    });
    expect(channel.track).toHaveBeenCalledWith({ userId: 'u1', status: 'playing', roomCode: 'ROOMX' });
  });

  it('sendRoomInvite envia broadcast com dados do perfil', async () => {
    configure(makeSession());
    svc.fetchUserProfileBundle.mockResolvedValue({
      profile: makeProfile({ displayName: 'Rock Star', avatarUrl: '🎸' }),
      ratings: makeRatings(0),
      taste: makeTaste(),
    });
    const { result } = await mountLoaded();
    await act(async () => result.current.sendRoomInvite('u2', 'ROOM9', 'Casual'));
    const sent = fake.channels[0].send.mock.calls[0][0];
    expect(sent).toMatchObject({ type: 'broadcast', event: 'room_invite' });
    expect(sent.payload).toMatchObject({
      toUserId: 'u2',
      fromUserId: 'u1',
      fromName: 'Rock Star',
      fromAvatar: '🎸',
      roomCode: 'ROOM9',
      playlistLabel: 'Casual',
    });
    expect(typeof sent.payload.id).toBe('string');
    expect(typeof sent.payload.sentAt).toBe('number');
  });

  it('sendRoomInvite sem perfil usa e-mail e avatar padrao; sem e-mail usa "Player"', async () => {
    configure(makeSession());
    const first = await mountLoaded();
    await act(async () => first.result.current.sendRoomInvite('u2', 'R1', 'L'));
    expect(fake.channels[0].send.mock.calls[0][0].payload).toMatchObject({
      fromName: 'u1@tune.app',
      fromAvatar: '🎧',
    });
    first.unmount();

    configure(makeSession({ user: makeUser({ email: undefined }) }));
    const second = await mountLoaded();
    await act(async () => second.result.current.sendRoomInvite('u2', 'R1', 'L'));
    expect(fake.channels[0].send.mock.calls[0][0].payload.fromName).toBe('Player');
  });

  it('remove o canal ao desmontar (e tolera cliente ja indisponivel)', async () => {
    configure(makeSession());
    const first = await mountLoaded();
    const channel = fake.channels[0];
    first.unmount();
    expect(fake.client.removeChannel).toHaveBeenCalledWith(channel);

    configure(makeSession());
    const second = await mountLoaded();
    const removeSpy = fake.client.removeChannel;
    supabaseHolder.client = null;
    second.unmount();
    expect(removeSpy).not.toHaveBeenCalled();
  });

  it('logout encerra o canal e zera a presenca', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    fake.channels[0].presence = { a: [{ userId: 'a', status: 'queue' }] };
    act(() => fake.channels[0].emit('presence', 'sync'));
    expect(result.current.onlinePresence).toHaveProperty('a');
    await act(async () => result.current.signOut());
    expect(fake.client.auth.signOut).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
    expect(result.current.onlinePresence).toEqual({});
    expect(fake.client.removeChannel).toHaveBeenCalledTimes(1);
  });
});

describe('AuthProvider configurado: cadastro, login e OAuth', () => {
  it('signUpQuick valida o @username (minimo 3 apos normalizar)', async () => {
    configure(null);
    const { result } = await mountLoaded();
    await expect(result.current.signUpQuick({ username: '  @Ab ', email: 'a@b.c', password: '123456' })).rejects.toThrow(
      'INVALID_USERNAME'
    );
    expect(fake.client.from).not.toHaveBeenCalled();
    expect(fake.client.auth.signUp).not.toHaveBeenCalled();
  });

  it('signUpQuick rejeita username ja existente (consulta case-insensitive)', async () => {
    configure(null);
    fake.state.taken = { id: 'outro' };
    const { result } = await mountLoaded();
    await expect(
      result.current.signUpQuick({ username: '@RockStar', email: 'a@b.c', password: '123456' })
    ).rejects.toThrow('USERNAME_TAKEN');
    expect(fake.client.from).toHaveBeenCalledWith('profiles');
    expect(fake.builder.select).toHaveBeenCalledWith('id');
    expect(fake.builder.ilike).toHaveBeenCalledWith('username', 'rockstar');
    expect(fake.client.auth.signUp).not.toHaveBeenCalled();
  });

  it('signUpQuick cria a conta com os metadados, carrega o bundle e deixa o modal aberto', async () => {
    configure(null);
    const { result } = await mountLoaded();
    const newUser = makeUser({ id: 'novo' });
    fake.client.auth.signUp.mockResolvedValue({
      data: { user: newUser, session: makeSession({ user: newUser }) },
      error: null,
    } as never);
    const profile = makeProfile({ id: 'novo', displayName: 'RockStar' });
    svc.fetchUserProfileBundle.mockResolvedValue({ profile, ratings: makeRatings(2), taste: makeTaste('novo') });
    act(() => result.current.openAuthModal('signup'));
    expect(result.current.authModalOpen).toBe(true);

    let outcome: { needsConfirmation: boolean } | undefined;
    await act(async () => {
      outcome = await result.current.signUpQuick({
        username: ' @RockStar ',
        email: '  a@b.c ',
        password: 'segredo',
      });
    });
    expect(outcome).toEqual({ needsConfirmation: false });

    expect(fake.client.auth.signUp).toHaveBeenCalledWith({
      email: 'a@b.c',
      password: 'segredo',
      options: {
        data: {
          username: 'rockstar',
          display_name: 'RockStar',
          avatar_url: result.current.guest.avatarUrl,
          region: result.current.guest.region,
        },
      },
    });
    expect(svc.fetchUserProfileBundle).toHaveBeenCalledWith('novo');
    expect(result.current.profile).toEqual(profile);
    expect(result.current.authModalOpen).toBe(true);
  });

  it('signUpQuick sem sessao (confirmacao por e-mail) avisa, nao carrega bundle e mantem o modal aberto', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.auth.signUp.mockResolvedValue({ data: { user: makeUser({ id: 'novo' }) }, error: null });
    act(() => result.current.openAuthModal());
    let outcome: { needsConfirmation: boolean } | undefined;
    await act(async () => {
      outcome = await result.current.signUpQuick({ username: 'abc', email: 'a@b.c', password: '123456' });
    });
    expect(outcome).toEqual({ needsConfirmation: true });
    expect(svc.fetchUserProfileBundle).not.toHaveBeenCalled();
    expect(result.current.authModalOpen).toBe(true);
  });

  it('signUpQuick com sessao mas sem usuario mantem o modal aberto sem carregar bundle', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.auth.signUp.mockResolvedValue({ data: { user: null, session: makeSession() }, error: null } as never);
    act(() => result.current.openAuthModal());
    await act(async () => {
      await result.current.signUpQuick({ username: 'abc', email: 'a@b.c', password: '123456' });
    });
    expect(svc.fetchUserProfileBundle).not.toHaveBeenCalled();
    expect(result.current.authModalOpen).toBe(true);
  });

  it('signUpQuick propaga a mensagem de erro do Supabase e mantem o modal aberto', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.auth.signUp.mockResolvedValue({ data: { user: null }, error: { message: 'Email invalido' } });
    act(() => result.current.openAuthModal());
    await expect(
      result.current.signUpQuick({ username: 'abc', email: 'x', password: '123456' })
    ).rejects.toThrow('Email invalido');
    expect(result.current.authModalOpen).toBe(true);
  });

  it('signInPassword autentica (e-mail com trim) e fecha o modal', async () => {
    configure(null);
    const { result } = await mountLoaded();
    act(() => result.current.openAuthModal('signin'));
    await act(async () => result.current.signInPassword({ login: ' a@b.c ', password: 'segredo' }));
    expect(fake.client.rpc).not.toHaveBeenCalled();
    expect(fake.client.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.c', password: 'segredo' });
    expect(result.current.authModalOpen).toBe(false);
  });

  it('signInPassword resolve o apelido e nao devolve o e-mail para a tela', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.rpc.mockResolvedValue({ data: 'secreto@mail.com', error: null } as never);
    act(() => result.current.openAuthModal('signin'));
    await act(async () => result.current.signInPassword({ login: '@Pivatto', password: 'segredo' }));
    expect(fake.client.rpc).toHaveBeenCalledWith('email_for_username', { p_username: 'Pivatto' });
    expect(fake.client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'secreto@mail.com',
      password: 'segredo',
    });
    expect(result.current.authModalOpen).toBe(false);
  });

  it('signInPassword recusa apelido sem conta', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.rpc.mockResolvedValue({ data: null, error: null });
    act(() => result.current.openAuthModal('signin'));
    await expect(result.current.signInPassword({ login: 'ninguem', password: 'x' })).rejects.toThrow(
      'USERNAME_NOT_FOUND'
    );
    expect(fake.client.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(result.current.authModalOpen).toBe(true);
  });

  it('signInPassword propaga erro e mantem o modal aberto', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.auth.signInWithPassword.mockResolvedValue({ error: { message: 'Credenciais invalidas' } });
    act(() => result.current.openAuthModal('signin'));
    await expect(result.current.signInPassword({ login: 'a@b.c', password: 'x' })).rejects.toThrow(
      'Credenciais invalidas'
    );
    expect(result.current.authModalOpen).toBe(true);
  });

  it.each([
    // Login de 1 clique: escopos basicos (padrao do provedor). Musica so via startPlatformOAuth.
    ['spotify', undefined, undefined],
    ['google', undefined, undefined],
    ['discord', undefined, undefined],
    ['discord', 'identify', 'identify'],
    ['spotify', 'custom-scope', 'custom-scope'],
  ] as const)('signInSocial(%s, %s) pede os escopos corretos', async (provider, extra, expected) => {
    configure(null);
    const { result } = await mountLoaded();
    await act(async () => result.current.signInSocial(provider, extra));
    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider,
      options: { redirectTo: window.location.origin, scopes: expected },
    });
  });

  it('signInSocial propaga erro do provedor', async () => {
    configure(null);
    const { result } = await mountLoaded();
    fake.client.auth.signInWithOAuth.mockResolvedValue({ error: { message: 'oauth falhou' } });
    await expect(result.current.signInSocial('google')).rejects.toThrow('oauth falhou');
  });
});

describe('AuthProvider: erro devolvido pelo login social na URL', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('sem erro na URL authError e null e a URL nao e alterada', () => {
    window.history.replaceState({}, '', '/?room=ABC');
    const { result } = mountAuth();
    expect(result.current.authError).toBeNull();
    expect(window.location.search).toBe('?room=ABC');
  });

  it('le error_description da query, limpa a URL e permite descartar a mensagem', () => {
    window.history.replaceState({}, '', '/?error=access_denied&error_description=Acesso+negado+pelo+usuario');
    const { result } = mountAuth();
    expect(result.current.authError).toBe('Acesso negado pelo usuario');
    expect(window.location.search).toBe('');

    act(() => result.current.clearAuthError());
    expect(result.current.authError).toBeNull();
  });

  it('le error_description do hash (fluxo implicito do Supabase)', () => {
    window.history.replaceState({}, '', '/#error=server_error&error_description=Unable+to+exchange+code');
    const { result } = mountAuth();
    expect(result.current.authError).toBe('Unable to exchange code');
    expect(window.location.hash).toBe('');
  });

  it.each([
    ['/?error=access_denied', 'access_denied'],
    ['/#error=unauthorized_client', 'unauthorized_client'],
  ])('sem descricao usa o codigo do erro (%s)', (url, expected) => {
    window.history.replaceState({}, '', url);
    const { result } = mountAuth();
    expect(result.current.authError).toBe(expected);
  });
});

describe('AuthProvider configurado: perfil, gosto e atualizacoes', () => {
  it('refreshProfile recarrega o bundle do usuario logado', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    svc.fetchUserProfileBundle.mockClear();
    await act(async () => result.current.refreshProfile());
    expect(svc.fetchUserProfileBundle).toHaveBeenCalledWith('u1');
  });

  it('updateProfile autenticado envia patch para a nuvem e atualiza o perfil retornado', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    const updated = makeProfile({ bio: 'nova bio' });
    svc.updateCloudProfile.mockResolvedValue(updated);
    await act(async () => result.current.updateProfile({ bio: 'nova bio' }));
    expect(svc.updateCloudProfile).toHaveBeenCalledWith('u1', { bio: 'nova bio' });
    expect(result.current.profile).toBe(updated);
  });

  it('updateProfile autenticado mantem o perfil quando a nuvem nao retorna nada', async () => {
    configure(makeSession());
    const original = makeProfile({ displayName: 'Orig' });
    svc.fetchUserProfileBundle.mockResolvedValue({ profile: original, ratings: makeRatings(0), taste: makeTaste() });
    const { result } = await mountLoaded();
    svc.updateCloudProfile.mockResolvedValue(null);
    await act(async () => result.current.updateProfile({ bio: 'x' }));
    expect(result.current.profile).toEqual(original);
  });

  it('updateTaste autenticado salva na nuvem, nao localmente', async () => {
    configure(makeSession());
    const { result } = await mountLoaded();
    const next = makeTaste('u1', 'novo');
    await act(async () => result.current.updateTaste(next));
    expect(result.current.taste).toBe(next);
    expect(svc.saveCloudMusicTaste).toHaveBeenCalledWith('u1', next);
    expect(svc.saveLocalTaste).not.toHaveBeenCalled();
  });
});
