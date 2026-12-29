import { useCallback, useEffect, useRef, useState } from 'react';
import Mark from '../brand/Mark';
import QuickMuteButton from '../ui/QuickMuteButton';
import NetworkPill from './NetworkPill';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { GameMode, Source } from '../../types/game';
import { OnlineMatch, OnlineMatchPlayer, OnlineQueueType, RegionId } from '../../types/online';
import {
  enqueueOrFindMatch,
  fetchMatchBundle,
  leaveQueue,
  leaveRoom,
  pickWinningTheme,
  seedOnlineMatchRounds,
  setPlayerReady,
  submitThemeVote,
  updateLobbyMatch,
  type OnlineSeedOptions,
} from '../../online/matchmaking';
import SetupWizard from '../home/SetupWizard';
import { ROOM_MODES, loadPrefs, roomSettingsFromPrefs, type StoredPrefs } from '../home/prefs';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import UserStanding from '../game/UserStanding';
import { Avatar, Button, Card, Chip } from '../ui';
import MatchChatDrawer from './MatchChatDrawer';
import useIsDesktop from '../../hooks/useIsDesktop';
import type { TranslationKey } from '../../i18n/translations';

interface Props {
  mode: 'queue' | 'room';
  initialMatchId: string | null;
  /** Fila real da sala; na busca em fila nunca é `private`. */
  queuePlaylist: OnlineQueueType;
  queueMode?: GameMode;
  regions: RegionId[];
  tasteCandidates: Source[];
  preferredSource: Source | null;
  onMatchPlaying: (matchId: string) => void;
  onCancel: () => void;
  onOpenFriendsInvite: (roomCode: string) => void;
  onInspectProfile: (userId: string) => void;
}

interface ChatLine {
  id: string;
  sender: string;
  text: string;
}

/** Diferença de MMR a partir da qual a sala ranqueada avisa sobre a disparidade. */
export const RANK_GAP_WARNING_MMR = 180;

export default function OnlineLobby({
  mode,
  initialMatchId,
  queuePlaylist,
  queueMode = 'classic',
  regions,
  tasteCandidates,
  preferredSource,
  onMatchPlaying,
  onCancel,
  onOpenFriendsInvite,
  onInspectProfile,
}: Props) {
  const { t } = useLanguage();
  const auth = useAuth();
  const isDesktop = useIsDesktop();

  const [matchId, setMatchId] = useState<string | null>(initialMatchId);
  const [match, setMatch] = useState<OnlineMatch | null>(null);
  const [players, setPlayers] = useState<OnlineMatchPlayer[]>([]);
  const [searchSeconds, setSearchSeconds] = useState(0);
  const [voteSecondsLeft, setVoteSecondsLeft] = useState<number | null>(null);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState('');
  const [readyOverride, setReadyOverride] = useState<Record<string, boolean>>({});
  const [chosenSource, setChosenSource] = useState<Source | null>(preferredSource);
  const [picking, setPicking] = useState(false);
  const [editPrefs, setEditPrefs] = useState<StoredPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [networkStatus, setNetworkStatus] = useState<'connecting' | 'online' | 'reconnecting' | 'offline'>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting',
  );

  useEffect(() => {
    const onOnline = () => setNetworkStatus('reconnecting');
    const onOffline = () => setNetworkStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const seededRef = useRef(false);
  const matchLoadedRef = useRef(false);
  const knownPlayersRef = useRef<OnlineMatchPlayer[]>([]);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 4000);
  }, []);

  useEffect(
    () => () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  /* ------------------ Fase 1: Busca na Fila Regional --------------------- */
  useEffect(() => {
    if (mode !== 'queue' || matchId) return;
    auth.setPresenceActivity('queue');

    let active = true;
    const poll = async () => {
      try {
        const foundId = await enqueueOrFindMatch({
          actorKey: auth.actorKey,
          displayName: auth.displayName,
          avatarUrl: auth.avatarUrl,
          titleId: auth.titleId,
          playlist: queuePlaylist === 'private' ? 'casual' : queuePlaylist,
          regions,
          tasteCandidates,
          mode: queueMode,
        });
        if (active && foundId) {
          setMatchId(foundId);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : t('startGameError'));
      }
    };

    void poll();
    const pollId = setInterval(() => void poll(), 2500);
    const secId = setInterval(() => setSearchSeconds((s) => s + 1), 1000);

    return () => {
      active = false;
      clearInterval(pollId);
      clearInterval(secId);
    };
  }, [mode, matchId, auth, queuePlaylist, regions, tasteCandidates, t]);

  /* ------------------ Fase 2: Sincronia da Sala / Votacao ---------------- */
  const reloadBundle = useCallback(async (id: string) => {
    const bundle = await fetchMatchBundle(id);
    if (bundle.match) {
      matchLoadedRef.current = true;
      setMatch(bundle.match);
      // Quem saiu da sala avisa a todos (e a lista só encolhe por saída, nunca por falha de rede).
      const previous = knownPlayersRef.current;
      if (previous.length > 0 && bundle.players.length > 0) {
        const gone = previous.filter((p) => !bundle.players.some((n) => n.actorKey === p.actorKey));
        const other = gone.find((p) => p.actorKey !== auth.actorKey);
        if (other) showNotice(t('lobbyPlayerLeft', { name: other.displayName }));
      }
      knownPlayersRef.current = bundle.players;
      setPlayers(bundle.players);
      if (bundle.match.status === 'playing' && bundle.rounds.length > 0) {
        onMatchPlaying(id);
      }
    } else if (matchLoadedRef.current) {
      // A sala foi fechada (todo mundo saiu).
      onCancel();
    }
  }, [onMatchPlaying, onCancel, auth.actorKey, showNotice, t]);

  useEffect(() => {
    if (!matchId || !supabase) return;
    void reloadBundle(matchId);

    const channel = supabase
      .channel(`match-lobby:${matchId}`)
      .on('broadcast', { event: 'refresh' }, () => {
        void reloadBundle(matchId);
      })
      .on('broadcast', { event: 'lobby_reset' }, () => {
        // O anfitrião mudou a partida: o pronto volta ao padrão (ligado) para todos.
        setReadyOverride({});
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const msg = payload as ChatLine;
        setChat((prev) => [...prev.filter((line) => line.id !== msg.id).slice(-40), msg]);
      })
      .on('broadcast', { event: 'player_ready' }, ({ payload }) => {
        const body = payload as { actorKey?: string; ready?: boolean };
        if (!body.actorKey) return;
        setReadyOverride((prev) => ({ ...prev, [body.actorKey!]: Boolean(body.ready) }));
      })
      .on('broadcast', { event: 'source_picked' }, ({ payload }) => {
        setChosenSource(payload as Source);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setNetworkStatus('online');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setNetworkStatus(typeof navigator !== 'undefined' && navigator.onLine ? 'reconnecting' : 'offline');
        }
      });

    channelRef.current = channel;
    const pollId = setInterval(() => void reloadBundle(matchId), 2000);

    return () => {
      channelRef.current = null;
      clearInterval(pollId);
      if (supabase) void supabase.removeChannel(channel);
    };
  }, [matchId, reloadBundle]);

  useEffect(() => {
    if (match?.code) {
      auth.setPresenceActivity('playing', match.playlist === 'private' ? match.code : undefined);
      const code = match.code.trim().toUpperCase();
      if (/^[A-Z0-9]{4,8}$/.test(code) && window.location.pathname !== `/${code}`) {
        window.history.replaceState({}, '', `/${code}`);
      }
    }
  }, [match?.code, match?.playlist, auth]);

  const triggerSeedMatch = useCallback(async () => {
    if (!match || seededRef.current) return;
    // Uma sala com um jogador só não começa (o servidor também recusa).
    if (match.status === 'lobby' && players.length < 2) return;
    seededRef.current = true;
    setStarting(true);
    try {
      const winner = match.isRanked
        ? { id: '0', type: 'chart' as const, name: 'Top Hits', emoji: '🔝' }
        : chosenSource ?? preferredSource ?? pickWinningTheme(match);
      // Alternativas vêm dos ajustes gravados na sala; o servidor só aceita o anfitrião como quem inicia.
      const extras: OnlineSeedOptions = { actorKey: auth.actorKey };
      if (match.settings.choices) extras.choices = match.settings.choices;
      await seedOnlineMatchRounds(match, winner, auth.taste ?? undefined, extras);
      await channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      onMatchPlaying(match.id);
    } catch (err) {
      seededRef.current = false;
      setStarting(false);
      setError(err instanceof Error ? err.message : t('startGameError'));
    }
  }, [match, players.length, chosenSource, preferredSource, onMatchPlaying, t, auth.taste, auth.actorKey]);

  /* Contagem regressiva automatica de votacao quando a partida veio do Matchmaking */
  useEffect(() => {
    if (!match || match.status !== 'voting') return;
    if (voteSecondsLeft === null) {
      setVoteSecondsLeft(7);
      return;
    }
    if (voteSecondsLeft <= 0) {
      if (match.hostActorKey === auth.actorKey) {
        void triggerSeedMatch();
      }
      return;
    }
    // v8 ignore: o ramo `null` do updater e inalcancavel, o timer so e agendado com voteSecondsLeft numerico.
    /* v8 ignore next -- @preserve */
    const id = setTimeout(() => setVoteSecondsLeft((v) => (v !== null ? v - 1 : null)), 1000);
    return () => clearTimeout(id);
  }, [match, voteSecondsLeft, auth.actorKey, triggerSeedMatch]);

  const handleVote = async (idx: number) => {
    // v8 ignore: defensivo; os botoes de voto so sao renderizados quando `match` existe.
    /* v8 ignore next -- @preserve */
    if (!match) return;
    setMyVote(idx);
    await submitThemeVote(match.id, auth.actorKey, idx);
    await channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
    void reloadBundle(match.id);
  };

  const pushChat = async (text: string) => {
    const trimmed = text.trim().slice(0, 140);
    if (!trimmed || !channelRef.current) return;
    const msg: ChatLine = { id: `${Date.now()}_${Math.random()}`, sender: auth.displayName, text: trimmed };
    setChat((prev) => [...prev.slice(-40), msg]);
    setDraft('');
    await channelRef.current.send({ type: 'broadcast', event: 'chat', payload: msg });
  };

  /** Liga/desliga o "estou pronto" do próprio jogador (o padrão é ligado). */
  const handleReady = async () => {
    // v8 ignore: defensivo; o interruptor de pronto so existe quando `match` ja esta na tela.
    /* v8 ignore next -- @preserve */
    if (!match) return;
    const mine = players.find((p) => p.actorKey === auth.actorKey);
    const next = !(readyOverride[auth.actorKey] ?? mine?.ready ?? true);
    setReadyOverride((prev) => ({ ...prev, [auth.actorKey]: next }));
    await setPlayerReady(match.id, auth.actorKey, next);
    await channelRef.current?.send({
      type: 'broadcast',
      event: 'player_ready',
      payload: { actorKey: auth.actorKey, ready: next },
    });
  };

  const handleCancel = async () => {
    if (!matchId) {
      await leaveQueue(auth.actorKey);
    } else {
      try {
        await leaveRoom(matchId, auth.actorKey);
        await channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      } catch {
        // Sair da tela vale mesmo sem rede; o servidor limpa a sala depois.
      }
    }
    auth.setPresenceActivity('online');
    onCancel();
  };

  const copy = (kind: 'code' | 'link', text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1500);
  };

  const shareRoom = async (url: string) => {
    const share = navigator.share?.bind(navigator);
    if (share) {
      try {
        await share({ title: t('title'), url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    copy('link', url);
  };

  /* -------------------- Renderizacao 1: Buscando fila -------------------- */
  if (!matchId || !match) {
    return (
      <div className="bento-screen h-full min-h-0 flex flex-col items-center justify-center gap-5 px-4 py-4 text-center">
        <div className="bento-panel flex w-full max-w-md flex-col items-center gap-5 px-6 py-8">
        <div className="relative w-28 h-28 flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-4 border-white/60 motion-safe:animate-ping"
          />
          <span
            aria-hidden="true"
            className="relative w-24 h-24 rounded-full border-[3px] border-ink bg-candy-yellow shadow-pop flex items-center justify-center text-5xl motion-safe:animate-bounce"
          >
            🎵
          </span>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Chip tone="blue">{t(`playlist_${queuePlaylist}` as TranslationKey)}</Chip>
          <h2 className="font-display text-3xl font-bold text-white text-outline">{t('searchingMatchTitle')}</h2>
          <p className="text-base font-bold text-white tabular-nums">
            {searchSeconds}s · {queuePlaylist !== 'casual' ? t(`mode_${queueMode}` as TranslationKey) : t('casualQueueDesc')}
          </p>
        </div>

        {error && (
          <p role="alert" className="max-w-sm px-3 py-2 rounded-2xl border-[3px] border-ink bg-candy-red text-white text-sm font-bold">
            {error}
          </p>
        )}

        <Button variant="red" size="lg" onClick={() => void handleCancel()} className="min-w-[14rem]">
          {t('cancelSearchBtn')}
        </Button>
        </div>
      </div>
    );
  }

  /* -------------------- Renderizacao 2: Sala / Votacao ------------------- */
  const isHost = match.hostActorKey === auth.actorKey;
  // Sala (lobby) tem anfitrião e ajustes; a partida achada na fila (voting) só tem a votação do tema.
  const isRoom = match.status !== 'voting';
  const readyOf = (p: OnlineMatchPlayer) => readyOverride[p.actorKey] ?? p.ready;
  const allReady = players.length > 0 && players.every(readyOf);

  // Ranqueada: duelo precisa de exatamente 2 e 2v2 de exatamente 4 (o servidor confere igual).
  const sizeOk =
    !match.isRanked ||
    (match.playlist === 'duel_1v1' ? players.length === 2 : match.playlist === 'doubles_2v2' ? players.length === 4 : true);
  const canStart = allReady && players.length >= 2 && sizeOk;
  const shownSource = isRoom
    ? match.selectedSource ?? chosenSource ?? preferredSource
    : chosenSource ?? preferredSource;
  const canEdit = isRoom && isHost && match.status === 'lobby' && !match.isRanked;

  const mmrs = match.isRanked ? players.map((p) => p.mmrBefore) : [];
  const mmrHigh = mmrs.length > 1 ? Math.max(...mmrs) : 0;
  const mmrLow = mmrs.length > 1 ? Math.min(...mmrs) : 0;
  const rankGap = mmrHigh - mmrLow;

  const openEdit = () => {
    const base = loadPrefs(match.region ?? 'SA');
    setEditPrefs({
      ...base,
      arena: 'online',
      onlineQueue: 'private',
      regions: match.region ? [match.region] : base.regions,
      mode: match.mode === 'complete' ? 'classic' : match.mode,
      difficulty: match.difficulty,
      questionsCount: match.questionsCount,
      casualMaxPlayers: match.maxPlayers ?? base.casualMaxPlayers,
      multiplayer: 'solo',
      choices: match.settings.choices ?? 4,
      hideCover: match.settings.hideCover === true,
      snippetStart: match.settings.snippetStart ?? 'chorus',
      marathonSeconds: (match.settings.marathonSeconds as StoredPrefs['marathonSeconds'] | undefined) ?? base.marathonSeconds,
    });
    setPicking(true);
  };

  /** O anfitrião aplica a partida nova: mesmo código, mesmos jogadores; o pronto volta ao padrão. */
  const applyEdit = async (source: Source) => {
    if (!editPrefs || saving) return;
    setSaving(true);
    setError(null);
    try {
      const nextMode = editPrefs.mode === 'complete' ? 'classic' : editPrefs.mode;
      await updateLobbyMatch({
        matchId: match.id,
        actorKey: auth.actorKey,
        mode: nextMode,
        difficulty: editPrefs.difficulty,
        questionsCount: editPrefs.questionsCount,
        source,
        settings: roomSettingsFromPrefs({ ...editPrefs, mode: nextMode }),
      });
      setChosenSource(source);
      setReadyOverride({});
      setPicking(false);
      await channelRef.current?.send({ type: 'broadcast', event: 'lobby_reset', payload: {} });
      await channelRef.current?.send({ type: 'broadcast', event: 'source_picked', payload: source });
      await channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      void reloadBundle(match.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('startGameError'));
    } finally {
      setSaving(false);
    }
  };

  if (picking && editPrefs) {
    return (
      <div className="bento-screen mx-auto flex h-full min-h-0 w-full max-w-[90rem] flex-col gap-2 px-3 py-3">
        <div className="bento-hud flex shrink-0 items-center justify-between gap-2 p-1.5 sm:p-2">
          <Button variant="ghost" size="sm" onClick={() => setPicking(false)}>
            ← {t('back')}
          </Button>
          <p className="min-w-0 flex-1 text-right text-xs font-bold text-white text-outline">{t('lobbyEditHint')}</p>
        </div>
        {error && (
          <div role="alert" className="shrink-0 rounded-2xl border-[3px] border-ink bg-candy-red px-3 py-2 text-sm font-bold text-white">
            {error}
          </div>
        )}
        <SetupWizard
          room
          lobbyEdit
          modes={ROOM_MODES}
          prefs={editPrefs}
          onChange={(patch) =>
            setEditPrefs((current) => {
              // v8 ignore: o assistente so monta com editPrefs preenchido.
              /* v8 ignore next -- @preserve */
              return current ? { ...current, ...patch } : current;
            })
          }
          taste={auth.taste}
          isLoading={saving}
          initialSource={shownSource}
          onStart={(source) => void applyEdit(source)}
          onOpenProfile={() => {
            if (auth.user) onInspectProfile(auth.user.id);
          }}
        />
      </div>
    );
  }
  const isDoubles = match.playlist === 'doubles_2v2';
  const shareUrl = `${window.location.origin}/${match.code}`;
  const candidates =
    match.themeCandidates.length > 0
      ? match.themeCandidates
      : [{ id: '0', type: 'chart' as const, name: t('topHits'), emoji: '🔝' }];

  const renderPlayer = (p: OnlineMatchPlayer) => {
    const teamTone = isDoubles ? (p.team === 0 ? 'bg-candy-blue/25' : 'bg-candy-orange/25') : 'bg-white/10';
    const ready = readyOf(p);
    const mine = p.actorKey === auth.actorKey;
    return (
      <li
        key={p.actorKey}
        className={`bento-interactive flex items-center gap-2.5 rounded-2xl border border-white/15 p-2 text-white sm:p-2.5 ${teamTone}`}
      >
        <Avatar value={p.avatarUrl} size="md" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex min-w-0 items-center gap-1">
            {p.userId ? (
              <button
                type="button"
                onClick={() => onInspectProfile(p.userId!)}
                className="min-h-[24px] min-w-0 truncate text-left text-sm font-extrabold hover:text-grape-600 sm:text-base"
              >
                {p.displayName}
              </button>
            ) : (
              <span className="truncate text-sm font-extrabold sm:text-base">{p.displayName}</span>
            )}
            {p.actorKey === match.hostActorKey && (
              <span role="img" aria-label={t('lobbyHost')} title={t('lobbyHost')} className="shrink-0 text-sm">
                👑
              </span>
            )}
            {mine && <Chip tone="green">{t('lobbyYou')}</Chip>}
          </div>
          <div className="truncate text-[11px] font-bold opacity-70 sm:text-xs">
            {t(`title_${p.titleId}` as TranslationKey)}
            {match.isRanked && ` · ${p.mmrBefore} MMR`}
          </div>
          <UserStanding tier={p.tierBefore} division={p.divBefore} level={p.level} xp={p.xp} />
        </div>
        {mine ? (
          <button
            type="button"
            role="switch"
            aria-checked={ready}
            aria-label={t('lobbyToggleReady')}
            onClick={() => void handleReady()}
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border-[3px] border-ink px-2.5 text-xs font-bold ${
              ready ? 'bg-candy-green text-ink shadow-pop-sm' : 'bg-white/10 text-white opacity-80'
            }`}
          >
            <span aria-hidden="true">{ready ? '✓' : '○'}</span>
            {t('lobbyImReady')}
          </button>
        ) : (
          <Chip tone={ready ? 'green' : 'white'} className="shrink-0">
            {ready ? `✓ ${t('lobbyReady')}` : t('lobbyWaiting')}
          </Chip>
        )}
      </li>
    );
  };

  return (
    <div className="bento-screen mx-auto flex h-full min-h-0 w-full max-w-[90rem] flex-col gap-2 px-3 py-2 sm:gap-3 sm:py-3">
      {/* Topo: sair + fila + contagem */}
      <div className="bento-topbar flex shrink-0 items-center justify-between gap-2 p-1.5 sm:p-2">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => void handleCancel()} className="min-h-[40px] shrink-0">
            ← {t('leaveLobbyBtn')}
          </Button>
          <Mark size="sm" light />
          <QuickMuteButton />
          <NetworkPill status={networkStatus} />
        </div>
        <div className="flex min-w-0 items-center justify-end gap-1.5">
          <Chip tone="blue" className="truncate">
            {t(`playlist_${match.playlist}` as TranslationKey)}
          </Chip>
          {voteSecondsLeft !== null && (
            <Chip tone="yellow" className="!text-sm tabular-nums">
              <span aria-hidden="true">⏱</span> {t('votingEndsIn', { n: voteSecondsLeft })}
            </Chip>
          )}
        </div>
      </div>

      {/* Codigo da sala em destaque + acoes pequenas na mesma linha */}
      <Card tone="white" className="bento-panel flex shrink-0 flex-col items-center gap-2 text-center !p-3 !text-white">
        <div className="flex items-baseline gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-widest opacity-60">{t('roomCodeShort')}</span>
          <div
            aria-label={`${t('roomCodeShort')}: ${match.code}`}
            className="select-all font-display text-3xl font-bold leading-none tracking-[0.18em] text-candy-yellow sm:text-5xl"
          >
            {match.code}
          </div>
        </div>
        <div className="grid w-full max-w-2xl grid-cols-3 items-stretch gap-2">
          <Button variant="blue" size="sm" onClick={() => copy('code', match.code)} className="min-h-[40px] !px-2 text-xs">
            {copied === 'code' ? `✓ ${t('lobbyCopied')}` : t('lobbyCopyCode')}
          </Button>
          <Button variant="light" size="sm" onClick={() => void shareRoom(shareUrl)} className="min-h-[40px] !px-2 text-xs">
            {copied === 'link' ? `✓ ${t('lobbyCopied')}` : `🔗 ${t('lobbyCopyLink')}`}
          </Button>
          {auth.isAuthenticated ? (
            <Button variant="pink" size="sm" onClick={() => onOpenFriendsInvite(match.code)} className="min-h-[40px] !px-2 text-xs">
              + {t('inviteBtn')}
            </Button>
          ) : (
            <span aria-hidden="true" />
          )}
        </div>
      </Card>

      {match.isRanked && rankGap >= RANK_GAP_WARNING_MMR && (
        <div
          role="alert"
          data-testid="rank-gap-banner"
          className="shrink-0 rounded-2xl border-[3px] border-ink bg-candy-yellow px-3 py-1.5 text-xs font-bold leading-snug text-ink"
        >
          ⚠️ {t('lobbyRankGap', { high: mmrHigh, low: mmrLow, n: rankGap })}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="shrink-0 rounded-2xl border-[3px] border-ink bg-white px-3 py-1.5 text-xs font-bold text-ink"
        >
          {notice}
        </div>
      )}

      {/* Corpo: jogadores + votacao/fonte (cada painel rola por dentro quando faltar altura) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] gap-2 sm:gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(17rem,0.72fr)] lg:grid-rows-1">
        <Card tone="paper" className="bento-panel flex min-h-0 flex-col gap-2 !p-3 !text-white">
          <div className="bento-hud flex shrink-0 items-center justify-between gap-2 p-1.5 sm:p-2">
            <h3 className="font-display text-base font-bold sm:text-lg">
              {t('playersInRoom')} ({players.length}/{match.maxPlayers})
            </h3>
            {isDoubles && <Chip tone="grape">{t('blueVsOrange')}</Chip>}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {isDoubles ? (
              <div className="flex flex-col gap-2">
                {([0, 1] as const).map((team) => (
                  <div key={team} className="flex flex-col gap-1.5">
                    <Chip tone={team === 0 ? 'blue' : 'orange'} className="self-start">
                      {team === 0 ? t('teamBlue') : t('teamOrange')}
                    </Chip>
                    <ul className="flex flex-col gap-1.5">{players.filter((p) => p.team === team).map(renderPlayer)}</ul>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">{players.map(renderPlayer)}</ul>
            )}
          </div>
        </Card>

        <Card tone="paper" className="bento-panel flex min-h-0 flex-col gap-2 !p-3 !text-white lg:min-h-0">
          <div className="shrink-0">
            <h3 className="font-display text-base font-bold sm:text-lg">
              {isRoom ? t('selectedSource') : t('themeVoteTitle')}
            </h3>
            {!isRoom && <p className="text-xs font-semibold opacity-70">{t('themeVoteSubtitle')}</p>}
          </div>

          <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
            {isRoom && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip tone="grape">{t(`mode_${match.mode}` as TranslationKey)}</Chip>
                <Chip tone="white">{t(`diff_${match.difficulty}` as TranslationKey)}</Chip>
                <Chip tone="white">{match.questionsCount}</Chip>
                {canEdit && (
                  <Button variant="blue" size="sm" onClick={openEdit} className="ml-auto min-h-[36px] !px-3 text-xs">
                    {t('lobbyEditMatch')}
                  </Button>
                )}
              </div>
            )}
            {isRoom && match.isRanked ? (
              <div className="flex items-center gap-2 rounded-2xl border-[3px] border-ink bg-candy-green p-2">
                <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center text-3xl">
                  🔝
                </span>
                <div className="min-w-0 truncate font-display text-lg font-bold">{t('topHits')}</div>
              </div>
            ) : shownSource ? (
              <div className="flex items-center gap-2 rounded-2xl border-[3px] border-ink bg-candy-green p-2">
                {shownSource.image ? (
                  <img src={shownSource.image} alt="" className="h-10 w-10 rounded-xl border-[3px] border-ink object-cover sm:h-14 sm:w-14" />
                ) : (
                  <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center text-3xl sm:h-14 sm:w-14">
                    {shownSource.emoji ?? '🎵'}
                  </span>
                )}
                <div className="min-w-0">
                  {!isRoom && (
                    <div className="text-[10px] font-extrabold uppercase tracking-wide">{t('selectedSource')}</div>
                  )}
                  <div className="truncate font-display text-lg font-bold sm:text-xl">{shownSource.name}</div>
                </div>
              </div>
            ) : !isRoom ? (
              candidates.map((cand, idx) => {
                const votesForThis = Object.values(match.themeVotes).filter((v) => v === idx).length;
                const active = myVote === idx;
                return (
                  <button
                    key={`${cand.type}-${cand.id}-${idx}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void handleVote(idx)}
                    className={`flex min-h-[52px] items-center gap-2 rounded-2xl border-[3px] border-ink p-2 text-left transition-all active:translate-y-[2px] ${
                      active ? 'bg-candy-yellow shadow-pop-sm' : 'bg-white hover:bg-grape-50'
                    }`}
                  >
                    {cand.image ? (
                      <img
                        src={cand.image}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-xl border-[3px] border-ink object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[3px] border-ink bg-grape-100 text-xl"
                      >
                        {cand.emoji ?? '🎵'}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate font-display text-base font-bold">{cand.name}</span>
                    <Chip tone={active ? 'white' : 'grape'} className="tabular-nums">
                      {votesForThis} {t('votesShort')}
                    </Chip>
                  </button>
                );
              })
            ) : (
              <p className="text-sm font-semibold opacity-70">{t('lobbyPickMusic')}</p>
            )}
          </div>
        </Card>
        {isDesktop && (
          <aside className="bento-panel flex min-h-0 flex-col !p-3" aria-label={t('chatToggle')}>
            <MatchChatDrawer docked lines={chat} draft={draft} onDraft={setDraft} onSend={() => void pushChat(draft)} />
          </aside>
        )}
      </div>

      {/* Rodape: erro + uma unica linha de acoes (chat compacto no celular + iniciar) */}
      <div className="relative flex shrink-0 flex-col gap-1.5">
        {error && (
          <div role="alert" className="rounded-2xl border-[3px] border-ink bg-candy-red px-3 py-1.5 text-sm font-bold text-white">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2">
          {!isDesktop && <MatchChatDrawer compact lines={chat} draft={draft} onDraft={setDraft} onSend={() => void pushChat(draft)} />}

          {match.status === 'lobby' &&
            (isHost ? (
              <Button
                variant="green"
                size="md"
                disabled={starting || !canStart}
                onClick={() => void triggerSeedMatch()}
                className="min-w-0 flex-1"
              >
                {starting ? '...' : t('startOnlineMatchBtn')}
              </Button>
            ) : (
              <div className="min-w-0 flex-1 text-center text-sm font-bold text-white">{t('waitingHostStart')}</div>
            ))}
        </div>

        {match.status === 'lobby' && isHost && !canStart && (
          <p className="text-center text-xs font-bold text-white">
            {players.length < 2 || !sizeOk ? t('lobbyNeedPlayers') : t('lobbyNeedReady')}
          </p>
        )}
      </div>
    </div>
  );
}
