import { supabase } from '../lib/supabase';
import { Difficulty, GameMode, Source } from '../types/game';
import {
  OnlineMatch,
  OnlineMatchPlayer,
  OnlineQueueType,
  OnlineRoundPublic,
  OnlineRoundReveal,
  RegionId,
} from '../types/online';
import { getBaseTimeLimit } from '../game/rules';
import { buildQuestions, getTrackDetails, getTracksForSource } from '../services/music';

function mapMatchRow(row: Record<string, unknown>): OnlineMatch {
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    playlist: (row.playlist as OnlineQueueType) ?? 'casual',
    isRanked: Boolean(row.is_ranked),
    region: (row.region as RegionId) ?? 'SA',
    hostActorKey: String(row.host_actor_key ?? ''),
    status: (row.status as OnlineMatch['status']) ?? 'voting',
    mode: (row.mode as GameMode) ?? 'classic',
    difficulty: (row.difficulty as Difficulty) ?? 'medium',
    questionsCount: Number(row.questions_count ?? 10),
    themeCandidates: Array.isArray(row.theme_candidates) ? (row.theme_candidates as Source[]) : [],
    themeVotes:
      row.theme_votes && typeof row.theme_votes === 'object'
        ? (row.theme_votes as Record<string, number>)
        : {},
    selectedSource: row.selected_source ? (row.selected_source as Source) : null,
    currentRound: Number(row.current_round ?? 0),
    roundStartedAt: row.round_started_at ? String(row.round_started_at) : null,
  };
}

function mapMatchPlayerRow(row: Record<string, unknown>): OnlineMatchPlayer {
  return {
    actorKey: String(row.actor_key),
    userId: row.user_id ? String(row.user_id) : null,
    displayName: String(row.display_name ?? 'Player'),
    avatarUrl: String(row.avatar_url ?? '🎧'),
    titleId: String(row.title_id ?? 'rookie_listener'),
    team: (Number(row.team ?? 0) === 1 ? 1 : 0) as 0 | 1,
    mmrBefore: Number(row.mmr_before ?? 600),
    mmrAfter: row.mmr_after !== null && row.mmr_after !== undefined ? Number(row.mmr_after) : null,
    tierBefore: Number(row.tier_before ?? 0),
    tierAfter: row.tier_after !== null && row.tier_after !== undefined ? Number(row.tier_after) : null,
    divBefore: Number(row.div_before ?? 0),
    divAfter: row.div_after !== null && row.div_after !== undefined ? Number(row.div_after) : null,
    rewardLevelAfter:
      row.reward_level_after !== null && row.reward_level_after !== undefined
        ? Number(row.reward_level_after)
        : null,
    rewardWinsAfter:
      row.reward_wins_after !== null && row.reward_wins_after !== undefined
        ? Number(row.reward_wins_after)
        : null,
    score: Number(row.score ?? 0),
    combo: Number(row.combo ?? 0),
    bestCombo: Number(row.best_combo ?? 0),
    correct: Number(row.correct ?? 0),
    fastestMs: row.fastest_ms !== null && row.fastest_ms !== undefined ? Number(row.fastest_ms) : null,
    placement: row.placement !== null && row.placement !== undefined ? Number(row.placement) : null,
    ready: Boolean(row.ready),
  };
}

function mapRoundPublicRow(row: Record<string, unknown>): OnlineRoundPublic {
  return {
    roundIndex: Number(row.round_index ?? 0),
    trackId: String(row.track_id ?? ''),
    previewUrl: String(row.preview_url ?? ''),
    coverUrl: String(row.cover_url ?? ''),
    kind: (row.kind as OnlineRoundPublic['kind']) ?? 'title',
    options: Array.isArray(row.options) ? (row.options as string[]) : [],
    limitMs: Number(row.limit_ms ?? 10000),
  };
}

export async function enqueueOrFindMatch(params: {
  actorKey: string;
  displayName: string;
  avatarUrl: string;
  titleId: string;
  playlist: Exclude<OnlineQueueType, 'private'>;
  regions: RegionId[];
  tasteCandidates: Source[];
}): Promise<string | null> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const { data, error } = await supabase.rpc('find_or_enqueue_match', {
    p_actor_key: params.actorKey,
    p_display_name: params.displayName,
    p_avatar_url: params.avatarUrl,
    p_title_id: params.titleId,
    p_playlist: params.playlist,
    p_regions: params.regions.length > 0 ? params.regions : ['SA'],
    p_taste: params.tasteCandidates,
  });
  if (error) throw new Error(error.message);
  return data ? String(data) : null;
}

export async function leaveQueue(actorKey: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('leave_matchmaking_queue', { p_actor_key: actorKey });
}

export async function createRoom(params: {
  actorKey: string;
  displayName: string;
  avatarUrl: string;
  titleId: string;
  region: RegionId;
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  tasteCandidates: Source[];
}): Promise<string> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const { data, error } = await supabase.rpc('create_private_room', {
    p_actor_key: params.actorKey,
    p_display_name: params.displayName,
    p_avatar_url: params.avatarUrl,
    p_title_id: params.titleId,
    p_region: params.region,
    p_mode: params.mode,
    p_difficulty: params.difficulty,
    p_questions_count: params.questionsCount,
    p_taste: params.tasteCandidates,
  });
  if (error || !data) throw new Error(error?.message ?? 'ROOM_CREATE_FAILED');
  return String(data);
}

export async function joinRoom(params: {
  code: string;
  actorKey: string;
  displayName: string;
  avatarUrl: string;
  titleId: string;
}): Promise<string> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const { data, error } = await supabase.rpc('join_room_by_code', {
    p_code: params.code,
    p_actor_key: params.actorKey,
    p_display_name: params.displayName,
    p_avatar_url: params.avatarUrl,
    p_title_id: params.titleId,
  });
  if (error || !data) throw new Error(error?.message ?? 'ROOM_NOT_FOUND');
  return String(data);
}

export async function fetchMatchBundle(matchId: string): Promise<{
  match: OnlineMatch | null;
  players: OnlineMatchPlayer[];
  rounds: OnlineRoundPublic[];
}> {
  if (!supabase) return { match: null, players: [], rounds: [] };
  const [{ data: matchRow }, { data: playerRows }, { data: roundRows }] = await Promise.all([
    supabase.from('matches').select('*').eq('id', matchId).maybeSingle(),
    supabase.from('match_players').select('*').eq('match_id', matchId).order('joined_at', { ascending: true }),
    supabase
      .from('match_rounds_public')
      .select('*')
      .eq('match_id', matchId)
      .order('round_index', { ascending: true }),
  ]);

  return {
    match: matchRow ? mapMatchRow(matchRow as Record<string, unknown>) : null,
    players: (playerRows ?? []).map((r) => mapMatchPlayerRow(r as Record<string, unknown>)),
    rounds: (roundRows ?? []).map((r) => mapRoundPublicRow(r as Record<string, unknown>)),
  };
}

export async function submitThemeVote(matchId: string, actorKey: string, choiceIndex: number): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('vote_match_theme', {
    p_match_id: matchId,
    p_actor_key: actorKey,
    p_choice_index: choiceIndex,
  });
}

export function pickWinningTheme(match: OnlineMatch): Source {
  const candidates =
    match.themeCandidates.length > 0
      ? match.themeCandidates
      : [{ id: '0', type: 'chart' as const, name: 'Top Hits', emoji: '🔝' }];
  const tallies = candidates.map(() => 0);
  for (const choice of Object.values(match.themeVotes)) {
    if (typeof choice === 'number' && choice >= 0 && choice < tallies.length) {
      tallies[choice] += 1;
    }
  }
  let bestIdx = 0;
  for (let i = 1; i < tallies.length; i++) {
    if (tallies[i] > tallies[bestIdx]) bestIdx = i;
  }
  return candidates[bestIdx] ?? candidates[0];
}

/** Gera as rodadas da partida preferencialmente via Edge Function `match-create` (ou RPC `seed_match_rounds`). */
export async function seedOnlineMatchRounds(match: OnlineMatch, winningSource: Source): Promise<void> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const limitMs = getBaseTimeLimit(match.mode === 'survival' ? 'classic' : match.mode, match.difficulty);
  const safeMode: GameMode = match.mode === 'artist' ? 'artist' : 'classic';

  const edgeAttempt = await supabase.functions.invoke('match-create', {
    body: {
      matchId: match.id,
      source: winningSource,
      questionsCount: match.questionsCount,
      mode: safeMode,
      limitMs,
    },
  });

  if (!edgeAttempt.error && edgeAttempt.data?.ok) {
    return;
  }

  // Fallback transparente via RPC caso a Edge Function ainda nao tenha sido implantada
  const loaded = await getTracksForSource(winningSource, safeMode);
  const built = buildQuestions(loaded.tracks, {
    mode: safeMode,
    difficulty: match.difficulty,
    questionsCount: match.questionsCount,
    multiplayer: 'solo',
    playerNames: ['Host'],
  });

  const roundsPayload = await Promise.all(
    built.questions.map(async (q) => {
      const details = await getTrackDetails(q.track.id);
      return {
        trackId: q.track.id,
        previewUrl: q.track.preview,
        coverUrl: q.track.album.cover,
        kind: q.kind,
        options: q.options,
        limitMs,
        correctAnswer: q.correctAnswer,
        title: q.track.title,
        artistName: q.track.artist.name,
        albumTitle: details.albumTitle ?? q.track.album.title,
        releaseYear: details.year ? String(details.year) : '',
      };
    })
  );

  const { error } = await supabase.rpc('seed_match_rounds', {
    p_match_id: match.id,
    p_selected_source: { ...winningSource, name: loaded.label },
    p_rounds: roundsPayload,
  });
  if (error) throw new Error(error.message);
}

export async function submitOnlineRoundAnswer(params: {
  matchId: string;
  roundIndex: number;
  actorKey: string;
  answer: string | null;
  clientElapsedMs: number;
}): Promise<{ points: number; multiplier: number; elapsedMs: number; allAnswered: boolean }> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const { data, error } = await supabase.rpc('submit_round_answer', {
    p_match_id: params.matchId,
    p_round_index: params.roundIndex,
    p_actor_key: params.actorKey,
    p_answer: params.answer,
    p_client_elapsed_ms: Math.round(params.clientElapsedMs),
  });
  if (error) throw new Error(error.message);
  const res = (data ?? {}) as Record<string, unknown>;
  return {
    points: Number(res.points ?? 0),
    multiplier: Number(res.multiplier ?? 1),
    elapsedMs: Number(res.elapsedMs ?? params.clientElapsedMs),
    allAnswered: Boolean(res.allAnswered),
  };
}

export async function fetchOnlineRoundReveal(matchId: string, roundIndex: number): Promise<OnlineRoundReveal> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const { data, error } = await supabase.rpc('reveal_round', {
    p_match_id: matchId,
    p_round_index: roundIndex,
  });
  if (error) throw new Error(error.message);
  return data as OnlineRoundReveal;
}

export async function advanceOnlineMatchRound(matchId: string, nextRound: number): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('advance_match_round', {
    p_match_id: matchId,
    p_next_round: nextRound,
  });
}

export async function finalizeOnlineMatch(matchId: string): Promise<OnlineMatchPlayer[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('finish_online_match', {
    p_match_id: matchId,
  });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as OnlineMatchPlayer[]) : [];
}
