// Servidor online EM MEMORIA para simular partidas com dois (ou mais) clientes.
// Espelha as regras da migration 009 (supabase/migrations/009_ranked_rooms_rematch_scoring.sql):
//  - pontos = (100 + 200 * (tempo restante / limite)^1.6) * dificuldade, SEM multiplicador de sequencia;
//  - so o anfitriao semeia rodadas (e a ranqueada so o servidor);
//  - rodada so revela quando todos responderam; finalizar so depois da ultima rodada;
//  - colocacao pelo placar (maratona: pelos acertos primeiro); desempate pelo mais rapido.
// O teste contracts/sql-migration.test.ts garante que o SQL continua com essas mesmas regras.

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

const DIFFICULTY_FACTOR: Record<string, number> = { easy: 0.8, medium: 1, hard: 1.4 };

export interface OnlineServer {
  client: {
    rpc: (name: string, args?: Record<string, unknown>) => Promise<Result>;
    from: (table: string) => QueryBuilder;
    functions: { invoke: (name: string, options: { body: Row }) => Promise<{ data: unknown; error: { message: string } | null }> };
  };
  tables: { matches: Row[]; match_players: Row[]; match_rounds_public: Row[]; match_rounds_secret: Row[]; match_answers: Row[] };
  /** Quem chama a Edge Function match-create (servidor): precisa entregar as rodadas prontas. */
  edgeSeed: ((matchId: string) => Row[] | null) | null;
}

interface QueryBuilder extends PromiseLike<{ data: Row[]; error: null }> {
  select: (columns?: string) => QueryBuilder;
  eq: (column: string, value: unknown) => QueryBuilder;
  in: (column: string, values: unknown[]) => QueryBuilder;
  order: (column: string, options?: { ascending?: boolean }) => QueryBuilder;
  maybeSingle: () => Promise<{ data: Row | null; error: null }>;
  update: (values: Row) => QueryBuilder;
}

function fail(message: string): Result {
  return { data: null, error: { message } };
}

export function createOnlineServer(): OnlineServer {
  const tables: OnlineServer['tables'] = {
    matches: [],
    match_players: [],
    match_rounds_public: [],
    match_rounds_secret: [],
    match_answers: [],
  };
  let counter = 0;
  let clock = 0;

  const matchById = (id: unknown) => tables.matches.find((row) => row.id === id);
  const playersOf = (id: unknown) => tables.match_players.filter((row) => row.match_id === id);

  function addPlayer(matchId: string, args: Row, team: number): void {
    tables.match_players.push({
      match_id: matchId,
      actor_key: args.p_actor_key,
      user_id: String(args.p_actor_key).startsWith('user:') ? String(args.p_actor_key).slice(5) : null,
      display_name: args.p_display_name,
      avatar_url: args.p_avatar_url,
      title_id: args.p_title_id,
      team,
      mmr_before: 600,
      score: 0,
      combo: 0,
      best_combo: 0,
      correct: 0,
      fastest_ms: null,
      placement: null,
      ready: false,
      joined_at: ++clock,
    });
  }

  const roundIsOver = (matchId: unknown, roundIndex: number) =>
    tables.match_answers.filter((a) => a.match_id === matchId && a.round_index === roundIndex).length >=
    playersOf(matchId).length;

  const handlers: Record<string, (args: Row) => Result> = {
    create_private_room(args) {
      const ranked = args.p_is_ranked === true;
      if (ranked && String(args.p_actor_key).startsWith('guest:')) return fail('RANKED_REQUIRES_ACCOUNT');
      const id = `match-${++counter}`;
      tables.matches.push({
        id,
        code: `ROOM${String(counter).padStart(2, '0')}`,
        playlist: args.p_playlist ?? 'private',
        is_ranked: ranked,
        region: args.p_region,
        host_actor_key: args.p_actor_key,
        status: 'lobby',
        mode: args.p_mode,
        difficulty: args.p_difficulty,
        questions_count: args.p_questions_count,
        max_players: args.p_max_players ?? 6,
        listed: args.p_listed ?? false,
        theme_candidates: [],
        theme_votes: {},
        selected_source: null,
        current_round: 0,
        round_started_at: null,
        settings: args.p_settings ?? {},
        created_at: ++clock,
      });
      addPlayer(id, args, 0);
      return { data: id, error: null };
    },

    join_room_by_code(args) {
      const match = tables.matches.find((row) => row.code === String(args.p_code).toUpperCase());
      if (!match) return fail('ROOM_NOT_FOUND');
      if (match.status !== 'lobby') return fail('ROOM_NOT_FOUND');
      const players = playersOf(match.id);
      if (players.some((p) => p.actor_key === args.p_actor_key)) return { data: match.id, error: null };
      if (players.length >= Number(match.max_players)) return fail('ROOM_FULL');
      addPlayer(String(match.id), args, players.length % 2);
      return { data: match.id, error: null };
    },

    set_player_ready(args) {
      const player = playersOf(args.p_match_id).find((p) => p.actor_key === args.p_actor_key);
      if (!player) return fail('INVALID_MATCH_OR_PLAYER');
      player.ready = args.p_ready === true;
      return { data: null, error: null };
    },

    update_lobby_match(args) {
      const match = matchById(args.p_match_id);
      if (!match) return fail('MATCH_NOT_FOUND');
      if (match.host_actor_key !== args.p_actor_key) return fail('NOT_HOST');
      // Revanche / troca de tema: mesma sala, mesmo codigo, mesmos jogadores; todos confirmam de novo.
      for (const table of ['match_rounds_public', 'match_rounds_secret', 'match_answers'] as const) {
        tables[table] = tables[table].filter((row) => row.match_id !== match.id);
      }
      for (const player of playersOf(match.id)) {
        Object.assign(player, { ready: false, score: 0, combo: 0, best_combo: 0, correct: 0, fastest_ms: null, placement: null });
      }
      Object.assign(match, {
        status: 'lobby',
        mode: args.p_mode,
        difficulty: args.p_difficulty,
        questions_count: args.p_questions_count,
        selected_source: args.p_source,
        settings: args.p_settings ?? {},
        current_round: 0,
        round_started_at: null,
      });
      return { data: null, error: null };
    },

    seed_match_rounds(args) {
      const match = matchById(args.p_match_id);
      if (!match) return fail('MATCH_NOT_FOUND');
      if (tables.match_rounds_public.some((row) => row.match_id === match.id)) return { data: null, error: null };
      if (match.is_ranked) return fail('RANKED_SERVER_ONLY');
      if (match.host_actor_key !== args.p_actor_key) return fail('NOT_HOST');
      return seedRounds(match, args.p_selected_source, args.p_rounds as Row[]);
    },

    advance_match_round(args) {
      const match = matchById(args.p_match_id);
      if (!match || match.status !== 'playing') return { data: null, error: null };
      const next = Number(args.p_next_round);
      if (next >= Number(match.questions_count)) return { data: null, error: null };
      if (next === Number(match.current_round) + 1 && roundIsOver(match.id, Number(match.current_round))) {
        match.current_round = next;
        match.round_started_at = ++clock;
      }
      return { data: null, error: null };
    },

    submit_round_answer(args) {
      const match = matchById(args.p_match_id);
      if (!match || match.status !== 'playing') return fail('INVALID_MATCH_OR_PLAYER');
      const player = playersOf(match.id).find((p) => p.actor_key === args.p_actor_key);
      if (!player) return fail('INVALID_MATCH_OR_PLAYER');
      const index = Number(args.p_round_index);
      if (index < 0 || index > Number(match.current_round)) return fail('ROUND_NOT_FOUND');
      const pub = tables.match_rounds_public.find((r) => r.match_id === match.id && r.round_index === index);
      const sec = tables.match_rounds_secret.find((r) => r.match_id === match.id && r.round_index === index);
      if (!pub || !sec) return fail('ROUND_NOT_FOUND');

      const already = tables.match_answers.some(
        (a) => a.match_id === match.id && a.round_index === index && a.actor_key === args.p_actor_key
      );
      if (already) return { data: { allAnswered: roundIsOver(match.id, index) }, error: null };

      const limit = Number(pub.limit_ms);
      const elapsed = Math.min(limit, Math.max(120, Number(args.p_client_elapsed_ms ?? limit)));
      const correct =
        args.p_answer !== null &&
        String(args.p_answer).trim().toLowerCase() === String(sec.correct_answer).trim().toLowerCase();
      let points = 0;
      let streak = 0;
      if (correct) {
        streak = Number(player.combo) + 1;
        const ratio = Math.max(0, (limit - elapsed) / Math.max(1, limit));
        points = Math.round((100 + 200 * Math.pow(ratio, 1.6)) * (DIFFICULTY_FACTOR[String(match.difficulty)] ?? 1));
      }
      tables.match_answers.push({
        match_id: match.id,
        round_index: index,
        actor_key: args.p_actor_key,
        answer: args.p_answer,
        correct,
        points,
        multiplier: 1,
        elapsed_ms: elapsed,
      });
      player.score = Number(player.score) + points;
      player.combo = streak;
      player.best_combo = Math.max(Number(player.best_combo), streak);
      player.correct = Number(player.correct) + (correct ? 1 : 0);
      if (correct && (player.fastest_ms === null || elapsed < Number(player.fastest_ms))) player.fastest_ms = elapsed;

      return {
        data: { points, multiplier: 1, elapsedMs: elapsed, allAnswered: roundIsOver(match.id, index) },
        error: null,
      };
    },

    reveal_round(args) {
      const index = Number(args.p_round_index);
      const sec = tables.match_rounds_secret.find((r) => r.match_id === args.p_match_id && r.round_index === index);
      if (!sec) return fail('ROUND_NOT_FOUND');
      if (!roundIsOver(args.p_match_id, index)) return fail('ROUND_IN_PROGRESS');
      const answers = tables.match_answers
        .filter((a) => a.match_id === args.p_match_id && a.round_index === index)
        .map((a) => ({
          actorKey: a.actor_key,
          answer: a.answer,
          correct: a.correct,
          points: a.points,
          multiplier: a.multiplier,
          elapsedMs: a.elapsed_ms,
        }));
      return {
        data: {
          roundIndex: index,
          correctAnswer: sec.correct_answer,
          title: sec.title,
          artistName: sec.artist_name,
          albumTitle: sec.album_title,
          releaseYear: sec.release_year,
          answers,
        },
        error: null,
      };
    },

    finish_online_match(args) {
      const match = matchById(args.p_match_id);
      if (!match) return fail('MATCH_NOT_FOUND');
      if (match.status !== 'finished') {
        if (match.status !== 'playing') return fail('MATCH_NOT_FINISHABLE');
        const lastDone =
          Number(match.current_round) >= Number(match.questions_count) - 1 &&
          roundIsOver(match.id, Number(match.current_round));
        if (!lastDone) return fail('MATCH_NOT_FINISHABLE');
        const marathon = match.mode === 'marathon';
        const ordered = [...playersOf(match.id)].sort((a, b) => {
          const key = (p: Row) => (marathon ? Number(p.correct) : Number(p.score));
          return (
            key(b) - key(a) ||
            Number(b.score) - Number(a.score) ||
            Number(a.fastest_ms ?? 999999) - Number(b.fastest_ms ?? 999999)
          );
        });
        ordered.forEach((player, i) => {
          const prev = ordered[i - 1];
          const tie =
            prev &&
            (marathon ? Number(prev.correct) === Number(player.correct) : Number(prev.score) === Number(player.score)) &&
            Number(prev.score) === Number(player.score) &&
            Number(prev.fastest_ms ?? 999999) === Number(player.fastest_ms ?? 999999);
          player.placement = tie ? Number(prev.placement) : i + 1;
        });
        match.status = 'finished';
      }
      return { data: playersOf(match.id).map((p) => ({ ...p })), error: null };
    },

    leave_room(args) {
      tables.match_players = tables.match_players.filter(
        (p) => !(p.match_id === args.p_match_id && p.actor_key === args.p_actor_key)
      );
      return { data: null, error: null };
    },
  };

  function seedRounds(match: Row, source: unknown, rounds: Row[]): Result {
    if (!rounds || rounds.length < 1 || rounds.length > 80) return fail('INVALID_ROUNDS');
    if (playersOf(match.id).length < 2) return fail('NOT_ENOUGH_PLAYERS');
    if (!['lobby', 'voting'].includes(String(match.status))) return fail('NOT_IN_LOBBY');
    rounds.forEach((round, index) => {
      tables.match_rounds_public.push({
        match_id: match.id,
        round_index: index,
        track_id: round.trackId,
        preview_url: round.previewUrl,
        cover_url: round.coverUrl,
        kind: round.kind ?? 'title',
        options: round.options ?? [],
        limit_ms: round.limitMs ?? 10000,
      });
      tables.match_rounds_secret.push({
        match_id: match.id,
        round_index: index,
        correct_answer: round.correctAnswer,
        title: round.title,
        artist_name: round.artistName,
        album_title: round.albumTitle,
        release_year: round.releaseYear ? Number(round.releaseYear) : null,
      });
    });
    Object.assign(match, {
      selected_source: source,
      questions_count: rounds.length,
      current_round: 0,
      status: 'playing',
      round_started_at: ++clock,
    });
    return { data: null, error: null };
  }

  function builder(table: keyof OnlineServer['tables'] | 'profiles'): QueryBuilder {
    const filters: ((row: Row) => boolean)[] = [];
    let orderBy: { column: string; ascending: boolean } | null = null;
    let patch: Row | null = null;
    const run = () => {
      let rows = (table === 'profiles' ? [] : tables[table]).filter((row) => filters.every((f) => f(row)));
      if (orderBy) {
        const { column, ascending } = orderBy;
        rows = [...rows].sort((a, b) => (Number(a[column]) - Number(b[column])) * (ascending ? 1 : -1));
      }
      if (patch) for (const row of rows) Object.assign(row, patch);
      return rows;
    };
    const api: QueryBuilder = {
      select: () => api,
      eq: (column, value) => {
        filters.push((row) => row[column] === value);
        return api;
      },
      in: (column, values) => {
        filters.push((row) => values.includes(row[column]));
        return api;
      },
      order: (column, options) => {
        orderBy = { column, ascending: options?.ascending !== false };
        return api;
      },
      update: (values) => {
        patch = values;
        return api;
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve, reject) => Promise.resolve({ data: run(), error: null as null }).then(resolve, reject),
    };
    return api;
  }

  const server: OnlineServer = {
    tables,
    edgeSeed: null,
    client: {
      rpc: async (name, args = {}) => {
        const handler = handlers[name];
        if (!handler) return fail(`Could not find the function public.${name}`);
        return handler(args);
      },
      from: (table) => builder(table as keyof OnlineServer['tables']),
      functions: {
        invoke: async (_name, { body }) => {
          const match = matchById(body.matchId);
          const rounds = match && server.edgeSeed ? server.edgeSeed(String(body.matchId)) : null;
          if (!match || !rounds) return { data: null, error: { message: 'EDGE_UNAVAILABLE' } };
          const result = seedRounds(match, body.source, rounds);
          return result.error ? { data: null, error: result.error } : { data: { ok: true }, error: null };
        },
      },
    },
  };
  return server;
}
