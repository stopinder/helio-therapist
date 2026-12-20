-- First-party milestones only. No clinical text, client identifiers or browsing history.
create table private.therapist_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade,
  finished_at timestamptz,
  explored_at timestamptz
);
alter table private.therapist_onboarding enable row level security;
revoke all on private.therapist_onboarding from public, anon, authenticated;
-- Existing accounts bypass the welcome screen, including empty workspaces.
insert into private.therapist_onboarding(user_id,finished_at)
  select id,now() from auth.users;

create function public.therapist_onboarding(p_action text default 'status')
returns jsonb language plpgsql security definer set search_path = '' as $body$
declare
  owner_id uuid := auth.uid();
  samples uuid[];
  welcome boolean;
begin
  if owner_id is null or p_action is null or p_action not in ('status','finish','explore') then
    raise exception 'Invalid onboarding request';
  end if;
  select coalesce(array_agg(client_id),'{}'::uuid[]) into samples
    from private.sample_clients where user_id=owner_id;
  if p_action='finish' or (p_action='explore' and cardinality(samples)>0) then
    insert into private.therapist_onboarding(user_id,finished_at,explored_at)
    values(owner_id,now(),case when p_action='explore' then now() end)
    on conflict(user_id) do update set
      finished_at=coalesce(therapist_onboarding.finished_at,excluded.finished_at),
      explored_at=coalesce(therapist_onboarding.explored_at,excluded.explored_at);
  end if;
  select not exists(select from private.therapist_onboarding where user_id=owner_id)
    and not exists(select from public.clients where user_id=owner_id)
    into welcome;
  return jsonb_build_object('welcome',welcome,'samples',samples);
end $body$;
revoke all on function public.therapist_onboarding(text) from public,anon;
grant execute on function public.therapist_onboarding(text) to authenticated;

-- Only full Supabase Auth schemas supply confirmation and soft-deletion dates.
-- The onboarding RPC also works with minimal Auth installations.
do $report$
begin
if (select count(*) from information_schema.columns where table_schema='auth'
    and table_name='users' and column_name in ('created_at','email_confirmed_at','deleted_at')) = 3 then
create view private.onboarding_totals as
select (u.created_at at time zone 'UTC')::date signup_day,
  count(*) registrations,
  count(u.email_confirmed_at) confirmed,
  count(o.explored_at) sample_explorers,
  count(*) filter(where exists(
    select from public.clients c where c.user_id=u.id and not exists(
      select from private.sample_clients sc where sc.client_id=c.id and sc.user_id=u.id
    )
  )) first_real_client
from auth.users u left join private.therapist_onboarding o on o.user_id=u.id
where u.deleted_at is null group by 1;
revoke all on private.onboarding_totals from public,anon,authenticated;
end if;
end $report$;
