import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { Source } from '../../types/game';
import { OnlineMatch, OnlineMatchPlayer, OnlineQueueType, RegionId } from '../../types/online';
import {
  enqueueOrFindMatch,
  fetchMatchBundle,
  leaveQueue,
  pickWinningTheme,
  seedOnlineMatchRounds,
  submitThemeVote,
} from '../../online/matchmaking';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import RankEmblem from '../rank/RankEmblem';
import LoadingSpinner from '../LoadingSpinner';
import type { TranslationKey } from '../../i18n/translations';

interface Props {
  mode: 'queue' | 'room';
  initialMatchId: string | null;
  queuePlaylist: Exclude<OnlineQueueType, 'private'>;
  regions: RegionId[];
  tasteCandidates: Source[];
  preferredSource: Source | null;
  onMatchPlaying: (matchId: string) => void;
  onCancel: () => void;
  onOpenFriendsInvite: (roomCode: string) => void;
  onInspectProfile: (userId: string) => void;
}

interface QuickChatMsg {
  id: string;
  sender: string;
  textKey: TranslationKey;
}

const QUICK_CHAT_KEYS: TranslationKey[] = ['qcGoodLuck', 'qcNiceTaste', 'qcReady', 'qcLetsGo'];

export default function OnlineLobby({
  mode,
  initialMatchId,
  queuePlaylist,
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
  const [quickChats, setQuickChats] = useState<QuickChatMsg[]>([]);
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
      .on('broadcast', { event: 'quick_chat' }, ({ payload }) => {
        const msg = payload as QuickChatMsg;
        setQuickChats((prev) => [...prev.slice(-3), msg]);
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
    seededRef.current = true;
    setStarting(true);
    try {
      const winner = preferredSource ?? pickWinningTheme(match);
      await seedOnlineMatchRounds(match, winner);
      await channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      onMatchPlaying(match.id);
    } catch (err) {
      seededRef.current = false;
      setStarting(false);
      setError(err instanceof Error ? err.message : t('startGameError'));
    }
  }, [match, preferredSource, onMatchPlaying, t]);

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

  const handleQuickChat = async (textKey: TranslationKey) => {
    if (!channelRef.current) return;
    const msg: QuickChatMsg = {
      id: `${Date.now()}_${Math.random()}`,
      sender: auth.displayName,
      textKey,
    };
    setQuickChats((prev) => [...prev.slice(-3), msg]);
    await channelRef.current.send({ type: 'broadcast', event: 'quick_chat', payload: msg });
  };

  const handleCancel = async () => {
    if (!matchId) {
      await leaveQueue(auth.actorKey);
    }
    auth.setPresenceActivity('online');
    onCancel();
  };

  /* -------------------- Renderizacao 1: Buscando fila -------------------- */
  if (!matchId || !match) {
    const mmrRange = 120 + searchSeconds * 15;
    return (
      <div className="h-full flex flex-col items-center justify-center px-4 py-4 font-['Outfit'] text-center gap-4">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <span className="shockwave" />
          <LoadingSpinner size="large" />
        </div>

        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#4ff4f9]">
            {t(`playlist_${queuePlaylist}` as TranslationKey)} · {regions.join(', ')}
          </div>
          <h2 className="text-2xl font-extrabold text-white mt-1">{t('searchingMatchTitle')}</h2>
          <p className="text-xs text-[#ffffff90] mt-1 tabular-nums">
            {searchSeconds}s · {queuePlaylist !== 'casual' ? `±${Math.min(600, mmrRange)} MMR` : t('casualQueueDesc')}
          </p>
        </div>

        {error && <p className="text-xs text-[#ff8a8a] max-w-sm">{error}</p>}

        <button
          type="button"
          onClick={() => void handleCancel()}
          className="h-[2.7rem] px-6 rounded-xl bg-[#ffffff12] border border-[#ffffff25] text-white font-bold text-sm hover:bg-[#ff3d7130] hover:border-[#ff3d71]"
        >
          {t('cancelSearchBtn')}
        </button>
      </div>
    );
  }

  /* -------------------- Renderizacao 2: Sala / Votacao ------------------- */
  const isHost = match.hostActorKey === auth.actorKey;
  const shareUrl = `${window.location.origin}?room=${match.code}`;
  const candidates =
    match.themeCandidates.length > 0
      ? match.themeCandidates
      : [{ id: '0', type: 'chart' as const, name: t('topHits'), emoji: '🔝' }];

  return (
    <div className="h-full max-w-[66rem] mx-auto flex flex-col gap-[clamp(0.4rem,1.2vh,0.85rem)] px-[clamp(0.6rem,2vw,1.5rem)] py-[clamp(0.5rem,1.5vh,1.2rem)] font-['Outfit']">
      {/* Topo da sala */}
      <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => void handleCancel()}
          className="h-[2.2rem] px-3 rounded-xl bg-[#ffffff0c] border border-[#ffffff20] text-xs font-semibold text-white hover:bg-[#ffffff18]"
        >
          ← {t('leaveLobbyBtn')}
        </button>

        <div className="text-center">
          <div className="text-xs font-bold text-[#4ff4f9] uppercase tracking-wider">
            {t(`playlist_${match.playlist}` as TranslationKey)} · {match.region}
          </div>
          {voteSecondsLeft !== null && (
            <div className="text-xs text-[#ffd166] font-bold tabular-nums">
              {t('votingEndsIn', { n: voteSecondsLeft })}
            </div>
          )}
        </div>

        {/* Codigo de Sala copiavel + Convite */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(match.code);
              setCopied('code');
              setTimeout(() => setCopied(null), 1500);
            }}
            className="h-[2.2rem] px-3 rounded-xl bg-[#4ff4f918] border border-[#4ff4f960] text-xs font-extrabold text-[#4ff4f9] tracking-widest"
          >
            {copied === 'code' ? '✓ COPIED' : `${t('roomCodeShort')}: ${match.code}`}
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(shareUrl);
              setCopied('link');
              setTimeout(() => setCopied(null), 1500);
            }}
            className="h-[2.2rem] px-2.5 rounded-xl bg-[#ffffff10] border border-[#ffffff20] text-xs font-semibold text-white"
          >
            {copied === 'link' ? '✓' : '🔗'}
          </button>
          {auth.isAuthenticated && (
            <button
              type="button"
              onClick={() => onOpenFriendsInvite(match.code)}
              className="h-[2.2rem] px-2.5 rounded-xl bg-[#9c6fff30] border border-[#9c6fff80] text-xs font-bold text-white"
            >
              + {t('inviteBtn')}
            </button>
          )}
        </div>
      </div>

      {/* Corpo: Jogadores + Votacao de 3 Temas */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Lista de jogadores / times */}
        <div className="min-h-0 p-3 rounded-2xl bg-[#ffffff08] border border-[#ffffff14] flex flex-col gap-2">
          <div className="shrink-0 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              {t('playersInRoom')} ({players.length})
            </h3>
            {match.playlist === 'doubles_2v2' && (
              <span className="text-xs text-[#cbd5e1]">{t('blueVsOrange')}</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 content-start flex-1 min-h-0">
            {players.map((p) => {
              const teamBorder =
                match.playlist === 'doubles_2v2'
                  ? p.team === 0
                    ? 'border-[#38bdf8]'
                    : 'border-[#fb923c]'
                  : 'border-[#ffffff1a]';
              return (
                <div
                  key={p.actorKey}
                  className={`p-2.5 rounded-xl bg-[#0b1020]/75 border ${teamBorder} flex items-center gap-2.5`}
                >
                  {match.isRanked ? (
                    <RankEmblem tier={p.tierBefore} size="sm" />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-[#ffffff12] flex items-center justify-center text-lg shrink-0">
                      {p.avatarUrl.startsWith('http') ? '🎧' : p.avatarUrl}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 leading-tight">
                    {p.userId ? (
                      <button
                        type="button"
                        onClick={() => onInspectProfile(p.userId!)}
                        className="text-xs font-bold text-white hover:text-[#4ff4f9] truncate block text-left"
                      >
                        {p.displayName}
                      </button>
                    ) : (
                      <div className="text-xs font-bold text-white truncate">{p.displayName}</div>
                    )}
                    <div className="text-[0.65rem] text-[#4ff4f9] truncate">
                      {t(`title_${p.titleId}` as TranslationKey)}
                      {match.isRanked && ` · ${p.mmrBefore} MMR`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Chat estilo Rocket League */}
          <div className="shrink-0 pt-2 border-t border-[#ffffff12] flex flex-col gap-1.5">
            <div className="min-h-[1.3rem] flex flex-wrap gap-2 text-xs">
              {quickChats.map((msg) => (
                <span key={msg.id} className="px-2 py-0.5 rounded-full bg-[#ffffff10] text-white">
                  <b className="text-[#4ff4f9]">{msg.sender}:</b> {t(msg.textKey)}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {QUICK_CHAT_KEYS.map((key, idx) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => void handleQuickChat(key)}
                  className="h-[1.9rem] px-1.5 rounded-lg bg-[#ffffff0a] hover:bg-[#ffffff18] border border-[#ffffff18] text-[0.7rem] text-[#cbd5e1] truncate"
                >
                  [{idx + 1}] {t(key)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Votacao de Tema baseada nos gostos */}
        <div className="min-h-0 p-3 rounded-2xl bg-[#ffffff08] border border-[#ffffff14] flex flex-col justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">{t('themeVoteTitle')}</h3>
            <p className="text-xs text-[#ffffff80]">{t('themeVoteSubtitle')}</p>
          </div>

          <div className="flex-1 min-h-0 flex flex-col justify-center gap-2">
            {preferredSource ? (
              <div className="p-3 rounded-xl bg-[#4ff4f918] border border-[#4ff4f9] flex items-center gap-3">
                {preferredSource.image ? (
                  <img src={preferredSource.image} alt="" className="w-11 h-11 rounded-lg object-cover" />
                ) : (
                  <span className="text-2xl">{preferredSource.emoji ?? '🎵'}</span>
                )}
                <div>
                  <div className="text-xs text-[#4ff4f9] font-bold">{t('selectedSource')}</div>
                  <div className="text-sm font-extrabold text-white">{preferredSource.name}</div>
                </div>
              </div>
            ) : (
              candidates.map((cand, idx) => {
                const votesForThis = Object.values(match.themeVotes).filter((v) => v === idx).length;
                const active = myVote === idx;
                return (
                  <button
                    key={`${cand.type}-${cand.id}-${idx}`}
                    type="button"
                    onClick={() => void handleVote(idx)}
                    className={`p-2.5 rounded-xl border flex items-center gap-3 text-left transition-all ${
                      active
                        ? 'bg-[#4ff4f922] border-[#4ff4f9] shadow-[0_0_14px_rgba(79,244,249,0.25)]'
                        : 'bg-[#0b1020]/70 border-[#ffffff18] hover:border-[#4ff4f960]'
                    }`}
                  >
                    {cand.image ? (
                      <img src={cand.image} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-[#ffffff10] flex items-center justify-center text-xl shrink-0">
                        {cand.emoji ?? '🎵'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white truncate">{cand.name}</div>
                      <div className="text-xs text-[#ffffff80]">{t('voteClickHint')}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#ffffff14] text-xs font-extrabold text-[#4ff4f9] tabular-nums">
                      {votesForThis} {t('votesShort')}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {error && <div className="text-xs text-[#ff8a8a]">{error}</div>}

          {match.status === 'lobby' && (
            <div className="shrink-0">
              {isHost ? (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void triggerSeedMatch()}
                  className="w-full h-[2.8rem] rounded-xl font-extrabold text-sm bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-[#0f1729] hover:scale-[1.01] active:scale-95 disabled:opacity-50"
                >
                  {starting ? '...' : t('startOnlineMatchBtn')}
                </button>
              ) : (
                <div className="text-center text-xs text-[#ffffff90] py-2">{t('waitingHostStart')}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
