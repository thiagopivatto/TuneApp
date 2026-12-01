-- Salas ranqueadas criadas pelo jogador, mesma sala na revanche, ajustes da partida iguais ao solo,
-- pontuação sem multiplicador de sequência e travas de segurança nas funções que mexem na partida.
-- Rode depois da 008. É seguro rodar de novo (create or replace / if not exists).

-- ---------------------------------------------------------------------------
-- 1) Colunas novas
-- ---------------------------------------------------------------------------
-- Ajustes da partida escolhidos pelo anfitrião (alternativas, capa escondida, trecho, tempo da maratona...).
alter table public.matches add column if not exists settings jsonb not null default '{}'::jsonb;
-- Quando a partida começou de fato (a maratona usa o relógio total e a finalização confere esse tempo).
alter table public.matches add column if not exists started_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2) Funções auxiliares
-- ---------------------------------------------------------------------------
-- A chave do jogador logado é "user:<uuid>". Ninguém pode agir com a chave de outra conta.
-- Visitantes (sem login) usam uma chave própria que nunca começa com "user:".
create or replace function public.actor_key_ok(p_actor_key text)
returns boolean
language sql
stable
as $$
  select p_actor_key is not null
    and length(trim(p_actor_key)) > 0
    and (p_actor_key not like 'user:%' or p_actor_key = 'user:' || coalesce(auth.uid()::text, ''));
$$;

-- A rodada já pode ser revelada/encerrada? Verdade quando todos responderam, o tempo acabou
-- ou a partida já passou dela. Evita ler o gabarito de uma rodada em andamento.
create or replace function public.round_is_over(p_match_id uuid, p_round_index int)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_limit int;
  v_total int;
  v_answered int;
  v_marathon_s int;
begin
  select * into v_match from public.matches where id = p_match_id;
  if not found then
    return false;
  end if;
  if v_match.status = 'finished' then
    return true;
  end if;
  if v_match.status <> 'playing' then
    return false;
  end if;
  if p_round_index < v_match.current_round then
    return true;
  end if;
  if p_round_index > v_match.current_round then
    return false;
  end if;

  select limit_ms into v_limit
  from public.match_rounds_public
  where match_id = p_match_id and round_index = p_round_index;
  if v_limit is null then
    return false;
  end if;

  select count(*) into v_total from public.match_players where match_id = p_match_id;
  select count(*) into v_answered
  from public.match_answers
  where match_id = p_match_id and round_index = p_round_index;
  if v_total > 0 and v_answered >= v_total then
    return true;
  end if;

  -- Maratona: o relógio total da partida também encerra a rodada em andamento.
  if v_match.mode = 'marathon' then
    v_marathon_s := least(300, greatest(30, coalesce((v_match.settings->>'marathonSeconds')::int, 90)));
    if now() >= coalesce(v_match.started_at, v_match.created_at) + (v_marathon_s - 2) * interval '1 second' then
      return true;
    end if;
  end if;

  return now() >= coalesce(v_match.round_started_at, now()) + (v_limit - 1500) * interval '1 millisecond';
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Criar sala (casual, amigos ou ranqueada)
-- ---------------------------------------------------------------------------
drop function if exists public.create_private_room(text, text, text, text, text, text, text, int, jsonb, int, boolean, text);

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
  p_playlist text default 'private',
  p_is_ranked boolean default false,
  p_settings jsonb default '{}'::jsonb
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
  v_ranked boolean := coalesce(p_is_ranked, false);
  v_playlist text;
  v_max int;
  v_mode text := case when p_mode in ('classic', 'artist', 'year', 'marathon') then p_mode else 'classic' end;
  v_difficulty text := case when p_difficulty in ('easy', 'medium', 'hard') then p_difficulty else 'medium' end;
  v_questions int := least(60, greatest(3, coalesce(p_questions_count, 10)));
  v_settings jsonb := case
    when p_settings is not null and jsonb_typeof(p_settings) = 'object' and pg_column_size(p_settings) <= 2048
      then p_settings
    else '{}'::jsonb
  end;
  v_mmr int := 600;
  v_tier int := 0;
  v_div int := 0;
begin
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;

  if v_ranked then
    if v_uid is null then
      raise exception 'AUTH_REQUIRED_FOR_RANKED';
    end if;
    if p_playlist not in ('duel_1v1', 'doubles_2v2', 'arena_ffa') then
      raise exception 'INVALID_PLAYLIST';
    end if;
    v_playlist := p_playlist;
    v_max := case v_playlist
      when 'duel_1v1' then 2
      when 'doubles_2v2' then 4
      else least(10, greatest(3, coalesce(p_max_players, 6)))
    end;
    -- Foto do MMR no momento em que a sala nasce: é ela que a revanche e o aviso de disparidade usam.
    select pr.mmr, pr.tier, pr.division into v_mmr, v_tier, v_div
    from public.player_ratings pr
    where pr.user_id = v_uid and pr.playlist = v_playlist and pr.season = 1;
    v_mmr := coalesce(v_mmr, 600);
    v_tier := coalesce(v_tier, 0);
    v_div := coalesce(v_div, 0);
  else
    v_playlist := case when p_playlist = 'casual' then 'casual' else 'private' end;
    v_max := least(10, greatest(2, coalesce(p_max_players, 6)));
  end if;

  loop
    v_code := public.generate_short_code(6);
    -- O código é único na tabela inteira (inclusive partidas já finalizadas).
    exit when not exists (select 1 from public.matches where code = v_code);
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
    code, playlist, is_ranked, region, host_actor_key, status, mode, difficulty, questions_count,
    max_players, listed, theme_candidates, settings
  )
  values (
    v_code,
    v_playlist,
    v_ranked,
    coalesce(p_region, 'SA'),
    p_actor_key,
    'lobby',
    v_mode,
    v_difficulty,
    v_questions,
    v_max,
    case when v_ranked then false else coalesce(p_listed, false) end,
    v_candidates,
    v_settings
  )
  returning id into v_match_id;

  -- "Estou pronto" já vem ligado; cada jogador pode desligar no próprio cartão.
  insert into public.match_players (
    match_id, actor_key, user_id, display_name, avatar_url, title_id, team, ready, mmr_before, tier_before, div_before
  )
  values (v_match_id, p_actor_key, v_uid, p_display_name, p_avatar_url, p_title_id, 0, true, v_mmr, v_tier, v_div);

  return v_match_id;
end;
$$;

grant execute on function public.create_private_room(
  text, text, text, text, text, text, text, integer, jsonb, integer, boolean, text, boolean, jsonb
) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Entrar por código (sala ranqueada exige login e guarda o MMR)
-- ---------------------------------------------------------------------------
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
  v_mmr int := 600;
  v_tier int := 0;
  v_div int := 0;
begin
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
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

  if v_match.is_ranked then
    if v_uid is null then
      raise exception 'AUTH_REQUIRED_FOR_RANKED';
    end if;
    select pr.mmr, pr.tier, pr.division into v_mmr, v_tier, v_div
    from public.player_ratings pr
    where pr.user_id = v_uid and pr.playlist = v_match.playlist and pr.season = 1;
    v_mmr := coalesce(v_mmr, 600);
    v_tier := coalesce(v_tier, 0);
    v_div := coalesce(v_div, 0);
  end if;

  select count(*) into v_count from public.match_players where match_id = v_match.id;
  if v_count >= coalesce(v_match.max_players, 6)
     and not exists (select 1 from public.match_players where match_id = v_match.id and actor_key = p_actor_key) then
    raise exception 'ROOM_FULL';
  end if;

  insert into public.match_players (
    match_id, actor_key, user_id, display_name, avatar_url, title_id, team, ready, mmr_before, tier_before, div_before
  )
  values (
    v_match.id, p_actor_key, v_uid, p_display_name, p_avatar_url, p_title_id, (v_count % 2)::smallint, true, v_mmr, v_tier, v_div
  )
  on conflict (match_id, actor_key) do update set display_name = excluded.display_name;

  return v_match.id;
end;
$$;

grant execute on function public.join_room_by_code(text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Sair da sala (passa o anfitrião adiante; sala vazia some)
-- ---------------------------------------------------------------------------
create or replace function public.leave_room(p_match_id uuid, p_actor_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_left int;
begin
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    return jsonb_build_object('left', false, 'closed', true);
  end if;

  -- Durante a partida sair não apaga ninguém: o placar e o MMR precisam dos participantes.
  if v_match.status not in ('lobby', 'voting', 'finished') then
    return jsonb_build_object('left', false, 'closed', false);
  end if;

  delete from public.match_players where match_id = p_match_id and actor_key = p_actor_key;
  select count(*) into v_left from public.match_players where match_id = p_match_id;

  if v_left = 0 then
    delete from public.matches where id = p_match_id;
    return jsonb_build_object('left', true, 'closed', true);
  end if;

  if v_match.host_actor_key = p_actor_key then
    update public.matches
    set host_actor_key = (
      select actor_key from public.match_players where match_id = p_match_id order by joined_at asc limit 1
    )
    where id = p_match_id;
  end if;

  return jsonb_build_object('left', true, 'closed', false);
end;
$$;

grant execute on function public.leave_room(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6) Pronto / voto de tema: só com a própria chave
-- ---------------------------------------------------------------------------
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
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;

  update public.match_players
  set ready = coalesce(p_ready, false)
  where match_id = p_match_id
    and actor_key = p_actor_key;
end;
$$;

grant execute on function public.set_player_ready(uuid, text, boolean) to anon, authenticated;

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
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;
  if not exists (select 1 from public.match_players where match_id = p_match_id and actor_key = p_actor_key) then
    raise exception 'NOT_IN_MATCH';
  end if;

  update public.matches
  set theme_votes = coalesce(theme_votes, '{}'::jsonb) || jsonb_build_object(p_actor_key, p_choice_index)
  where id = p_match_id and status in ('lobby', 'voting')
  returning theme_votes into v_votes;
  return v_votes;
end;
$$;

grant execute on function public.vote_match_theme(uuid, text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) Revanche: mesma sala, mesmo código, jogadores ressincronizados
-- ---------------------------------------------------------------------------
create or replace function public.rematch_match(
  p_match_id uuid,
  p_actor_key text,
  p_source jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
begin
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;

  if not exists (
    select 1 from public.match_players
    where match_id = p_match_id and actor_key = p_actor_key
  ) then
    raise exception 'NOT_IN_MATCH';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  -- Quem chega depois encontra a sala já reaberta: nada a refazer (idempotente).
  if not found or v_match.status <> 'finished' then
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
      ready = true,
      mmr_after = null,
      tier_after = null,
      div_after = null,
      reward_level_after = null,
      reward_wins_after = null
  where match_id = p_match_id;

  -- Sala ranqueada: o MMR da próxima partida parte do MMR atual de cada um.
  if v_match.is_ranked then
    update public.match_players mp
    set mmr_before = coalesce(pr.mmr, 600),
        tier_before = coalesce(pr.tier, 0),
        div_before = coalesce(pr.division, 0)
    from public.player_ratings pr
    where mp.match_id = p_match_id
      and mp.user_id is not null
      and pr.user_id = mp.user_id
      and pr.playlist = v_match.playlist
      and pr.season = 1;
  end if;

  update public.matches
  set status = 'lobby',
      selected_source = p_source,
      current_round = 0,
      round_started_at = null,
      started_at = null,
      finished_at = null,
      theme_votes = '{}'::jsonb
  where id = p_match_id;
end;
$$;

grant execute on function public.rematch_match(uuid, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8) Anfitrião muda a partida no lobby (agora também os ajustes)
-- ---------------------------------------------------------------------------
drop function if exists public.update_lobby_match(uuid, text, text, text, integer, jsonb);

create or replace function public.update_lobby_match(
  p_match_id uuid,
  p_actor_key text,
  p_mode text,
  p_difficulty text,
  p_questions_count integer,
  p_source jsonb,
  p_settings jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
begin
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;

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
  if p_settings is not null and (jsonb_typeof(p_settings) <> 'object' or pg_column_size(p_settings) > 2048) then
    raise exception 'INVALID_SETTINGS';
  end if;

  update public.matches
  set mode = p_mode,
      difficulty = p_difficulty,
      questions_count = p_questions_count,
      selected_source = p_source,
      settings = coalesce(p_settings, '{}'::jsonb),
      theme_votes = '{}'::jsonb
  where id = p_match_id;

  -- Todos continuam prontos por padrão; quem não quiser desliga no próprio cartão.
  update public.match_players set ready = true where match_id = p_match_id;
end;
$$;

grant execute on function public.update_lobby_match(uuid, text, text, text, integer, jsonb, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 9) Gravar as rodadas: só o anfitrião (ou o servidor). Sala ranqueada só pela Edge Function.
-- ---------------------------------------------------------------------------
drop function if exists public.seed_match_rounds(uuid, jsonb, jsonb);

create or replace function public.seed_match_rounds(
  p_match_id uuid,
  p_selected_source jsonb,
  p_rounds jsonb,
  p_actor_key text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  v_idx int := 0;
  v_match public.matches%rowtype;
  v_server boolean := coalesce(auth.role(), '') = 'service_role';
  v_players int;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;

  if exists (select 1 from public.match_rounds_public where match_id = p_match_id) then
    return;
  end if;

  if not v_server then
    -- Ranqueada: as perguntas vêm do servidor (Edge Function); o cliente não escolhe nem o gabarito.
    if v_match.is_ranked then
      raise exception 'RANKED_SERVER_ONLY';
    end if;
    if not public.actor_key_ok(p_actor_key) or v_match.host_actor_key is distinct from p_actor_key then
      raise exception 'NOT_HOST';
    end if;
  end if;

  if v_match.status not in ('lobby', 'voting') then
    raise exception 'NOT_IN_LOBBY';
  end if;

  if p_rounds is null or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) < 1
     or jsonb_array_length(p_rounds) > 80 then
    raise exception 'INVALID_ROUNDS';
  end if;

  -- Uma sala com um jogador só não começa: o servidor recusa mesmo que o cliente tente.
  select count(*) into v_players from public.match_players where match_id = p_match_id;
  if v_players < 2 then
    raise exception 'NOT_ENOUGH_PLAYERS';
  end if;
  -- Ranqueada: duelo com exatamente 2 e 2v2 com exatamente 4.
  if v_match.is_ranked and (
    (v_match.playlist = 'duel_1v1' and v_players <> 2) or (v_match.playlist = 'doubles_2v2' and v_players <> 4)
  ) then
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
      started_at = now(),
      round_started_at = now()
  where id = p_match_id;
end;
$$;

grant execute on function public.seed_match_rounds(uuid, jsonb, jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 10) Avançar de rodada: um passo por vez e só depois da rodada atual acabar
-- ---------------------------------------------------------------------------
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
  v_match public.matches%rowtype;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found or v_match.status <> 'playing' then
    return v_now;
  end if;

  if p_next_round >= v_match.questions_count then
    return coalesce(v_match.round_started_at, v_now);
  end if;

  -- Pular rodadas não vale; repetir a mesma chamada (outro jogador) também não muda nada.
  if p_next_round = v_match.current_round + 1 and public.round_is_over(p_match_id, v_match.current_round) then
    update public.matches
    set current_round = p_next_round,
        round_started_at = v_now
    where id = p_match_id;
    return v_now;
  end if;

  return coalesce(v_match.round_started_at, v_now);
end;
$$;

grant execute on function public.advance_match_round(uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 11) Resposta: pontos só pelo tempo, dificuldade e modo (sem multiplicador de sequência)
-- ---------------------------------------------------------------------------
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
  v_streak int;
  v_ratio numeric;
  v_difficulty_factor numeric;
  v_points int := 0;
  v_total_players int;
  v_answered_players int;
begin
  if not public.actor_key_ok(p_actor_key) then
    raise exception 'ACTOR_KEY_MISMATCH';
  end if;

  select * into v_match from public.matches where id = p_match_id;
  if not found or v_match.status <> 'playing' then
    raise exception 'INVALID_MATCH_OR_PLAYER';
  end if;

  select * into v_player from public.match_players where match_id = p_match_id and actor_key = p_actor_key;
  if not found then
    raise exception 'INVALID_MATCH_OR_PLAYER';
  end if;

  -- Só a rodada em andamento (ou uma anterior) aceita resposta; rodada futura não.
  if p_round_index is null or p_round_index < 0 or p_round_index > v_match.current_round then
    raise exception 'ROUND_NOT_FOUND';
  end if;

  select * into v_pub from public.match_rounds_public where match_id = p_match_id and round_index = p_round_index;
  if not found then
    raise exception 'ROUND_NOT_FOUND';
  end if;
  select * into v_sec from public.match_rounds_secret where match_id = p_match_id and round_index = p_round_index;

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
    -- A sequência de acertos é só estatística (conquistas): nao multiplica a pontuacao.
    v_streak := v_player.combo + 1;
    v_ratio := greatest(0, (v_pub.limit_ms - v_effective_ms)::numeric / greatest(1, v_pub.limit_ms));
    v_difficulty_factor := case v_match.difficulty when 'easy' then 0.8 when 'hard' then 1.4 else 1.0 end;
    -- Mesma curva do modo solo: 100 a 300 pontos pela velocidade, vezes a dificuldade.
    v_points := round((100 + 200 * power(v_ratio, 1.6)) * v_difficulty_factor)::int;
  else
    v_streak := 0;
    v_points := 0;
  end if;

  insert into public.match_answers (
    match_id, round_index, actor_key, answer, correct, points, multiplier, elapsed_ms
  )
  values (
    p_match_id, p_round_index, p_actor_key, p_answer, v_correct, v_points, 1.0, v_effective_ms
  );

  update public.match_players
  set score = score + v_points,
      combo = v_streak,
      best_combo = greatest(best_combo, v_streak),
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
    'multiplier', 1,
    'elapsedMs', v_effective_ms,
    'allAnswered', v_answered_players >= v_total_players
  );
end;
$$;

grant execute on function public.submit_round_answer(uuid, integer, text, text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 12) Revelar a rodada: só depois que ela acabou
-- ---------------------------------------------------------------------------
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

  if not public.round_is_over(p_match_id, p_round_index) then
    raise exception 'ROUND_IN_PROGRESS';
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

grant execute on function public.reveal_round(uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 13) Finalizar: só quando a partida realmente terminou (idempotente depois disso)
-- ---------------------------------------------------------------------------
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
  v_marathon_s int;
  v_over boolean := false;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;

  if v_match.status <> 'finished' then
    if v_match.status <> 'playing' then
      raise exception 'MATCH_NOT_FINISHABLE';
    end if;

    -- Última rodada concluída...
    if v_match.current_round >= v_match.questions_count - 1
       and public.round_is_over(p_match_id, v_match.current_round) then
      v_over := true;
    end if;
    -- ...ou o relógio total da maratona acabou.
    if not v_over and v_match.mode = 'marathon' then
      v_marathon_s := least(300, greatest(30, coalesce((v_match.settings->>'marathonSeconds')::int, 90)));
      v_over := now() >= coalesce(v_match.started_at, v_match.created_at) + (v_marathon_s - 2) * interval '1 second';
    end if;
    if not v_over then
      raise exception 'MATCH_NOT_FINISHABLE';
    end if;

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

grant execute on function public.finish_online_match(uuid) to anon, authenticated;
