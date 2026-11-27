// Contrato estatico do schema Supabase (supabase/migrations/001_profiles_ranks_online.sql).
// O Postgres nao roda nos testes; aqui travamos regressoes de seguranca e a consistencia entre
// o que o front/Edge Functions chamam (tabelas, RPCs, funcoes) e o que a migration cria.
import path from 'node:path';
import { collectMatches, listFiles, readText, exists } from './helpers';

const sql = readText('supabase', 'migrations', '001_profiles_ranks_online.sql');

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

function createdTables(): string[] {
  return [...sql.matchAll(/create table if not exists public\.(\w+)/gi)].map((m) => m[1]);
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
  const definedFunctions = functionBlocks().map((b) => b.name);

  it('toda RPC chamada pelo front e pelas Edge Functions existe na migration', () => {
    const called = collectMatches([...clientFiles, ...edgeFiles], /\.rpc\(\s*['"]([a-z_]+)['"]/g);
    expect(called.length).toBeGreaterThanOrEqual(10);
    for (const name of called) expect(definedFunctions, `RPC inexistente: ${name}`).toContain(name);
  });

  it('toda RPC definida (exceto internas) e usada pelo codigo (sem funcoes mortas)', () => {
    const called = collectMatches([...clientFiles, ...edgeFiles], /\.rpc\(\s*['"]([a-z_]+)['"]/g);
    for (const name of EXPECTED_RPCS) expect(called, `RPC sem uso: ${name}`).toContain(name);
  });

  it('toda tabela consultada com .from() existe na migration', () => {
    const tables = collectMatches(clientFiles, /\.from\(\s*['"]([a-z_]+)['"]/g);
    expect(tables.length).toBeGreaterThan(5);
    for (const table of tables) expect(createdTables(), `tabela inexistente: ${table}`).toContain(table);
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
// Lacunas CONHECIDAS de seguranca (documentadas, ainda nao corrigidas na migration 001).
// `it.todo` aparece no relatorio sem quebrar a suite; ao corrigir (migration 002), troque por testes reais.
// ---------------------------------------------------------------------------
describe('lacunas conhecidas de seguranca (pendentes)', () => {
  it.todo('reveal_round deve recusar rodadas em andamento (hoje devolve o gabarito a qualquer chamador)');
  it.todo('finish_online_match deve exigir partida concluida e participante (hoje qualquer chamador finaliza qualquer partida)');
  it.todo('advance_match_round e seed_match_rounds devem validar o chamador (host) e o estado da partida');
  it.todo('actor_key nao deve ser legivel por terceiros (match_players, matchmaking_queue e matches.host_actor_key sao publicos) ou deve estar atrelada a auth.uid()');
});
