-- Votos de revanche persistidos na tela de resultados.
-- Reaproveita matches.theme_votes com índices reservados:
--   100 = quer revanche, 101 = não quer / retirou o voto.
-- Índices de candidatos de tema continuam pequenos (0..n), sem colisão.
-- rematch_match já limpa theme_votes ao reabrir a sala, então o voto não
-- vaza para a partida seguinte.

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
  where id = p_match_id
    and (
      status in ('lobby', 'voting')
      or (status = 'finished' and p_choice_index in (100, 101))
    )
  returning theme_votes into v_votes;
  return v_votes;
end;
$$;

grant execute on function public.vote_match_theme(uuid, text, integer) to anon, authenticated;
