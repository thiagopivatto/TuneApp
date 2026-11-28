-- Visitante (chave anon, sem login) cria sala casual, entra com amigos e marca pronto.
-- match_players so tem policy de leitura, entao o pronto passa por esta funcao.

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
