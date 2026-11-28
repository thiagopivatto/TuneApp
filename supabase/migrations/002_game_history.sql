-- ============================================================================
-- TuneApp - Historico de partidas (espelho do historico local na nuvem)
-- Execute este arquivo no SQL Editor do Supabase DEPOIS do 001.
-- Idempotente: pode ser executado mais de uma vez sem erro.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabela de partidas concluidas (uma linha por partida do usuario)
--    client_id = id gerado no aparelho (deduplica local x nuvem).
--    payload   = HistoryEntry completa (rodadas, respostas, tempos...).
-- ----------------------------------------------------------------------------
create table if not exists public.game_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text not null,
  played_at timestamptz not null,
  kind text not null,
  mode text not null,
  difficulty text not null,
  source_name text not null default '',
  score integer not null default 0,
  correct integer not null default 0,
  total integer not null default 0,
  is_ranked boolean not null default false,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists idx_game_history_user_played
  on public.game_history (user_id, played_at desc);

-- ----------------------------------------------------------------------------
-- 2. Row Level Security: cada usuario so enxerga e altera o proprio historico
-- ----------------------------------------------------------------------------
alter table public.game_history enable row level security;

drop policy if exists "game_history_select_own" on public.game_history;
create policy "game_history_select_own" on public.game_history for select
  using (auth.uid() = user_id);

drop policy if exists "game_history_insert_own" on public.game_history;
create policy "game_history_insert_own" on public.game_history for insert
  with check (auth.uid() = user_id);

drop policy if exists "game_history_update_own" on public.game_history;
create policy "game_history_update_own" on public.game_history for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "game_history_delete_own" on public.game_history;
create policy "game_history_delete_own" on public.game_history for delete
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. Permissoes (visitantes/anon nao tem acesso)
-- ----------------------------------------------------------------------------
grant select, insert, update, delete on public.game_history to authenticated;
