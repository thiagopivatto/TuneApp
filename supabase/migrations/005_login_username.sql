-- Entrar pelo apelido: devolve o e-mail da conta para signInWithPassword.
-- A tela não mostra esse e-mail. Vale depois de rodar este SQL no Supabase.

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
