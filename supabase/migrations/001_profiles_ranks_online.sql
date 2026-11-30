-- ============================================================================
-- TuneApp - Schema Completo: Perfis, DNA Musical, Amigos, Matchmaking e MMR RL
-- Execute este arquivo no SQL Editor do Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Perfis de usuario
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  display_name text not null check (char_length(display_name) between 2 and 24),
  friend_code text not null unique,
  avatar_url text not null default '🎧',
  banner_id text not null default 'cyber_wave',
  title_id text not null default 'rookie_listener',
  bio text not null default '' check (char_length(bio) <= 120),
  region text not null default 'SA' check (region in ('SA', 'NA', 'EU', 'ASIA')),
  country text not null default 'BR',
  xp integer not null default 0,
  level integer not null default 1,
  games_played integer not null default 0,
  wins integer not null default 0,
  fastest_ms integer,
  best_combo integer not null default 0,
  achievements jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_username_lower on public.profiles (lower(username));
create index if not exists idx_profiles_friend_code on public.profiles (upper(friend_code));

-- ----------------------------------------------------------------------------
-- 2. DNA Musical / Gostos e plataformas conectadas
-- ----------------------------------------------------------------------------
create table if not exists public.music_taste (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  favorite_artists jsonb not null default '[]'::jsonb,
  favorite_genres jsonb not null default '[]'::jsonb,
  favorite_decades jsonb not null default '[]'::jsonb,
  learned_affinities jsonb not null default '[]'::jsonb,
  connected_platforms jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Ratings Competitivos (MMR estilo Rocket League por fila)
-- ----------------------------------------------------------------------------
create table if not exists public.player_ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  playlist text not null check (playlist in ('duel_1v1', 'doubles_2v2', 'arena_ffa')),
  season integer not null default 1,
  mmr integer not null default 600,
  peak_mmr integer not null default 600,
  sigma numeric(6,3) not null default 8.333,
  matches_played integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  win_streak integer not null default 0,
  tier integer not null default 0 check (tier between 0 and 22),
  division integer not null default 0 check (division between 0 and 4),
  season_reward_level integer not null default 0 check (season_reward_level between 0 and 8),
  season_reward_wins integer not null default 0 check (season_reward_wins between 0 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, playlist, season)
);

create index if not exists idx_ratings_leaderboard on public.player_ratings (playlist, season, mmr desc);

-- ----------------------------------------------------------------------------
-- 4. Amizades
-- ----------------------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

create index if not exists idx_friendships_users on public.friendships (requester_id, addressee_id);

-- ----------------------------------------------------------------------------
-- 5. Fila de Matchmaking Regional e Partidas Online
-- ----------------------------------------------------------------------------
create table if not exists public.matchmaking_queue (
  actor_key text primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  display_name text not null,
  avatar_url text not null default '🎧',
  title_id text not null default 'rookie_listener',
  is_guest boolean not null default false,
  playlist text not null check (playlist in ('duel_1v1', 'doubles_2v2', 'arena_ffa', 'casual')),
  mode text not null default 'classic',
  regions text[] not null default array['SA'],
  mmr integer not null default 600,
  taste_candidates jsonb not null default '[]'::jsonb,
  matched_match_id uuid,
  enqueued_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  playlist text not null check (playlist in ('duel_1v1', 'doubles_2v2', 'arena_ffa', 'casual', 'private')),
  is_ranked boolean not null default false,
  region text not null default 'SA',
  host_actor_key text not null,
  status text not null default 'voting' check (status in ('lobby', 'voting', 'loading', 'playing', 'finished')),
  mode text not null default 'classic',
  difficulty text not null default 'medium',
  questions_count integer not null default 10,
  max_players integer not null default 6,
  listed boolean not null default false,
  theme_candidates jsonb not null default '[]'::jsonb,
  theme_votes jsonb not null default '{}'::jsonb,
  selected_source jsonb,
  current_round integer not null default 0,
  round_started_at timestamptz,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.match_players (
  match_id uuid not null references public.matches(id) on delete cascade,
  actor_key text not null,
  user_id uuid references public.profiles(id) on delete set null,
  display_name text not null,
  avatar_url text not null default '🎧',
  title_id text not null default 'rookie_listener',
  team smallint not null default 0 check (team in (0, 1)),
  mmr_before integer not null default 600,
  mmr_after integer,
  tier_before integer not null default 0,
  tier_after integer,
  div_before integer not null default 0,
  div_after integer,
  reward_level_after integer,
  reward_wins_after integer,
  score integer not null default 0,
  combo integer not null default 0,
  best_combo integer not null default 0,
  correct integer not null default 0,
  fastest_ms integer,
  placement smallint,
  ready boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (match_id, actor_key)
);

create table if not exists public.match_rounds_public (
  match_id uuid not null references public.matches(id) on delete cascade,
  round_index integer not null,
  track_id text not null,
  preview_url text not null,
  cover_url text not null,
  kind text not null default 'title',
  options jsonb not null default '[]'::jsonb,
  limit_ms integer not null default 10000,
  primary key (match_id, round_index)
);

-- Tabela secreta: o cliente NUNCA tem permissao SELECT direta (anti-cheat).
create table if not exists public.match_rounds_secret (
  match_id uuid not null references public.matches(id) on delete cascade,
  round_index integer not null,
  correct_answer text not null,
  title text not null,
  artist_name text not null,
  album_title text not null,
  release_year integer,
  primary key (match_id, round_index)
);

create table if not exists public.match_answers (
  match_id uuid not null references public.matches(id) on delete cascade,
  round_index integer not null,
  actor_key text not null,
  answer text,
  correct boolean not null default false,
  points integer not null default 0,
  multiplier numeric(4,2) not null default 1,
  elapsed_ms integer not null default 10000,
  created_at timestamptz not null default now(),
  primary key (match_id, round_index, actor_key)
);

-- ----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.music_taste enable row level security;
alter table public.player_ratings enable row level security;
alter table public.friendships enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_rounds_public enable row level security;
alter table public.match_rounds_secret enable row level security;
alter table public.match_answers enable row level security;

drop policy if exists "profiles_read_all" on public.profiles;
create policy "profiles_read_all" on public.profiles for select using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "music_taste_read_all" on public.music_taste;
create policy "music_taste_read_all" on public.music_taste for select using (true);

drop policy if exists "music_taste_write_own" on public.music_taste;
create policy "music_taste_write_own" on public.music_taste for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "ratings_read_all" on public.player_ratings;
create policy "ratings_read_all" on public.player_ratings for select using (true);

drop policy if exists "friendships_read_involved" on public.friendships;
create policy "friendships_read_involved" on public.friendships for select
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own" on public.friendships for insert
  with check (auth.uid() = requester_id);

drop policy if exists "friendships_update_involved" on public.friendships;
create policy "friendships_update_involved" on public.friendships for update
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_delete_involved" on public.friendships;
create policy "friendships_delete_involved" on public.friendships for delete
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "queue_read_all" on public.matchmaking_queue;
create policy "queue_read_all" on public.matchmaking_queue for select using (true);

drop policy if exists "matches_read_all" on public.matches;
create policy "matches_read_all" on public.matches for select using (true);

drop policy if exists "match_players_read_all" on public.match_players;
create policy "match_players_read_all" on public.match_players for select using (true);

drop policy if exists "rounds_public_read_all" on public.match_rounds_public;
create policy "rounds_public_read_all" on public.match_rounds_public for select using (true);

-- match_rounds_secret: zero policies = bloqueio total de SELECT/INSERT pelo cliente!

drop policy if exists "match_answers_read_all" on public.match_answers;
create policy "match_answers_read_all" on public.match_answers for select using (true);

-- ----------------------------------------------------------------------------
-- 7. Funcoes Auxiliares: Codigo de Amigo, Trigger de Sign Up e Calculo de Tier RL
-- ----------------------------------------------------------------------------
create or replace function public.generate_short_code(p_len int default 6)
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  out_code text := '';
  i int;
begin
  for i in 1..p_len loop
    out_code := out_code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  end loop;
  return out_code;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_username text;
  clean_username text;
  f_code text;
begin
  raw_username := coalesce(
    new.raw_user_meta_data->>'username',
    new.raw_user_meta_data->>'preferred_username',
    new.raw_user_meta_data->>'name',
    split_part(coalesce(new.email, 'player'), '@', 1)
  );
  clean_username := regexp_replace(lower(raw_username), '[^a-z0-9_]', '', 'g');
  if char_length(clean_username) < 3 then
    clean_username := 'player_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  clean_username := substr(clean_username, 1, 16);

  while exists (select 1 from public.profiles where lower(username) = lower(clean_username)) loop
    clean_username := substr(clean_username, 1, 12) || floor(random() * 9000 + 1000)::text;
  end loop;

  loop
    f_code := 'TUNE-' || public.generate_short_code(4);
    exit when not exists (select 1 from public.profiles where friend_code = f_code);
  end loop;

  insert into public.profiles (id, username, display_name, friend_code, avatar_url, region)
  values (
    new.id,
    clean_username,
    coalesce(substr(new.raw_user_meta_data->>'display_name', 1, 24), substr(raw_username, 1, 24), clean_username),
    f_code,
    coalesce(new.raw_user_meta_data->>'avatar_url', '🎧'),
    coalesce(new.raw_user_meta_data->>'region', 'SA')
  )
  on conflict (id) do nothing;

  insert into public.music_taste (user_id) values (new.id) on conflict do nothing;

  insert into public.player_ratings (user_id, playlist, season)
  values
    (new.id, 'duel_1v1', 1),
    (new.id, 'doubles_2v2', 1),
    (new.id, 'arena_ffa', 1)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Calcula Tier (0..22) e Divisao (0..4) identico ao Rocket League com histerese de 12 MMR.
create or replace function public.compute_rl_tier_div(
  p_mmr int,
  p_matches int,
  p_prev_tier int default 0
)
returns table(tier int, division int)
language plpgsql
immutable
as $$
declare
  raw_tier int;
  final_tier int;
  tier_floor int;
  offset_mmr int;
begin
  if p_matches < 10 then
    return query select 0, 0;
    return;
  end if;

  if p_mmr >= 1360 then
    raw_tier := 22;
  elsif p_mmr < 100 then
    raw_tier := 1;
  else
    raw_tier := least(21, greatest(1, floor((p_mmr - 100) / 60.0)::int + 1));
  end if;

  final_tier := raw_tier;

  -- Histerese de 12 MMR ao redor da fronteira do tier anterior (exceto saindo de Unranked)
  if p_prev_tier > 0 and raw_tier <> p_prev_tier then
    if raw_tier = p_prev_tier - 1 then
      tier_floor := 100 + (p_prev_tier - 1) * 60;
      if p_mmr >= tier_floor - 12 then
        final_tier := p_prev_tier;
      end if;
    elsif raw_tier = p_prev_tier + 1 then
      tier_floor := 100 + (raw_tier - 1) * 60;
      if p_mmr < tier_floor + 12 then
        final_tier := p_prev_tier;
      end if;
    end if;
  end if;

  if final_tier >= 22 then
    return query select 22, 0;
    return;
  end if;

  tier_floor := 100 + (final_tier - 1) * 60;
  offset_mmr := greatest(0, least(59, p_mmr - tier_floor));
  return query select final_tier, least(4, floor(offset_mmr / 15.0)::int + 1);
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. RPCs: Salas Privadas, Matchmaking Regional, Respostas e MMR Final
-- ----------------------------------------------------------------------------
create or replace function public.create_private_room(
  p_actor_key text,
  p_display_name text,
  p_avatar_url text,
  p_title_id text,
  p_region text,
  p_mode text default 'classic',
  p_difficulty text default 'medium',
  p_questions_count int default 10,
  p_taste jsonb default '[]'::jsonb,
  p_max_players int default 6,
  p_listed boolean default false,
  p_playlist text default 'private'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_match_id uuid;
  v_uid uuid := auth.uid();
  v_candidates jsonb;
begin
  if auth.uid() is not null and exists (
    select 1 from public.profiles where id = auth.uid() and banned
  ) then
    raise exception 'BANNED';
  end if;

  loop
    v_code := public.generate_short_code(6);
    exit when not exists (select 1 from public.matches where code = v_code and status <> 'finished');
  end loop;

  v_candidates := coalesce(p_taste, '[]'::jsonb);
  if jsonb_array_length(v_candidates) = 0 then
    v_candidates := jsonb_build_array(
      jsonb_build_object('id', '0', 'type', 'chart', 'name', 'Top Hits', 'emoji', '🔝'),
      jsonb_build_object('id', '80', 'type', 'decade', 'name', '80s hits', 'emoji', '🕺'),
      jsonb_build_object('id', 'random', 'type', 'random', 'name', 'Surprise me!', 'emoji', '🎲')
    );
  end if;

  insert into public.matches (
    code, playlist, is_ranked, region, host_actor_key, status, mode, difficulty, questions_count, max_players, listed, theme_candidates
  )
  values (
    v_code,
    case when p_playlist = 'casual' then 'casual' else 'private' end,
    false,
    coalesce(p_region, 'SA'),
    p_actor_key,
    'lobby',
    p_mode,
    p_difficulty,
    p_questions_count,
    least(10, greatest(2, coalesce(p_max_players, 6))),
    coalesce(p_listed, false),
    v_candidates
  )
  returning id into v_match_id;

  insert into public.match_players (match_id, actor_key, user_id, display_name, avatar_url, title_id, team, ready)
  values (v_match_id, p_actor_key, v_uid, p_display_name, p_avatar_url, p_title_id, 0, false);

  return v_match_id;
end;
$$;

create or replace function public.join_room_by_code(
  p_code text,
  p_actor_key text,
  p_display_name text,
  p_avatar_url text,
  p_title_id text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_count int;
  v_uid uuid := auth.uid();
begin
  if auth.uid() is not null and exists (
    select 1 from public.profiles where id = auth.uid() and banned
  ) then
    raise exception 'BANNED';
  end if;

  select * into v_match
  from public.matches
  where upper(code) = upper(trim(p_code))
    and status in ('lobby', 'voting')
  order by created_at desc
  limit 1;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  select count(*) into v_count from public.match_players where match_id = v_match.id;
  if v_count >= coalesce(v_match.max_players, 6) and not exists (select 1 from public.match_players where match_id = v_match.id and actor_key = p_actor_key) then
    raise exception 'ROOM_FULL';
  end if;

  insert into public.match_players (match_id, actor_key, user_id, display_name, avatar_url, title_id, team, ready)
  values (v_match.id, p_actor_key, v_uid, p_display_name, p_avatar_url, p_title_id, (v_count % 2)::smallint, false)
  on conflict (match_id, actor_key) do update set display_name = excluded.display_name;

  return v_match.id;
end;
$$;

create or replace function public.find_or_enqueue_match(
  p_actor_key text,
  p_display_name text,
  p_avatar_url text,
  p_title_id text,
  p_playlist text,
  p_regions text[],
  p_taste jsonb default '[]'::jsonb,
  p_mode text default 'classic'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ranked boolean := p_playlist in ('duel_1v1', 'doubles_2v2', 'arena_ffa');
  v_mmr int := 600;
  v_tier int := 0;
  v_div int := 0;
  v_needed int;
  v_existing uuid;
  v_match_id uuid;
  v_code text;
  v_region text;
  v_peers record;
  v_selected_keys text[] := array[]::text[];
  v_candidates jsonb := '[]'::jsonb;
  v_idx int := 0;
  v_mode text := case when p_mode in ('classic', 'artist', 'year', 'marathon') then p_mode else 'classic' end;
  v_questions int := case when v_mode = 'marathon' then 24 else 10 end;
  v_difficulty text := 'medium';
  v_band int := 0;
  v_peer_tier int;
  v_peer_level int;
begin
  if auth.uid() is not null and exists (
    select 1 from public.profiles where id = auth.uid() and banned
  ) then
    raise exception 'BANNED';
  end if;

  if v_ranked and v_uid is null then
    raise exception 'AUTH_REQUIRED_FOR_RANKED';
  end if;

  -- Limpa entradas antigas (> 90s)
  delete from public.matchmaking_queue where enqueued_at < now() - interval '90 seconds' and matched_match_id is null;

  select matched_match_id into v_existing
  from public.matchmaking_queue
  where actor_key = p_actor_key and matched_match_id is not null;

  if v_existing is not null then
    delete from public.matchmaking_queue where actor_key = p_actor_key;
    return v_existing;
  end if;

  if v_uid is not null and v_ranked then
    select mmr, tier, division into v_mmr, v_tier, v_div
    from public.player_ratings
    where user_id = v_uid and playlist = p_playlist and season = 1;
    v_mmr := coalesce(v_mmr, 600);
  end if;

  insert into public.matchmaking_queue (
    actor_key, user_id, display_name, avatar_url, title_id, is_guest, playlist, mode, regions, mmr, taste_candidates, matched_match_id, enqueued_at
  )
  values (
    p_actor_key, v_uid, p_display_name, p_avatar_url, p_title_id, (v_uid is null), p_playlist, v_mode, p_regions, v_mmr, coalesce(p_taste, '[]'::jsonb), null, now()
  )
  on conflict (actor_key) do update set
    playlist = excluded.playlist,
    mode = excluded.mode,
    regions = excluded.regions,
    mmr = excluded.mmr,
    taste_candidates = excluded.taste_candidates;

  v_needed := case
    when p_playlist = 'doubles_2v2' then 4
    when p_playlist = 'arena_ffa' then 2
    else 2
  end;

  select array_agg(q.actor_key order by q.enqueued_at) into v_selected_keys
  from (
    select actor_key, enqueued_at
    from public.matchmaking_queue
    where playlist = p_playlist
      and mode = v_mode
      and matched_match_id is null
      and regions && p_regions
      and (
        not v_ranked
        or abs(mmr - v_mmr) <= (120 + extract(epoch from (now() - enqueued_at))::int * 15)
      )
    order by enqueued_at asc
    limit case when p_playlist = 'arena_ffa' then 10 else v_needed end
    for update skip locked
  ) q;

  if coalesce(array_length(v_selected_keys, 1), 0) < v_needed then
    return null;
  end if;

  v_code := public.generate_short_code(6);
  v_region := coalesce(p_regions[1], 'SA');

  if p_playlist = 'duel_1v1' then
    for v_peers in
      select mq.user_id
      from public.matchmaking_queue mq
      where mq.actor_key = any(v_selected_keys)
    loop
      v_peer_tier := 0;
      v_peer_level := 1;
      if v_peers.user_id is not null then
        select coalesce(pr.tier, 0) into v_peer_tier
        from public.player_ratings pr
        where pr.user_id = v_peers.user_id and pr.playlist = 'duel_1v1' and pr.season = 1;
        select coalesce(pf.level, 1) into v_peer_level
        from public.profiles pf
        where pf.id = v_peers.user_id;
      end if;
      v_peer_tier := coalesce(v_peer_tier, 0);
      v_peer_level := coalesce(v_peer_level, 1);
      if v_peer_tier > 10 or v_peer_level > 15 then
        v_band := greatest(v_band, 2);
      elsif v_peer_tier > 3 or v_peer_level > 5 then
        v_band := greatest(v_band, 1);
      end if;
    end loop;
    v_difficulty := case v_band when 2 then 'hard' when 1 then 'medium' else 'easy' end;
  end if;

  -- Monta 3 opcoes de tema combinando gostos dos jogadores + hits neutros
  select jsonb_agg(elem) into v_candidates
  from (
    select distinct on (elem->>'type', elem->>'id') elem
    from public.matchmaking_queue mq,
    lateral jsonb_array_elements(mq.taste_candidates) elem
    where mq.actor_key = any(v_selected_keys)
    limit 2
  ) sub;

  v_candidates := coalesce(v_candidates, '[]'::jsonb) || jsonb_build_array(
    jsonb_build_object('id', '0', 'type', 'chart', 'name', 'Top Hits', 'emoji', '🔝'),
    jsonb_build_object('id', 'random', 'type', 'random', 'name', 'Surprise me!', 'emoji', '🎲'),
    jsonb_build_object('id', '90', 'type', 'decade', 'name', '90s hits', 'emoji', '📼')
  );

  select jsonb_agg(elem) into v_candidates
  from (
    select elem from jsonb_array_elements(v_candidates) with ordinality t(elem, ord)
    order by ord limit 3
  ) top3;

  if p_playlist = 'duel_1v1' then
    v_candidates := jsonb_build_array(
      jsonb_build_object('id', '0', 'type', 'chart', 'name', 'Top Hits', 'emoji', '🔝')
    );
  end if;

  insert into public.matches (
    code, playlist, is_ranked, region, host_actor_key, status, mode, difficulty, questions_count, max_players, listed, theme_candidates
  )
  values (
    v_code, p_playlist, v_ranked, v_region, v_selected_keys[1], 'voting', v_mode, v_difficulty, v_questions, 2, false, v_candidates
  )
  returning id into v_match_id;

  for v_peers in
    select mq.*, coalesce(pr.tier, 0) as r_tier, coalesce(pr.division, 0) as r_div
    from public.matchmaking_queue mq
    left join public.player_ratings pr
      on pr.user_id = mq.user_id and pr.playlist = p_playlist and pr.season = 1
    where mq.actor_key = any(v_selected_keys)
    order by mq.mmr desc
  loop
    insert into public.match_players (
      match_id, actor_key, user_id, display_name, avatar_url, title_id,
      team, mmr_before, tier_before, div_before, ready
    )
    values (
      v_match_id,
      v_peers.actor_key,
      v_peers.user_id,
      v_peers.display_name,
      v_peers.avatar_url,
      v_peers.title_id,
      case when p_playlist = 'doubles_2v2' then (case when v_idx in (0, 3) then 0 else 1 end)::smallint else (v_idx % 2)::smallint end,
      v_peers.mmr,
      v_peers.r_tier,
      v_peers.r_div,
      true
    );
    v_idx := v_idx + 1;
  end loop;

  update public.matchmaking_queue
  set matched_match_id = v_match_id
  where actor_key = any(v_selected_keys) and actor_key <> p_actor_key;

  delete from public.matchmaking_queue where actor_key = p_actor_key;

  return v_match_id;
end;
$$;

create or replace function public.leave_matchmaking_queue(p_actor_key text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.matchmaking_queue where actor_key = p_actor_key;
$$;

create or replace function public.vote_match_theme(
  p_match_id uuid,
  p_actor_key text,
  p_choice_index int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_votes jsonb;
begin
  update public.matches
  set theme_votes = coalesce(theme_votes, '{}'::jsonb) || jsonb_build_object(p_actor_key, p_choice_index)
  where id = p_match_id
  returning theme_votes into v_votes;
  return v_votes;
end;
$$;

-- Grava as rodadas da partida (publicas + gabarito secreto)
create or replace function public.seed_match_rounds(
  p_match_id uuid,
  p_selected_source jsonb,
  p_rounds jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  v_idx int := 0;
begin
  if exists (select 1 from public.match_rounds_public where match_id = p_match_id) then
    return;
  end if;

  -- Uma sala com um jogador so nao comeca: o servidor recusa mesmo que o cliente tente.
  if (select count(*) from public.match_players where match_id = p_match_id) < 2 then
    raise exception 'NOT_ENOUGH_PLAYERS';
  end if;

  for r in select * from jsonb_array_elements(p_rounds) loop
    insert into public.match_rounds_public (
      match_id, round_index, track_id, preview_url, cover_url, kind, options, limit_ms
    )
    values (
      p_match_id,
      v_idx,
      r->>'trackId',
      r->>'previewUrl',
      r->>'coverUrl',
      coalesce(r->>'kind', 'title'),
      coalesce(r->'options', '[]'::jsonb),
      coalesce((r->>'limitMs')::int, 10000)
    );

    insert into public.match_rounds_secret (
      match_id, round_index, correct_answer, title, artist_name, album_title, release_year
    )
    values (
      p_match_id,
      v_idx,
      r->>'correctAnswer',
      r->>'title',
      r->>'artistName',
      r->>'albumTitle',
      nullif(r->>'releaseYear', '')::int
    );

    v_idx := v_idx + 1;
  end loop;

  update public.matches
  set selected_source = p_selected_source,
      questions_count = v_idx,
      current_round = 0,
      status = 'playing',
      round_started_at = now()
  where id = p_match_id;
end;
$$;

create or replace function public.advance_match_round(
  p_match_id uuid,
  p_next_round int
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_total int;
begin
  select questions_count into v_total from public.matches where id = p_match_id;
  if p_next_round >= v_total then
    return v_now;
  end if;

  update public.matches
  set current_round = p_next_round,
      round_started_at = case when current_round < p_next_round then v_now else round_started_at end
  where id = p_match_id and current_round <= p_next_round;

  select round_started_at into v_now from public.matches where id = p_match_id;
  return v_now;
end;
$$;

create or replace function public.submit_round_answer(
  p_match_id uuid,
  p_round_index int,
  p_actor_key text,
  p_answer text,
  p_client_elapsed_ms int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_pub public.match_rounds_public%rowtype;
  v_sec public.match_rounds_secret%rowtype;
  v_player public.match_players%rowtype;
  v_server_ms int;
  v_effective_ms int;
  v_correct boolean;
  v_combo int;
  v_mult numeric(4,2);
  v_ratio numeric;
  v_points int := 0;
  v_total_players int;
  v_answered_players int;
begin
  select * into v_match from public.matches where id = p_match_id;
  select * into v_pub from public.match_rounds_public where match_id = p_match_id and round_index = p_round_index;
  select * into v_sec from public.match_rounds_secret where match_id = p_match_id and round_index = p_round_index;
  select * into v_player from public.match_players where match_id = p_match_id and actor_key = p_actor_key;

  if not found then
    raise exception 'INVALID_MATCH_OR_PLAYER';
  end if;

  if exists (
    select 1 from public.match_answers
    where match_id = p_match_id and round_index = p_round_index and actor_key = p_actor_key
  ) then
    select count(*) into v_total_players from public.match_players where match_id = p_match_id;
    select count(*) into v_answered_players from public.match_answers where match_id = p_match_id and round_index = p_round_index;
    return jsonb_build_object('allAnswered', v_answered_players >= v_total_players);
  end if;

  v_server_ms := greatest(0, extract(epoch from (now() - coalesce(v_match.round_started_at, now())))::int * 1000);
  -- Anti-cheat: nao permite alegar um tempo mais de 1500ms menor que o relogio do servidor
  v_effective_ms := least(v_pub.limit_ms, greatest(120, coalesce(p_client_elapsed_ms, v_pub.limit_ms), v_server_ms - 1500));

  v_correct := p_answer is not null and lower(trim(p_answer)) = lower(trim(v_sec.correct_answer));

  if v_correct then
    v_combo := v_player.combo + 1;
    v_mult := case
      when v_combo >= 6 then 5.0
      when v_combo = 5 then 4.0
      when v_combo = 4 then 3.0
      when v_combo = 3 then 2.0
      when v_combo = 2 then 1.5
      else 1.0
    end;
    v_ratio := greatest(0, (v_pub.limit_ms - v_effective_ms)::numeric / greatest(1, v_pub.limit_ms));
    v_points := round((100 + 180 * power(v_ratio, 1.35)) * v_mult)::int;
  else
    v_combo := 0;
    v_mult := 1.0;
    v_points := 0;
  end if;

  insert into public.match_answers (
    match_id, round_index, actor_key, answer, correct, points, multiplier, elapsed_ms
  )
  values (
    p_match_id, p_round_index, p_actor_key, p_answer, v_correct, v_points, v_mult, v_effective_ms
  );

  update public.match_players
  set score = score + v_points,
      combo = v_combo,
      best_combo = greatest(best_combo, v_combo),
      correct = correct + case when v_correct then 1 else 0 end,
      fastest_ms = case
        when v_correct and (fastest_ms is null or v_effective_ms < fastest_ms) then v_effective_ms
        else fastest_ms
      end
  where match_id = p_match_id and actor_key = p_actor_key;

  select count(*) into v_total_players from public.match_players where match_id = p_match_id;
  select count(*) into v_answered_players from public.match_answers where match_id = p_match_id and round_index = p_round_index;

  return jsonb_build_object(
    'points', v_points,
    'multiplier', v_mult,
    'elapsedMs', v_effective_ms,
    'allAnswered', v_answered_players >= v_total_players
  );
end;
$$;

create or replace function public.reveal_round(
  p_match_id uuid,
  p_round_index int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sec public.match_rounds_secret%rowtype;
  v_answers jsonb;
begin
  select * into v_sec from public.match_rounds_secret where match_id = p_match_id and round_index = p_round_index;
  if not found then
    raise exception 'ROUND_NOT_FOUND';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'actorKey', actor_key,
    'answer', answer,
    'correct', correct,
    'points', points,
    'multiplier', multiplier,
    'elapsedMs', elapsed_ms
  )), '[]'::jsonb)
  into v_answers
  from public.match_answers
  where match_id = p_match_id and round_index = p_round_index;

  return jsonb_build_object(
    'roundIndex', p_round_index,
    'correctAnswer', v_sec.correct_answer,
    'title', v_sec.title,
    'artistName', v_sec.artist_name,
    'albumTitle', v_sec.album_title,
    'releaseYear', v_sec.release_year,
    'answers', v_answers
  );
end;
$$;

-- Finaliza partida online e aplica MMR identico ao Rocket League nas filas Ranked
create or replace function public.finish_online_match(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  rec record;
  opp record;
  v_expected numeric;
  v_actual numeric;
  v_pair_sum numeric;
  v_pair_count int;
  v_rating public.player_ratings%rowtype;
  v_k numeric;
  v_new_mmr int;
  v_new_sigma numeric(6,3);
  v_tier_res record;
  v_rank_group int;
  v_new_reward_lvl int;
  v_new_reward_wins int;
  v_team0_score int := 0;
  v_team1_score int := 0;
  v_team0_mmr numeric := 600;
  v_team1_mmr numeric := 600;
  v_won boolean;
  v_players_out jsonb;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;

  if v_match.status <> 'finished' then
    -- Define colocacoes (1 = campeao)
    if v_match.playlist = 'doubles_2v2' then
      select coalesce(sum(score), 0), coalesce(avg(mmr_before), 600)
        into v_team0_score, v_team0_mmr
        from public.match_players where match_id = p_match_id and team = 0;
      select coalesce(sum(score), 0), coalesce(avg(mmr_before), 600)
        into v_team1_score, v_team1_mmr
        from public.match_players where match_id = p_match_id and team = 1;

      update public.match_players
      set placement = case
        when v_team0_score = v_team1_score then 1
        when (team = 0 and v_team0_score > v_team1_score) or (team = 1 and v_team1_score > v_team0_score) then 1
        else 2
      end
      where match_id = p_match_id;
    else
      with ranked_p as (
        select actor_key, rank() over (
          order by
            case when v_match.mode = 'marathon' then correct else score end desc,
            score desc,
            coalesce(fastest_ms, 999999) asc
        ) as rnk
        from public.match_players
        where match_id = p_match_id
      )
      update public.match_players mp
      set placement = ranked_p.rnk::smallint
      from ranked_p
      where mp.match_id = p_match_id and mp.actor_key = ranked_p.actor_key;
    end if;

    for rec in select * from public.match_players where match_id = p_match_id loop
      v_won := rec.placement = 1;

      if rec.user_id is not null then
        update public.profiles
        set xp = xp + greatest(25, rec.score / 8),
            level = greatest(1, floor(sqrt((xp + greatest(25, rec.score / 8)) / 500.0))::int + 1),
            games_played = games_played + 1,
            wins = wins + case when v_won then 1 else 0 end,
            best_combo = greatest(best_combo, rec.best_combo),
            fastest_ms = case
              when rec.fastest_ms is not null and (fastest_ms is null or rec.fastest_ms < fastest_ms) then rec.fastest_ms
              else fastest_ms
            end,
            updated_at = now()
        where id = rec.user_id;
      end if;

      if v_match.is_ranked and rec.user_id is not null then
        insert into public.player_ratings (user_id, playlist, season)
        values (rec.user_id, v_match.playlist, 1)
        on conflict do nothing;

        select * into v_rating
        from public.player_ratings
        where user_id = rec.user_id and playlist = v_match.playlist and season = 1
        for update;

        if v_match.playlist = 'doubles_2v2' then
          v_expected := 1.0 / (1.0 + power(10.0, ((case when rec.team = 0 then v_team1_mmr else v_team0_mmr end) - (case when rec.team = 0 then v_team0_mmr else v_team1_mmr end)) / 400.0));
          v_actual := case
            when v_team0_score = v_team1_score then 0.5
            when v_won then 1.0
            else 0.0
          end;
        else
          v_pair_sum := 0;
          v_pair_count := 0;
          for opp in select * from public.match_players where match_id = p_match_id and actor_key <> rec.actor_key loop
            v_expected := 1.0 / (1.0 + power(10.0, (opp.mmr_before - rec.mmr_before)::numeric / 400.0));
            v_actual := case
              when rec.score > opp.score then 1.0
              when rec.score = opp.score then 0.5
              else 0.0
            end;
            v_pair_sum := v_pair_sum + (v_actual - v_expected);
            v_pair_count := v_pair_count + 1;
          end loop;
          v_actual := case when v_pair_count > 0 then v_pair_sum / v_pair_count else 0 end;
          v_expected := 0;
        end if;

        v_k := 9.0 + (v_rating.sigma - 2.5) * 6.5;
        if v_match.playlist = 'doubles_2v2' then
          v_new_mmr := greatest(100, v_rating.mmr + round(v_k * (v_actual - v_expected))::int);
        else
          v_new_mmr := greatest(100, v_rating.mmr + round(v_k * v_actual)::int);
        end if;
        v_new_sigma := greatest(2.500, round((v_rating.sigma * 0.94)::numeric, 3));

        select * into v_tier_res
        from public.compute_rl_tier_div(v_new_mmr, v_rating.matches_played + 1, v_rating.tier);

        -- Grupo de recompensa sazonal: 1=Bronze..7=GC, 8=SSL
        v_rank_group := case
          when v_tier_res.tier = 0 then 0
          when v_tier_res.tier = 22 then 8
          else floor((v_tier_res.tier - 1) / 3.0)::int + 1
        end;

        v_new_reward_lvl := v_rating.season_reward_level;
        v_new_reward_wins := v_rating.season_reward_wins;

        if v_won and v_rank_group > v_new_reward_lvl then
          v_new_reward_wins := v_new_reward_wins + 1;
          if v_new_reward_wins >= 10 then
            v_new_reward_lvl := v_new_reward_lvl + 1;
            v_new_reward_wins := 0;
          end if;
        end if;

        update public.player_ratings
        set mmr = v_new_mmr,
            peak_mmr = greatest(peak_mmr, v_new_mmr),
            sigma = v_new_sigma,
            matches_played = matches_played + 1,
            wins = wins + case when v_won then 1 else 0 end,
            losses = losses + case when v_won then 0 else 1 end,
            win_streak = case when v_won then win_streak + 1 else 0 end,
            tier = v_tier_res.tier,
            division = v_tier_res.division,
            season_reward_level = v_new_reward_lvl,
            season_reward_wins = v_new_reward_wins,
            updated_at = now()
        where user_id = rec.user_id and playlist = v_match.playlist and season = 1;

        update public.match_players
        set mmr_after = v_new_mmr,
            tier_after = v_tier_res.tier,
            div_after = v_tier_res.division,
            reward_level_after = v_new_reward_lvl,
            reward_wins_after = v_new_reward_wins
        where match_id = p_match_id and actor_key = rec.actor_key;
      end if;
    end loop;

    update public.matches
    set status = 'finished',
        finished_at = now()
    where id = p_match_id;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'actorKey', actor_key,
    'userId', user_id,
    'displayName', display_name,
    'avatarUrl', avatar_url,
    'titleId', title_id,
    'team', team,
    'mmrBefore', mmr_before,
    'mmrAfter', mmr_after,
    'tierBefore', tier_before,
    'tierAfter', tier_after,
    'divBefore', div_before,
    'divAfter', div_after,
    'rewardLevelAfter', reward_level_after,
    'rewardWinsAfter', reward_wins_after,
    'score', score,
    'combo', combo,
    'bestCombo', best_combo,
    'correct', correct,
    'fastestMs', fastest_ms,
    'placement', placement,
    'ready', ready
  ) order by placement asc), '[]'::jsonb)
  into v_players_out
  from public.match_players
  where match_id = p_match_id;

  return v_players_out;
end;
$$;

-- Salas casual listadas enquanto o lobby ainda tem vaga.
create or replace function public.list_open_rooms()
returns table (
  id uuid,
  code text,
  host_name text,
  mode text,
  difficulty text,
  questions_count int,
  max_players int,
  player_count int
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id,
    m.code,
    coalesce(
      (select p.display_name from public.match_players p where p.match_id = m.id and p.actor_key = m.host_actor_key limit 1),
      'Host'
    ),
    m.mode,
    m.difficulty,
    m.questions_count,
    m.max_players,
    (select count(*)::int from public.match_players p where p.match_id = m.id)
  from public.matches m
  where m.listed
    and m.status in ('lobby', 'voting')
    and (select count(*) from public.match_players p where p.match_id = m.id) < m.max_players
  order by m.created_at desc
  limit 20;
$$;

-- Visitante sem login: pronto na sala (a tabela so tem policy de leitura).
create or replace function public.set_player_ready(
  p_match_id uuid,
  p_actor_key text,
  p_ready boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.match_players
  set ready = coalesce(p_ready, false)
  where match_id = p_match_id
    and actor_key = p_actor_key;
end;
$$;

grant execute on function public.set_player_ready(uuid, text, boolean) to anon, authenticated;
grant execute on function public.create_private_room(
  text, text, text, text, text, text, text, integer, jsonb, integer, boolean, text
) to anon, authenticated;
grant execute on function public.join_room_by_code(text, text, text, text, text) to anon, authenticated;
grant execute on function public.list_open_rooms() to anon, authenticated;
grant execute on function public.seed_match_rounds(uuid, jsonb, jsonb) to anon, authenticated;
grant execute on function public.submit_round_answer(uuid, integer, text, text, integer) to anon, authenticated;
grant execute on function public.reveal_round(uuid, integer) to anon, authenticated;
grant execute on function public.advance_match_round(uuid, integer) to anon, authenticated;
grant execute on function public.vote_match_theme(uuid, text, integer) to anon, authenticated;

-- O Supabase só autentica com e-mail. O apelido devolve o e-mail para o cliente entrar, sem mostrar esse e-mail.
create or replace function public.email_for_username(p_username text)
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.email::text
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(regexp_replace(coalesce(p_username, ''), '^@', ''))
  limit 1;
$$;

grant execute on function public.email_for_username(text) to anon, authenticated;

-- Mensagens entre amigos, reações e convites que ficam até a resposta.
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create table if not exists public.message_reactions (
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('room_invite', 'friend_request')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

alter table public.direct_messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "messages_read_pair" on public.direct_messages;
create policy "messages_read_pair" on public.direct_messages for select
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "messages_insert_own" on public.direct_messages;
create policy "messages_insert_own" on public.direct_messages for insert
  with check (auth.uid() = sender_id);

drop policy if exists "reactions_read_pair" on public.message_reactions;
create policy "reactions_read_pair" on public.message_reactions for select
  using (
    exists (
      select 1 from public.direct_messages m
      where m.id = message_id and (m.sender_id = auth.uid() or m.recipient_id = auth.uid())
    )
  );

drop policy if exists "reactions_write_own" on public.message_reactions;
create policy "reactions_write_own" on public.message_reactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notifications_read_own" on public.notifications;
create policy "notifications_read_own" on public.notifications for select
  using (auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications for update
  using (auth.uid() = user_id);

drop policy if exists "notifications_insert_involved" on public.notifications;
create policy "notifications_insert_involved" on public.notifications for insert
  with check (
    auth.uid() = user_id
    or (payload->>'fromUserId') = auth.uid()::text
  );

-- Revanche na mesma sala: zera a partida terminada e guarda o tema votado.
create or replace function public.rematch_match(
  p_match_id uuid,
  p_actor_key text,
  p_source jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.match_players
    where match_id = p_match_id and actor_key = p_actor_key
  ) then
    raise exception 'NOT_IN_MATCH';
  end if;

  if not exists (
    select 1 from public.matches where id = p_match_id and status = 'finished'
  ) then
    return;
  end if;

  delete from public.match_answers where match_id = p_match_id;
  delete from public.match_rounds_secret where match_id = p_match_id;
  delete from public.match_rounds_public where match_id = p_match_id;

  update public.match_players
  set score = 0,
      combo = 0,
      best_combo = 0,
      correct = 0,
      fastest_ms = null,
      placement = null,
      ready = false,
      mmr_after = null,
      tier_after = null,
      div_after = null
  where match_id = p_match_id;

  update public.matches
  set status = 'lobby',
      selected_source = p_source,
      current_round = 0,
      finished_at = null,
      theme_votes = '{}'::jsonb
  where id = p_match_id;
end;
$$;

grant execute on function public.rematch_match(uuid, text, jsonb) to anon, authenticated;

-- Lobby ao vivo: só o anfitrião muda modo, dificuldade, questões e tipo de música enquanto a sala está no lobby.
-- Não mexe no código, nos jogadores, em placar ou em MMR; só pede para todos confirmarem de novo.
create or replace function public.update_lobby_match(
  p_match_id uuid,
  p_actor_key text,
  p_mode text,
  p_difficulty text,
  p_questions_count integer,
  p_source jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;
  if v_match.host_actor_key is distinct from p_actor_key then
    raise exception 'NOT_HOST';
  end if;
  if v_match.status <> 'lobby' then
    raise exception 'NOT_IN_LOBBY';
  end if;
  if v_match.is_ranked then
    raise exception 'RANKED_LOCKED';
  end if;
  if p_mode not in ('classic', 'artist', 'year', 'marathon') then
    raise exception 'INVALID_MODE';
  end if;
  if p_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'INVALID_DIFFICULTY';
  end if;
  if p_questions_count is null or p_questions_count < 3 or p_questions_count > 60 then
    raise exception 'INVALID_QUESTIONS';
  end if;
  if p_source is not null and (jsonb_typeof(p_source) <> 'object' or pg_column_size(p_source) > 4096) then
    raise exception 'INVALID_SOURCE';
  end if;

  update public.matches
  set mode = p_mode,
      difficulty = p_difficulty,
      questions_count = p_questions_count,
      selected_source = p_source,
      theme_votes = '{}'::jsonb
  where id = p_match_id;

  -- Quem já estava pronto precisa confirmar de novo, agora com a partida nova.
  update public.match_players set ready = false where match_id = p_match_id;
end;
$$;

grant execute on function public.update_lobby_match(uuid, text, text, text, integer, jsonb) to anon, authenticated;


-- Admin da conta marcada e bloqueio de quem foi banido.
-- O id de admin não fica no código: marque is_admin no Supabase depois de rodar isto.

alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists banned boolean not null default false;

create or replace function public.protect_profile_flags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('tuneapp.admin_write', true), '') is distinct from '1' then
    new.is_admin := old.is_admin;
    new.banned := old.banned;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_flags on public.profiles;
create trigger profiles_protect_flags
before update on public.profiles
for each row execute function public.protect_profile_flags();

create or replace function public.reject_banned_player()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null and exists (
    select 1 from public.profiles where id = new.user_id and banned
  ) then
    raise exception 'BANNED';
  end if;
  return new;
end;
$$;

drop trigger if exists match_players_reject_banned on public.match_players;
create trigger match_players_reject_banned
before insert on public.match_players
for each row execute function public.reject_banned_player();

create or replace function public.admin_list_profiles()
returns table (id uuid, username text, display_name text, banned boolean, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'NOT_ADMIN';
  end if;
  return query
    select p.id, p.username, p.display_name, p.banned, p.created_at
    from public.profiles p
    order by p.created_at desc
    limit 100;
end;
$$;

create or replace function public.admin_list_notices()
returns table (id uuid, user_id uuid, kind text, status text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'NOT_ADMIN';
  end if;
  return query
    select n.id, n.user_id, n.kind, n.status, n.created_at
    from public.notifications n
    order by n.created_at desc
    limit 50;
end;
$$;

create or replace function public.admin_set_banned(p_user_id uuid, p_banned boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'NOT_ADMIN';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'NOT_ALLOWED';
  end if;
  perform set_config('tuneapp.admin_write', '1', true);
  update public.profiles set banned = p_banned, updated_at = now() where id = p_user_id;
end;
$$;

create or replace function public.admin_rename_display(p_user_id uuid, p_display_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(p_display_name);
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'NOT_ADMIN';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 24 then
    raise exception 'INVALID_NAME';
  end if;
  perform set_config('tuneapp.admin_write', '1', true);
  update public.profiles set display_name = v_name, updated_at = now() where id = p_user_id;
end;
$$;

grant execute on function public.admin_list_profiles() to authenticated;
grant execute on function public.admin_list_notices() to authenticated;
grant execute on function public.admin_set_banned(uuid, boolean) to authenticated;
grant execute on function public.admin_rename_display(uuid, text) to authenticated;

