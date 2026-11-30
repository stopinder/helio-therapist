create table public.client_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  received_on date not null,
  body text not null check (length(trim(body)) > 0 and length(body) <= 40000),
  preview text generated always as (left(body, 100)) stored,
  revision integer not null default 1,
  private_note text not null default '' check (length(private_note) <= 20000)
);
create index client_messages_directory on public.client_messages (client_id, received_on desc, id);
alter table public.client_messages enable row level security;
revoke all on public.client_messages from public, anon, authenticated;
grant select, insert (id, client_id, session_id, received_on, body, private_note), update (private_note, session_id, revision) on public.client_messages to authenticated;
grant select on public.client_messages to service_role;
create policy own_messages on public.client_messages for all to authenticated
using (user_id = (select auth.uid()) and exists (
  select 1 from public.clients c where c.id = client_messages.client_id and c.user_id = (select auth.uid())
))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.clients c where c.id = client_messages.client_id and c.user_id = (select auth.uid())
) and (session_id is null or exists (
  select 1 from public.sessions s where s.id = client_messages.session_id and s.client_id = client_messages.client_id and s.user_id = (select auth.uid())
)));
