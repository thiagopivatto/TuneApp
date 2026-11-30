import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { GameMode, Source } from '../../types/game';
import { OnlineMatch, OnlineMatchPlayer, OnlineQueueType, RegionId } from '../../types/online';
import {
  enqueueOrFindMatch,
  fetchMatchBundle,
  leaveQueue,
  pickWinningTheme,
  seedOnlineMatchRounds,
  setPlayerReady,
  submitThemeVote,
  updateLobbyMatch,
  type OnlineSeedOptions,
} from '../../online/matchmaking';
import SetupWizard from '../home/SetupWizard';
import { loadPrefs, type StoredPrefs } from '../home/prefs';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import UserStanding from '../game/UserStanding';
import { Avatar, Button, Card, Chip } from '../ui';
import MatchChatDrawer from './MatchChatDrawer';
import type { TranslationKey } from '../../i18n/translations';

interface Props {
  mode: 'queue' | 'room';
  initialMatchId: string | null;
  queuePlaylist: Exclude<OnlineQueueType, 'private'>;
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

/** Modos que a sala aceita (o servidor confere a mesma lista). */
const ROOM_MODES: GameMode[] = ['classic', 'artist', 'year', 'marathon'];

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
  /** Ajustes do anfitrião que valem online (alternativas); só mudam ao alterar a partida. */
  const [lobbyExtras, setLobbyExtras] = useState<{ choices: 3 | 4 | 5 }>({ choices: 4 });
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const seededRef = useRef(false);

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
          playlist: queuePlaylist,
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
      setMatch(bundle.match);
      setPlayers(bundle.players);
      if (bundle.match.status === 'playing' && bundle.rounds.length > 0) {
        onMatchPlaying(id);
      }
    }
  }, [onMatchPlaying]);

  useEffect(() => {
    if (!matchId || !supabase) return;
    void reloadBundle(matchId);

    const channel = supabase
      .channel(`match-lobby:${matchId}`)
      .on('broadcast', { event: 'refresh' }, () => {
        void reloadBundle(matchId);
      })
      .on('broadcast', { event: 'lobby_reset' }, () => {
        // O anfitrião mudou a partida: quem estava pronto precisa confirmar de novo.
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
      .subscribe();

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
      const extras: OnlineSeedOptions = {};
      if (match.playlist === 'private' && !match.isRanked) {
        if (lobbyExtras.choices !== 4) extras.choices = lobbyExtras.choices;
      }
      if (Object.keys(extras).length > 0) {
        await seedOnlineMatchRounds(match, winner, auth.taste ?? undefined, extras);
      } else if (auth.taste) {
        await seedOnlineMatchRounds(match, winner, auth.taste);
      } else {
        await seedOnlineMatchRounds(match, winner);
      }
      await channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      onMatchPlaying(match.id);
    } catch (err) {
      seededRef.current = false;
      setStarting(false);
      setError(err instanceof Error ? err.message : t('startGameError'));
    }
  }, [match, players.length, chosenSource, preferredSource, lobbyExtras, onMatchPlaying, t, auth.taste]);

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

  const handleReady = async () => {
    if (!match) return;
    const mine = players.find((p) => p.actorKey === auth.actorKey);
    const next = !(readyOverride[auth.actorKey] ?? mine?.ready ?? false);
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
      <div className="h-full min-h-0 flex flex-col items-center justify-center gap-5 px-4 py-4 text-center">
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
    );
  }

  /* -------------------- Renderizacao 2: Sala / Votacao ------------------- */
  const isHost = match.hostActorKey === auth.actorKey;
  const isPrivate = match.playlist === 'private';
  const mineReady = readyOverride[auth.actorKey] ?? players.find((p) => p.actorKey === auth.actorKey)?.ready ?? false;
  const allReady = players.length > 0 && players.every((p) => readyOverride[p.actorKey] ?? p.ready);

  const canStart = allReady && players.length >= 2;
  const shownSource = isPrivate ? match.selectedSource ?? chosenSource ?? preferredSource : chosenSource ?? preferredSource;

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
      choices: lobbyExtras.choices,
    });
    setPicking(true);
  };

  /** O anfitrião aplica a partida nova: mesmo código, mesmos jogadores; todos confirmam de novo. */
  const applyEdit = async (source: Source) => {
    if (!editPrefs || saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateLobbyMatch({
        matchId: match.id,
        actorKey: auth.actorKey,
        mode: editPrefs.mode === 'complete' ? 'classic' : editPrefs.mode,
        difficulty: editPrefs.difficulty,
        questionsCount: editPrefs.questionsCount,
        source,
      });
      setChosenSource(source);
      setLobbyExtras({ choices: editPrefs.choices });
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
      <div className="flex h-full min-h-0 flex-col gap-2 px-3 py-3">
        <div className="flex shrink-0 items-center justify-between gap-2">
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
          onChange={(patch) => setEditPrefs((current) => (current ? { ...current, ...patch } : current))}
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
  const shareUrl = `${window.location.origin}?room=${match.code}`;
  const candidates =
    match.themeCandidates.length > 0
      ? match.themeCandidates
      : [{ id: '0', type: 'chart' as const, name: t('topHits'), emoji: '🔝' }];

  const renderPlayer = (p: OnlineMatchPlayer) => {
    const teamTone = isDoubles ? (p.team === 0 ? 'bg-candy-blue/25' : 'bg-candy-orange/25') : 'bg-white';
    return (
      <li
        key={p.actorKey}
        className={`flex flex-wrap items-center gap-2 p-2 rounded-2xl border-[3px] border-ink ${teamTone}`}
      >
        <Avatar value={p.avatarUrl} size="md" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-1.5 flex-wrap">
            {p.userId ? (
              <button
                type="button"
                onClick={() => onInspectProfile(p.userId!)}
                className="min-h-[28px] text-base font-extrabold truncate text-left hover:text-grape-600"
              >
                {p.displayName}
              </button>
            ) : (
              <span className="text-base font-extrabold truncate">{p.displayName}</span>
            )}
            {p.actorKey === match.hostActorKey && <Chip tone="yellow">👑 {t('lobbyHost')}</Chip>}
            {p.actorKey === auth.actorKey && <Chip tone="green">{t('lobbyYou')}</Chip>}
          </div>
          <div className="text-xs font-bold opacity-70 truncate">
            {t(`title_${p.titleId}` as TranslationKey)}
            {match.isRanked && ` · ${p.mmrBefore} MMR`}
          </div>
          <UserStanding tier={p.tierBefore} division={p.divBefore} level={p.level} xp={p.xp} />
        </div>
        <Chip tone={(readyOverride[p.actorKey] ?? p.ready) ? 'green' : 'white'} className="shrink-0">
          {(readyOverride[p.actorKey] ?? p.ready) ? `✓ ${t('lobbyReady')}` : t('lobbyWaiting')}
        </Chip>
      </li>
    );
  };

  return (
    <div className="h-full min-h-0 w-full max-w-4xl mx-auto flex flex-col gap-3 px-3 py-3">
      {/* Topo: sair + modo/regiao + contagem */}
      <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
        <Button variant="ghost" size="sm" onClick={() => void handleCancel()} className="min-h-[44px]">
          ← {t('leaveLobbyBtn')}
        </Button>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <Chip tone="blue">{t(`playlist_${match.playlist}` as TranslationKey)}</Chip>
          {voteSecondsLeft !== null && (
            <Chip tone="yellow" className="!text-sm tabular-nums">
              <span aria-hidden="true">⏱</span> {t('votingEndsIn', { n: voteSecondsLeft })}
            </Chip>
          )}
        </div>
      </div>

      {/* Codigo da sala em destaque */}
      <Card tone="white" className="shrink-0 !p-3 flex flex-col items-center gap-2 text-center">
        <div className="text-xs font-extrabold uppercase tracking-widest opacity-60">{t('roomCodeShort')}</div>
        <div
          aria-label={`${t('roomCodeShort')}: ${match.code}`}
          className="font-display text-4xl sm:text-5xl font-bold tracking-[0.18em] leading-none text-grape-600 select-all"
        >
          {match.code}
        </div>
        <div className="w-full flex flex-wrap gap-2 justify-center">
          <Button
            variant="blue"
            size="sm"
            onClick={() => copy('code', match.code)}
            className="flex-1 min-w-[7rem] min-h-[44px]"
          >
            {copied === 'code' ? `✓ ${t('lobbyCopied')}` : t('lobbyCopyCode')}
          </Button>
          <Button
            variant="light"
            size="sm"
            onClick={() => void shareRoom(shareUrl)}
            className="flex-1 min-w-[7rem] min-h-[44px]"
          >
            {copied === 'link' ? `✓ ${t('lobbyCopied')}` : `🔗 ${t('lobbyCopyLink')}`}
          </Button>
          {auth.isAuthenticated && (
            <Button
              variant="pink"
              size="sm"
              onClick={() => onOpenFriendsInvite(match.code)}
              className="flex-1 min-w-[7rem] min-h-[44px]"
            >
              + {t('inviteBtn')}
            </Button>
          )}
        </div>
      </Card>

      {/* Corpo: jogadores + votacao (rola por dentro; no desktop cada painel rola sozinho) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 scroll-y lg:grid-cols-2 lg:grid-rows-1 lg:[@media(min-height:640px)]:overflow-hidden">
        <Card tone="paper" className="!p-3 flex flex-col gap-2 lg:min-h-0">
          <div className="shrink-0 flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold">
              {t('playersInRoom')} ({players.length}/{match.maxPlayers})
            </h3>
            {isDoubles && <Chip tone="grape">{t('blueVsOrange')}</Chip>}
          </div>

          <div className="lg:flex-1 lg:min-h-0 lg:scroll-y">
            {isDoubles ? (
              <div className="flex flex-col gap-3">
                {([0, 1] as const).map((team) => (
                  <div key={team} className="flex flex-col gap-2">
                    <Chip tone={team === 0 ? 'blue' : 'orange'} className="self-start">
                      {team === 0 ? t('teamBlue') : t('teamOrange')}
                    </Chip>
                    <ul className="flex flex-col gap-2">
                      {players.filter((p) => p.team === team).map(renderPlayer)}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="flex flex-col gap-2">{players.map(renderPlayer)}</ul>
            )}
          </div>
        </Card>

        <Card tone="paper" className="!p-3 flex flex-col gap-2 lg:min-h-0">
          <div className="shrink-0">
            <h3 className="font-display text-lg font-bold">{t('themeVoteTitle')}</h3>
            <p className="text-xs font-semibold opacity-70">{t('themeVoteSubtitle')}</p>
          </div>

          <div className="flex flex-col gap-2 lg:flex-1 lg:min-h-0 lg:scroll-y">
            {isPrivate && isHost && match.status === 'lobby' && (
              <Button variant="blue" size="md" block onClick={openEdit}>
                {t('lobbyEditMatch')}
              </Button>
            )}
            {isPrivate && (
              <div className="flex flex-wrap gap-1.5">
                <Chip tone="grape">{t(`mode_${match.mode}` as TranslationKey)}</Chip>
                <Chip tone="white">{t(`diff_${match.difficulty}` as TranslationKey)}</Chip>
                <Chip tone="white">{match.questionsCount}</Chip>
              </div>
            )}
            {shownSource ? (
              <div className="p-3 rounded-2xl border-[3px] border-ink bg-candy-green flex items-center gap-3">
                {shownSource.image ? (
                  <img src={shownSource.image} alt="" className="w-14 h-14 rounded-2xl border-[3px] border-ink object-cover" />
                ) : (
                  <span aria-hidden="true" className="w-14 h-14 flex items-center justify-center text-4xl">
                    {shownSource.emoji ?? '🎵'}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide">{t('selectedSource')}</div>
                  <div className="font-display text-xl font-bold truncate">{shownSource.name}</div>
                </div>
              </div>
            ) : !isPrivate ? (
              candidates.map((cand, idx) => {
                const votesForThis = Object.values(match.themeVotes).filter((v) => v === idx).length;
                const active = myVote === idx;
                return (
                  <button
                    key={`${cand.type}-${cand.id}-${idx}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void handleVote(idx)}
                    className={`min-h-[64px] p-2.5 rounded-2xl border-[3px] border-ink flex items-center gap-3 text-left transition-all active:translate-y-[2px] ${
                      active ? 'bg-candy-yellow shadow-pop-sm' : 'bg-white hover:bg-grape-50'
                    }`}
                  >
                    {cand.image ? (
                      <img
                        src={cand.image}
                        alt=""
                        className="w-12 h-12 rounded-xl border-[3px] border-ink object-cover shrink-0"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-12 h-12 rounded-xl border-[3px] border-ink bg-grape-100 flex items-center justify-center text-2xl shrink-0"
                      >
                        {cand.emoji ?? '🎵'}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 font-display text-lg font-bold truncate">{cand.name}</span>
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
      </div>

      <div className="shrink-0 flex flex-col gap-2">
        {error && (
          <div role="alert" className="px-3 py-2 rounded-2xl border-[3px] border-ink bg-candy-red text-white text-sm font-bold">
            {error}
          </div>
        )}

        <MatchChatDrawer lines={chat} draft={draft} onDraft={setDraft} onSend={() => void pushChat(draft)} />

        <Button
          variant={mineReady ? 'green' : 'light'}
          size="md"
          block
          aria-pressed={mineReady}
          onClick={() => void handleReady()}
        >
          {mineReady ? `✓ ${t('lobbyReady')}` : t('lobbyImReady')}
        </Button>

        {match.status === 'lobby' &&
          (isHost ? (
            <>
              <Button variant="green" size="lg" block disabled={starting || !canStart} onClick={() => void triggerSeedMatch()}>
                {starting ? '...' : t('startOnlineMatchBtn')}
              </Button>
              {players.length < 2 ? (
                <p className="text-center text-xs font-bold text-white">{t('lobbyNeedPlayers')}</p>
              ) : (
                !allReady && <p className="text-center text-xs font-bold text-white">{t('lobbyNeedReady')}</p>
              )}
            </>
          ) : (
            <div className="text-center text-sm font-bold text-white py-1">{t('waitingHostStart')}</div>
          ))}
      </div>
    </div>
  );
}
