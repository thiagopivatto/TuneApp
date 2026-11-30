-- Lobby ao vivo: a sala só começa com 2 jogadores e o anfitrião muda a partida sem perder o código nem os participantes.
-- Rode depois da 007. É seguro rodar de novo (create or replace).

-- 1) Sala com um jogador não começa: recusa também no servidor.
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

  -- Uma sala com um jogador só não começa: o servidor recusa mesmo que o cliente tente.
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

-- 2) Só o anfitrião muda modo, dificuldade, questões e tipo de música enquanto a sala está no lobby.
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
