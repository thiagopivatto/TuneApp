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
