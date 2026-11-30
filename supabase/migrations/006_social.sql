-- Mensagens, reações, convites persistentes e revanche na mesma sala.
-- Vale no site depois de rodar este SQL no Supabase.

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
