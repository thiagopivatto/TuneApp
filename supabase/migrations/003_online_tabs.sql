-- Colunas e funcoes das tres abas para bancos que ja tinham o 001.
alter table public.matches add column if not exists max_players integer not null default 6;
alter table public.matches add column if not exists listed boolean not null default false;
alter table public.matchmaking_queue add column if not exists mode text not null default 'classic';
drop function if exists public.create_private_room(text, text, text, text, text, text, text, int, jsonb);
drop function if exists public.find_or_enqueue_match(text, text, text, text, text, text[], jsonb);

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

-- Colocacao da maratona: quem acerta mais.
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
