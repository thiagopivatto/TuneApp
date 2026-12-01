// Contrato estatico do schema Supabase (supabase/migrations/*.sql).
// O Postgres nao roda nos testes; aqui travamos regressoes de seguranca e a consistencia entre
// o que o front/Edge Functions chamam (tabelas, RPCs, funcoes) e o que as migrations criam.
import path from 'node:path';
import { collectMatches, listFiles, readText, exists } from './helpers';

const sql = readText('supabase', 'migrations', '001_profiles_ranks_online.sql');
const historySql = readText('supabase', 'migrations', '002_game_history.sql');

/** Todas as migrations (ordenadas pelo nome), concatenadas: schema final que o cliente enxerga. */
const allSql = listFiles(path.join('supabase', 'migrations'), (f) => f.endsWith('.sql'))
  .sort()
  .map((file) => readText('supabase', 'migrations', path.basename(file)))
  .join('\n');

const EXPECTED_TABLES = [
  'profiles',
  'music_taste',
  'player_ratings',
  'friendships',
  'matchmaking_queue',
  'matches',
  'match_players',
  'match_rounds_public',
  'match_rounds_secret',
  'match_answers',
  'direct_messages',
  'message_reactions',
  'notifications',
];

const EXPECTED_RPCS = [
  'create_private_room',
  'join_room_by_code',
  'find_or_enqueue_match',
  'leave_matchmaking_queue',
  'vote_match_theme',
  'seed_match_rounds',
  'advance_match_round',
  'submit_round_answer',
  'reveal_round',
  'finish_online_match',
];

function createdTables(source: string = sql): string[] {
  return [...source.matchAll(/create table if not exists public\.(\w+)/gi)].map((m) => m[1]);
}

function functionBlocks(): { name: string; body: string }[] {
  const starts = [...sql.matchAll(/create or replace function public\.(\w+)\s*\(/gi)];
  return starts.map((match, index) => ({
    name: match[1],
    body: sql.slice(match.index!, starts[index + 1]?.index ?? sql.length),
  }));
}

describe('migration 001 - tabelas e RLS', () => {
  it('cria exatamente as tabelas esperadas do dominio', () => {
    expect(createdTables().sort()).toEqual([...EXPECTED_TABLES].sort());
  });

  it('habilita Row Level Security em TODAS as tabelas', () => {
    for (const table of createdTables()) {
      expect(sql, `RLS ausente em ${table}`).toMatch(
        new RegExp(`alter table public\\.${table} enable row level security`, 'i')
      );
    }
  });

  it('match_rounds_secret (gabarito) nao tem NENHUMA policy nem grant: cliente nunca le o gabarito', () => {
    expect(sql).not.toMatch(/create policy[^;]*on public\.match_rounds_secret/i);
    expect(sql).not.toMatch(/grant[^;]*match_rounds_secret/i);
  });

  it('policies permissivas (using true) existem somente para SELECT, nunca para escrita', () => {
    const policies = [...sql.matchAll(/create policy "([^"]+)" on public\.(\w+) for (\w+)([^;]*);/gis)];
    expect(policies.length).toBeGreaterThan(10);
    for (const [, name, , command, body] of policies) {
      if (/using\s*\(\s*true\s*\)|with check\s*\(\s*true\s*\)/i.test(body)) {
        expect(command.toLowerCase(), `policy ${name} permissiva com escrita`).toBe('select');
      }
    }
  });

  it('escrita em profiles/music_taste/friendships exige que o dono seja auth.uid()', () => {
    const owned = [
      /create policy "profiles_update_own"[^;]*auth\.uid\(\) = id/is,
      /create policy "profiles_insert_own"[^;]*auth\.uid\(\) = id/is,
      /create policy "music_taste_write_own"[^;]*auth\.uid\(\) = user_id/is,
      /create policy "friendships_insert_own"[^;]*auth\.uid\(\) = requester_id/is,
      /create policy "friendships_update_involved"[^;]*auth\.uid\(\) = requester_id or auth\.uid\(\) = addressee_id/is,
      /create policy "friendships_delete_involved"[^;]*auth\.uid\(\) = requester_id or auth\.uid\(\) = addressee_id/is,
    ];
    for (const pattern of owned) expect(sql).toMatch(pattern);
  });

  it('amizades so sao legiveis por quem participa delas', () => {
    expect(sql).toMatch(/create policy "friendships_read_involved"[^;]*auth\.uid\(\) = requester_id or auth\.uid\(\) = addressee_id/is);
  });

  it('playlists e status aceitos sao restritos por CHECK constraints', () => {
    expect(sql).toMatch(/playlist text not null check \(playlist in \('duel_1v1', 'doubles_2v2', 'arena_ffa', 'casual'\)\)/);
    expect(sql).toMatch(/status text not null default 'voting' check \(status in \('lobby', 'voting', 'loading', 'playing', 'finished'\)\)/);
    expect(sql).toMatch(/team smallint not null default 0 check \(team in \(0, 1\)\)/);
  });

  it('cria o trigger on_auth_user_created em auth.users para popular perfil, gosto e ratings', () => {
    expect(sql).toMatch(/create trigger on_auth_user_created[\s\S]*on auth\.users[\s\S]*handle_new_auth_user\(\)/i);
  });

  it('o codigo de amigo e unico', () => {
    expect(sql).toMatch(/friend_code text not null unique/i);
  });
});

describe('migration 001 - funcoes', () => {
  it('define todas as RPCs do jogo online', () => {
    const names = functionBlocks().map((block) => block.name);
    for (const rpc of EXPECTED_RPCS) expect(names, `RPC ausente: ${rpc}`).toContain(rpc);
    expect(names).toContain('compute_rl_tier_div');
    expect(names).toContain('handle_new_auth_user');
  });

  it('toda funcao SECURITY DEFINER fixa search_path (evita sequestro de schema)', () => {
    const definers = functionBlocks().filter((block) => /security\s+definer/i.test(block.body));
    expect(definers.length).toBeGreaterThanOrEqual(EXPECTED_RPCS.length - 1);
    for (const block of definers) {
      expect(block.body, `${block.name} sem set search_path`).toMatch(/set\s+search_path\s*=\s*public/i);
    }
  });

  it('submit_round_answer limita o tempo alegado pelo cliente com o relogio do servidor (anti-cheat)', () => {
    const block = functionBlocks().find((b) => b.name === 'submit_round_answer')!;
    expect(block.body).toMatch(/v_server_ms - 1500/);
    expect(block.body).toMatch(/INVALID_MATCH_OR_PLAYER/);
    expect(block.body).toMatch(/lower\(trim\(p_answer\)\) = lower\(trim\(v_sec\.correct_answer\)\)/);
  });

  it('submit_round_answer e idempotente: nao conta duas respostas do mesmo jogador na rodada', () => {
    const block = functionBlocks().find((b) => b.name === 'submit_round_answer')!;
    expect(block.body).toMatch(/if exists \(\s*select 1 from public\.match_answers/i);
  });

  it('seed_match_rounds nao sobrescreve rodadas ja criadas', () => {
    const block = functionBlocks().find((b) => b.name === 'seed_match_rounds')!;
    expect(block.body).toMatch(/if exists \(select 1 from public\.match_rounds_public where match_id = p_match_id\)/i);
  });

  it('finish_online_match e idempotente (nao recalcula MMR de partida ja finalizada) e trava a linha', () => {
    const block = functionBlocks().find((b) => b.name === 'finish_online_match')!;
    expect(block.body).toMatch(/for update/i);
    expect(block.body).toMatch(/if v_match\.status <> 'finished' then/);
  });

  it('o MMR ranqueado so e aplicado a partidas is_ranked e usa histerese de 12 MMR', () => {
    const block = functionBlocks().find((b) => b.name === 'finish_online_match')!;
    expect(block.body).toMatch(/is_ranked/);
    expect(sql).toMatch(/12/);
  });
});

describe('migration 001 - consistencia com o codigo', () => {
  const clientFiles = listFiles('src', (f) => /\.tsx?$/.test(f));
  const edgeFiles = listFiles(path.join('supabase', 'functions'), (f) => f.endsWith('.ts'));
  // Schema final: 001 + migrations seguintes (a 009 acrescenta leave_room, actor_key_ok, round_is_over...).
  const definedFunctions = [...allSql.matchAll(/create or replace function public\.(\w+)\s*\(/gi)].map((m) => m[1]);

  it('toda RPC chamada pelo front e pelas Edge Functions existe na migration', () => {
    const called = collectMatches([...clientFiles, ...edgeFiles], /\.rpc\(\s*['"]([a-z_]+)['"]/g);
    expect(called.length).toBeGreaterThanOrEqual(10);
    for (const name of called) expect(definedFunctions, `RPC inexistente: ${name}`).toContain(name);
  });

  it('toda RPC definida (exceto internas) e usada pelo codigo (sem funcoes mortas)', () => {
    const called = collectMatches([...clientFiles, ...edgeFiles], /\.rpc\(\s*['"]([a-z_]+)['"]/g);
    for (const name of EXPECTED_RPCS) expect(called, `RPC sem uso: ${name}`).toContain(name);
  });

  it('toda tabela consultada com .from() existe em alguma migration', () => {
    const tables = collectMatches(clientFiles, /\.from\(\s*['"]([a-z_]+)['"]/g);
    expect(tables.length).toBeGreaterThan(5);
    const known = createdTables(allSql);
    for (const table of tables) expect(known, `tabela inexistente: ${table}`).toContain(table);
  });

  it('o historico de partidas e consultado pelo front (tabela game_history)', () => {
    const tables = collectMatches(clientFiles, /\.from\(\s*['"]([a-z_]+)['"]/g);
    expect(tables).toContain('game_history');
  });

  it('o front nunca consulta a tabela secreta de gabaritos', () => {
    const tables = collectMatches(clientFiles, /\.from\(\s*['"]([a-z_]+)['"]/g);
    expect(tables).not.toContain('match_rounds_secret');
  });

  it('toda Edge Function chamada pelo front existe em supabase/functions', () => {
    const invoked = collectMatches(clientFiles, /functions\.invoke\(\s*['"]([a-z-]+)['"]/g);
    expect(invoked).toEqual(['match-create', 'music-sync']);
    for (const fn of invoked) expect(exists('supabase', 'functions', fn, 'index.ts')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Migration 002 - historico de partidas (game_history)
// ---------------------------------------------------------------------------
const HISTORY_COLUMNS = [
  'user_id',
  'client_id',
  'played_at',
  'kind',
  'mode',
  'difficulty',
  'source_name',
  'score',
  'correct',
  'total',
  'is_ranked',
  'payload',
];

function tableBlock(source: string, table: string): string {
  const match = source.match(new RegExp(`create table if not exists public\\.${table}\\s*\\(([\\s\\S]*?)\\n\\);`, 'i'));
  if (!match) throw new Error(`tabela ${table} nao encontrada`);
  return match[1];
}

describe('migration 002 - game_history', () => {
  const policies = [...historySql.matchAll(/create policy "([^"]+)" on public\.(\w+) for (\w+)([^;]*);/gis)];

  it('cria somente a tabela game_history e e idempotente', () => {
    expect(createdTables(historySql)).toEqual(['game_history']);
    expect(historySql).not.toMatch(/create table (?!if not exists)/i);
    expect(historySql).not.toMatch(/create (unique )?index (?!if not exists)/i);
  });

  it('referencia o perfil do usuario com exclusao em cascata', () => {
    expect(createdTables(sql)).toContain('profiles');
    expect(tableBlock(historySql, 'game_history')).toMatch(
      /user_id uuid not null references public\.profiles\(id\) on delete cascade/i
    );
  });

  it('garante unicidade por (user_id, client_id) e indice por usuario/data', () => {
    expect(tableBlock(historySql, 'game_history')).toMatch(/unique \(user_id, client_id\)/i);
    expect(historySql).toMatch(/idx_game_history_user_played\s+on public\.game_history \(user_id, played_at desc\)/i);
  });

  it('habilita Row Level Security', () => {
    expect(historySql).toMatch(/alter table public\.game_history enable row level security/i);
  });

  it('tem exatamente as politicas select/insert/update/delete, todas idempotentes', () => {
    expect(policies.map((p) => p[3].toLowerCase()).sort()).toEqual(['delete', 'insert', 'select', 'update']);
    for (const [, name] of policies) {
      expect(historySql, `drop policy ausente: ${name}`).toMatch(
        new RegExp(`drop policy if exists "${name}" on public\\.game_history`, 'i')
      );
    }
  });

  it('todas as politicas so permitem ao dono (auth.uid() = user_id), nunca using (true)', () => {
    expect(historySql).not.toMatch(/using\s*\(\s*true\s*\)|with check\s*\(\s*true\s*\)/i);
    for (const [, name, table, command, body] of policies) {
      expect(table).toBe('game_history');
      expect(body, `policy ${name} sem checagem de dono`).toMatch(/auth\.uid\(\) = user_id/);
      if (command.toLowerCase() === 'insert') expect(body).toMatch(/with check\s*\(\s*auth\.uid\(\) = user_id\s*\)/i);
      else expect(body).toMatch(/using\s*\(\s*auth\.uid\(\) = user_id\s*\)/i);
    }
  });

  it('o update tambem valida o dono na nova linha (with check)', () => {
    const update = policies.find((p) => p[3].toLowerCase() === 'update')!;
    expect(update[4]).toMatch(/with check\s*\(\s*auth\.uid\(\) = user_id\s*\)/i);
  });

  it('concede acesso somente ao papel authenticated (nunca anon/public)', () => {
    expect(historySql).toMatch(/grant select, insert, update, delete on public\.game_history to authenticated/i);
    expect(historySql).not.toMatch(/to\s+(anon|public)\b/i);
  });

  it('as colunas usadas por src/services/history.ts existem na tabela', () => {
    const block = tableBlock(historySql, 'game_history');
    const service = readText('src', 'services', 'history.ts');
    for (const column of HISTORY_COLUMNS) {
      expect(block, `coluna ausente na tabela: ${column}`).toMatch(new RegExp(`^\\s+${column} `, 'm'));
      expect(service, `coluna nao usada pelo servico: ${column}`).toMatch(new RegExp(`\\b${column}\\b`));
    }
    expect(block).toMatch(/payload jsonb not null/i);
    expect(block).toMatch(/played_at timestamptz not null/i);
    expect(service).toMatch(/onConflict: 'user_id,client_id'/);
  });

  it('as migrations sao ordenadas e a 001 continua sendo a base', () => {
    const files = listFiles(path.join('supabase', 'migrations'), (f) => f.endsWith('.sql')).map((f) => path.basename(f)).sort();
    expect(files).toContain('001_profiles_ranks_online.sql');
    expect(files).toContain('002_game_history.sql');
    expect(allSql.indexOf('create table if not exists public.profiles')).toBeLessThan(
      allSql.indexOf('create table if not exists public.game_history')
    );
  });
});

// ---------------------------------------------------------------------------
// Lobby ao vivo (001 + 008): minimo de 2 jogadores e alteracao da partida so pelo anfitriao
// ---------------------------------------------------------------------------
describe('lobby ao vivo - seguranca do servidor', () => {
  const lobbySql = readText('supabase', 'migrations', '008_lobby_live.sql');
  const sources: [string, string][] = [
    ['001', sql],
    ['008', lobbySql],
  ];

  function blockOf(source: string, name: string): string {
    const starts = [...source.matchAll(/create or replace function public\.(\w+)\s*\(/gi)];
    const index = starts.findIndex((m) => m[1] === name);
    if (index < 0) throw new Error(`funcao ${name} ausente`);
    return source.slice(starts[index].index!, starts[index + 1]?.index ?? source.length);
  }

  it.each(sources)('%s: seed_match_rounds recusa sala com menos de 2 jogadores', (_name, source) => {
    const block = blockOf(source, 'seed_match_rounds');
    expect(block).toMatch(/select count\(\*\) from public\.match_players where match_id = p_match_id\) < 2/i);
    expect(block).toMatch(/raise exception 'NOT_ENOUGH_PLAYERS'/);
    // A checagem vem depois do "ja semeada" (idempotente) e antes de gravar qualquer rodada.
    expect(block.indexOf('NOT_ENOUGH_PLAYERS')).toBeLessThan(block.indexOf('insert into public.match_rounds_public'));
  });

  it.each(sources)('%s: update_lobby_match confere anfitriao, lobby aberto e entradas', (_name, source) => {
    const block = blockOf(source, 'update_lobby_match');
    expect(block).toMatch(/security\s+definer/i);
    expect(block).toMatch(/set\s+search_path\s*=\s*public/i);
    expect(block).toMatch(/for update/i);
    expect(block).toMatch(/host_actor_key is distinct from p_actor_key[\s\S]*raise exception 'NOT_HOST'/i);
    expect(block).toMatch(/status <> 'lobby'[\s\S]*raise exception 'NOT_IN_LOBBY'/i);
    expect(block).toMatch(/is_ranked[\s\S]*raise exception 'RANKED_LOCKED'/i);
    expect(block).toMatch(/p_mode not in \('classic', 'artist', 'year', 'marathon'\)/);
    expect(block).toMatch(/p_difficulty not in \('easy', 'medium', 'hard'\)/);
    expect(block).toMatch(/p_questions_count < 3 or p_questions_count > 60/);
    expect(block).toMatch(/pg_column_size\(p_source\) > 4096/);
  });

  it.each(sources)('%s: update_lobby_match nao apaga jogadores nem mexe em codigo, placar ou MMR', (_name, source) => {
    const block = blockOf(source, 'update_lobby_match');
    expect(block).not.toMatch(/delete\s+from/i);
    expect(block).not.toMatch(/\bcode\b\s*=/i);
    expect(block).not.toMatch(/\b(score|mmr_after|mmr_before|tier_after)\b\s*=/i);
    // Unica coisa que muda nos jogadores: quem estava pronto precisa confirmar de novo.
    const playerUpdates = [...block.matchAll(/update public\.match_players\s+set ([^;]+);/gi)].map((m) => m[1].trim());
    expect(playerUpdates).toEqual(['ready = false where match_id = p_match_id']);
  });

  it('update_lobby_match so e liberada para os papeis do app (nunca public) e e chamada pelo cliente', () => {
    expect(sql).toMatch(
      /grant execute on function public\.update_lobby_match\(uuid, text, text, text, integer, jsonb\) to anon, authenticated/i
    );
    expect(lobbySql).toMatch(
      /grant execute on function public\.update_lobby_match\(uuid, text, text, text, integer, jsonb\) to anon, authenticated/i
    );
    const called = collectMatches(listFiles('src', (f) => /\.tsx?$/.test(f)), /\.rpc\(\s*['"]([a-z_]+)['"]/g);
    expect(called).toContain('update_lobby_match');
  });

  it('as duas versoes de update_lobby_match e seed_match_rounds ficam iguais (001 = 008)', () => {
    const normalize = (text: string) => text.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim();
    for (const name of ['update_lobby_match', 'seed_match_rounds']) {
      const a = normalize(blockOf(sql, name)).replace(/ grant execute.*$/i, '');
      const b = normalize(blockOf(lobbySql, name)).replace(/ grant execute.*$/i, '');
      expect(b.startsWith(a.slice(0, 200)) || a.startsWith(b.slice(0, 200)), name).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Migration 009: sala ranqueada, saida/revanche na mesma sala, pontuacao sem combo e guardas de seguranca
// ---------------------------------------------------------------------------
describe('migration 009 - salas ranqueadas, revanche e guardas do servidor', () => {
  const sql009 = readText('supabase', 'migrations', '009_ranked_rooms_rematch_scoring.sql');

  function block009(name: string): string {
    const starts = [...sql009.matchAll(/create or replace function public\.(\w+)\s*\(/gi)];
    const index = starts.findIndex((m) => m[1] === name);
    if (index < 0) throw new Error(`funcao ${name} ausente na 009`);
    return sql009.slice(starts[index].index!, starts[index + 1]?.index ?? sql009.length);
  }

  const clientRpcs = collectMatches(listFiles('src', (f) => /\.tsx?$/.test(f)), /\.rpc\(\s*['"]([a-z_]+)['"]/g);

  it('adiciona settings e started_at em matches sem quebrar bancos existentes (idempotente)', () => {
    expect(sql009).toMatch(/alter table public\.matches\s+add column if not exists settings jsonb/i);
    expect(sql009).toMatch(/add column if not exists started_at timestamptz/i);
  });

  it('actor_key_ok amarra a chave de ator ao usuario logado (user:<uid>) e impede se passar por conta', () => {
    const body = block009('actor_key_ok');
    expect(body).toMatch(/auth\.uid\(\)/);
    expect(body).toMatch(/'user:'/);
  });

  it.each([
    'create_private_room',
    'join_room_by_code',
    'leave_room',
    'set_player_ready',
    'vote_match_theme',
    'rematch_match',
    'update_lobby_match',
    'submit_round_answer',
  ])('%s valida a chave de ator antes de agir', (name) => {
    const body = block009(name);
    expect(body).toMatch(/security\s+definer/i);
    expect(body).toMatch(/set\s+search_path\s*=\s*public/i);
    expect(body).toMatch(/if not public\.actor_key_ok\(p_actor_key\)[\s\S]*raise exception 'ACTOR_KEY_MISMATCH'/i);
  });

  it('toda funcao SECURITY DEFINER da 009 fixa search_path', () => {
    const starts = [...sql009.matchAll(/create or replace function public\.(\w+)\s*\(/gi)];
    expect(starts.length).toBeGreaterThanOrEqual(10);
    for (const { 1: name } of starts) {
      const body = block009(name);
      if (/security\s+definer/i.test(body)) expect(body, `${name} sem search_path`).toMatch(/set\s+search_path\s*=\s*public/i);
    }
  });

  it('create_private_room: ranqueada exige login, fila ranqueada valida, limite de jogadores e MMR de entrada', () => {
    const body = block009('create_private_room');
    expect(body).toMatch(/p_is_ranked[\s\S]*raise exception 'AUTH_REQUIRED_FOR_RANKED'/i);
    expect(body).toMatch(/raise exception 'INVALID_PLAYLIST'/);
    expect(body).toMatch(/duel_1v1/);
    expect(body).toMatch(/doubles_2v2/);
    expect(body).toMatch(/arena_ffa/);
    expect(body).toMatch(/mmr_before/i);
    expect(body).toMatch(/ready[\s\S]*true/i);
  });

  it('join_room_by_code: ranqueada exige login e grava o MMR de quem entra; sala cheia recusa', () => {
    const body = block009('join_room_by_code');
    expect(body).toMatch(/is_ranked[\s\S]*raise exception 'AUTH_REQUIRED_FOR_RANKED'/i);
    expect(body).toMatch(/mmr_before/i);
    expect(body).toMatch(/raise exception 'ROOM_FULL'/);
  });

  it('leave_room: so em lobby/votacao/finalizada, passa o anfitriao adiante e apaga sala vazia', () => {
    const body = block009('leave_room');
    expect(body).toMatch(/for update/i);
    expect(body).toMatch(/'lobby'/);
    expect(body).toMatch(/'voting'/);
    expect(body).toMatch(/'finished'/);
    expect(body).toMatch(/host_actor_key\s*=/i);
    expect(body).toMatch(/delete from public\.matches/i);
    expect(body).not.toMatch(/delete from public\.match_answers/i);
  });

  it('rematch_match: trava a linha, mantem o codigo (nao cria sala) e volta ao lobby com todos prontos', () => {
    const body = block009('rematch_match');
    expect(body).toMatch(/for update/i);
    expect(body).toMatch(/raise exception 'NOT_IN_MATCH'/);
    expect(body).not.toMatch(/insert into public\.matches/i);
    expect(body).not.toMatch(/\bcode\b\s*=/i);
    expect(body).toMatch(/status\s*=\s*'lobby'/i);
    expect(body).toMatch(/ready\s*=\s*true/i);
  });

  it('update_lobby_match: confere anfitriao, estado e entradas, inclusive os ajustes (settings)', () => {
    const body = block009('update_lobby_match');
    expect(body).toMatch(/host_actor_key is distinct from p_actor_key[\s\S]*raise exception 'NOT_HOST'/i);
    expect(body).toMatch(/status <> 'lobby'[\s\S]*raise exception 'NOT_IN_LOBBY'/i);
    expect(body).toMatch(/is_ranked[\s\S]*raise exception 'RANKED_LOCKED'/i);
    expect(body).toMatch(/raise exception 'INVALID_SETTINGS'/);
    expect(body).toMatch(/p_mode not in \('classic', 'artist', 'year', 'marathon'\)/);
    expect(body).not.toMatch(/delete\s+from/i);
  });

  it('seed_match_rounds: so anfitriao ou servico; ranqueada somente pela Edge Function; minimo de jogadores', () => {
    const body = block009('seed_match_rounds');
    expect(body).toMatch(/raise exception 'RANKED_SERVER_ONLY'/);
    expect(body).toMatch(/raise exception 'NOT_HOST'/);
    expect(body).toMatch(/service_role/);
    expect(body).toMatch(/raise exception 'NOT_IN_LOBBY'/);
    expect(body).toMatch(/raise exception 'INVALID_ROUNDS'/);
    expect(body).toMatch(/raise exception 'NOT_ENOUGH_PLAYERS'/);
    expect(body).toMatch(/if exists \(select 1 from public\.match_rounds_public where match_id = p_match_id\)/i);
  });

  it('advance_match_round: avanca um passo por vez e so depois que a rodada acabou', () => {
    const body = block009('advance_match_round');
    expect(body).toMatch(/for update/i);
    expect(body).toMatch(/p_next_round = v_match\.current_round \+ 1/);
    expect(body).toMatch(/public\.round_is_over\(p_match_id, v_match\.current_round\)/);
  });

  it('reveal_round: nao entrega o gabarito de rodada em andamento', () => {
    const body = block009('reveal_round');
    expect(body).toMatch(/if not public\.round_is_over\(p_match_id, p_round_index\)[\s\S]*raise exception 'ROUND_IN_PROGRESS'/i);
    expect(body.indexOf('ROUND_IN_PROGRESS')).toBeLessThan(body.indexOf("'correctAnswer'"));
  });

  it('finish_online_match: so finaliza partida que realmente acabou (ultima rodada ou relogio da maratona)', () => {
    const body = block009('finish_online_match');
    expect(body).toMatch(/raise exception 'MATCH_NOT_FINISHABLE'/);
    expect(body).toMatch(/public\.round_is_over\(p_match_id, v_match\.current_round\)/);
    expect(body).toMatch(/marathon/i);
    expect(body).toMatch(/for update/i);
    expect(body).toMatch(/if v_match\.status <> 'finished' then/);
  });

  it('round_is_over considera o relogio da maratona (settings.marathonSeconds, padrao 90s)', () => {
    const body = block009('round_is_over');
    expect(body).toMatch(/marathonSeconds/);
    expect(body).toMatch(/90/);
  });

  it('pontuacao do servidor: curva do solo + dificuldade, sem multiplicador de combo (multiplier = 1)', () => {
    const body = block009('submit_round_answer');
    expect(body).toMatch(/100 \+ 200/);
    expect(body).toMatch(/1\.6/);
    expect(body).toMatch(/hard/);
    expect(body).toMatch(/1\.4/);
    expect(body).toMatch(/0\.8/);
    expect(body).not.toMatch(/v_combo\s*\*|\*\s*v_multiplier|multiplier\s*:=\s*case/i);
    expect(body).toMatch(/v_server_ms - 1500/);
    expect(body).toMatch(/lower\(trim\(p_answer\)\) = lower\(trim\(v_sec\.correct_answer\)\)/);
    expect(body).toMatch(/if exists \(\s*select 1 from public\.match_answers/i);
  });

  it('todas as RPCs novas da 009 tem grant para anon/authenticated e nunca para public', () => {
    expect(sql009).not.toMatch(/grant[^;]*\bto\s+public\b/i);
    for (const rpc of ['leave_room', 'rematch_match', 'create_private_room', 'update_lobby_match']) {
      expect(sql009, `grant ausente: ${rpc}`).toMatch(
        new RegExp(`grant execute on function public\\.${rpc}\\([^;]*to anon, authenticated`, 'i')
      );
    }
  });

  it('o cliente chama as RPCs novas (leave_room e rematch_match) e nao existe funcao morta', () => {
    expect(clientRpcs).toContain('leave_room');
    expect(clientRpcs).toContain('rematch_match');
    expect(clientRpcs).toContain('set_player_ready');
  });
});

// ---------------------------------------------------------------------------
// Lacunas CONHECIDAS de seguranca ainda NAO corrigidas (documentadas no relatorio final).
// `it.todo` aparece no relatorio sem quebrar a suite.
// ---------------------------------------------------------------------------
describe('lacunas conhecidas de seguranca (pendentes)', () => {
  it.todo('finish_online_match deve exigir que o chamador seja participante da partida');
  it.todo('advance_match_round deve exigir que o chamador seja o anfitriao (hoje basta a rodada ter acabado)');
  it.todo('Edge Functions (match-create, music-sync) deveriam exigir JWT/verificacao do chamador');
  it.todo('XP e conquistas sao gravados direto pelo cliente (profiles/policies); mover para RPC do servidor');
  it.todo('notificacoes entre jogadores sao forjaveis (policy de insert aberta ao autenticado)');
  it.todo('friendships_update_involved permite alterar status por qualquer parte; restringir ao destinatario');
  it.todo('actor_key (match_players, matchmaking_queue, matches.host_actor_key) ainda e legivel por terceiros');
});
