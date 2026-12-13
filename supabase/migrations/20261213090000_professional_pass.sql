-- A single opt-in pass per verified Free account, independent of Stripe billing.
create table private.professional_passes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ai_used integer not null default 0 check (ai_used between 0 and 60)
);
alter table private.professional_passes enable row level security;
revoke all on private.professional_passes from public, anon, authenticated;

create function private.pass_active(owner_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from private.professional_passes
    where user_id=owner_id and started_at + interval '336 hours' > now())
    and not exists (select from public.therapist_subscriptions where therapist_id=owner_id);
$$;
revoke all on function private.pass_active(uuid) from public, anon, authenticated;

create function public.professional_pass(p_user_id uuid, p_start boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  eligible boolean;
  pass private.professional_passes%rowtype;
begin
  select exists (select from auth.users u where u.id=p_user_id
    and u.email_confirmed_at is not null and u.deleted_at is null
    and u.created_at >= timestamptz '2026-09-25T00:00:00Z')
    and not exists (select from public.therapist_subscriptions where therapist_id=p_user_id)
    into eligible;
  if eligible and p_start then
    insert into private.professional_passes(user_id) values(p_user_id)
      on conflict (user_id) do nothing;
  end if;
  select * into pass from private.professional_passes where user_id=p_user_id;
  return jsonb_build_object(
    'available', eligible and pass.user_id is null,
    'active', eligible and private.pass_active(p_user_id),
    'endsAt', pass.started_at + interval '336 hours',
    'remaining', 60 - pass.ai_used);
end;
$$;
revoke all on function public.professional_pass(uuid,boolean) from public, anon, authenticated;
grant execute on function public.professional_pass(uuid,boolean) to service_role;

create or replace function private.enforce_free_active_client_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_created_at timestamptz;
  active_client_count integer;
begin
  if new.archived then
    return new;
  end if;

  -- Internally marked synthetic clients never consume the commercial quota.
  if exists (
    select 1
    from private.sample_clients as sample
    where sample.client_id = new.id
      and sample.user_id = new.user_id
  ) then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.archived = false and old.user_id = new.user_id then
      return new;
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 20261020)
  );

  select u.created_at into account_created_at
    from auth.users as u where u.id = new.user_id;
  if account_created_at is null then
    raise exception 'The client owner does not exist.' using errcode = '23503';
  end if;

  if private.pass_active(new.user_id) or account_created_at < timestamptz '2026-09-25T00:00:00Z' then
    return new;
  end if;

  if exists (
    select 1 from public.therapist_subscriptions as sub
     where sub.therapist_id = new.user_id
       and sub.status in ('active', 'trialing')
  ) then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    select count(*) into active_client_count
      from public.clients as c
     where c.user_id = new.user_id
       and c.archived = false
       and c.id <> old.id
       and not exists (
         select 1 from private.sample_clients as sample
         where sample.client_id = c.id and sample.user_id = c.user_id
       );
  else
    select count(*) into active_client_count
      from public.clients as c
     where c.user_id = new.user_id
       and c.archived = false
       and not exists (
         select 1 from private.sample_clients as sample
         where sample.client_id = c.id and sample.user_id = c.user_id
       );
  end if;

  if active_client_count >= 5 then
    raise exception 'Your Free plan includes up to 5 active clients. Archive an active client or upgrade to add another.'
      using errcode = '23514', constraint = 'free_active_client_limit';
  end if;
  return new;
end;
$$;

create or replace function public.reserve_free_ai_action(
  p_user_id uuid,
  p_feature text,
  p_request_chars integer default 0,
  p_max_output_tokens integer default 0
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_created_at timestamptz;
  v_used integer;
  v_global_used integer;
  v_period_start date := date_trunc('month', now() at time zone 'UTC')::date;
begin
  if p_user_id is null or p_feature is null or
     p_feature not in (
       'reflection.analysis',
       'reflection.rephrase',
       'reflection.growth_longitudinal_summary',
       'reflection.therapeutic_stance_report',
       'reflection.supervision_summary',
       'transcript.clinical_summary',
       'transcript.draft_clinical_note',
       'transcript.cbt_care_suggestions',
       'care.suggestions',
       'client.session_summary',
       'audio.transcription',
       'ask_helios.research'
     ) then
    raise exception 'AI_FEATURE_NOT_ALLOWED' using errcode = '22023';
  end if;

  -- Dictation is now free and unmetered for all users.
  if p_feature = 'audio.transcription' then
    return null;
  end if;

  select created_at into v_created_at from auth.users where id = p_user_id;
  if v_created_at is null then
    raise exception 'AI_ACCOUNT_NOT_FOUND' using errcode = '23503';
  end if;

  -- Existing accounts, active subscribers and historical trials retain access.
  if v_created_at < timestamptz '2026-09-25T00:00:00Z'
     or exists (
       select 1 from public.therapist_subscriptions s
       where s.therapist_id = p_user_id
         and s.status in ('active', 'trialing')
     ) then
    return null;
  end if;

  if private.pass_active(p_user_id) then
    update private.professional_passes set ai_used=ai_used+1
      where user_id=p_user_id and ai_used < 60;
    if not found then
      raise exception 'PASS_AI_LIMIT' using errcode = 'P0001';
    end if;
    return null;
  end if;

  -- Fail before reserving: bound prompt and response sizes for low-cost Free AI.
  if p_request_chars is null or p_max_output_tokens is null
     or p_request_chars < 1 or p_request_chars > 12000
     or p_max_output_tokens < 1 or p_max_output_tokens > 1000 then
    raise exception 'FREE_AI_INPUT_TOO_LARGE' using errcode = 'P0001';
  end if;

  -- One atomic upsert serializes competing requests for the same account/month.
  insert into private.free_ai_monthly_usage (user_id, period_start, used)
  values (p_user_id, v_period_start, 1)
  on conflict (user_id, period_start)
  do update set used = private.free_ai_monthly_usage.used + 1
  where private.free_ai_monthly_usage.used < 5
  returning used into v_used;

  if v_used is null then
    raise exception 'FREE_AI_MONTHLY_LIMIT' using errcode = 'P0001';
  end if;

  -- Global cap: the same transaction rolls back the user's reservation
  -- if the whole Free pool reaches the configured circuit-breaker.
  insert into private.free_ai_global_monthly_usage (period_start, used)
  values (v_period_start, 1)
  on conflict (period_start)
  do update set used = private.free_ai_global_monthly_usage.used + 1
  where private.free_ai_global_monthly_usage.used < 500
  returning used into v_global_used;
  if v_global_used is null then
    raise exception 'FREE_AI_GLOBAL_LIMIT' using errcode = 'P0001';
  end if;

  return v_used;
end;
$$;

create or replace function private.reserve_dictation_usage(
  p_user_id uuid,
  p_duration_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg private.dictation_budget_config%rowtype;
  v_now timestamptz := now();
  v_period_start date := date_trunc('month', v_now at time zone 'UTC')::date;
  v_previous_period_start date := (date_trunc('month', v_now at time zone 'UTC') - interval '1 month')::date;
  v_is_professional boolean := false;
  v_plan text;
  v_user_limit integer;
  v_user_used integer;
  v_recent_requests integer;
  v_previous_gross_pence bigint := 0;
  v_previous_net_pence bigint := 0;
  v_budget_pence integer := 0;
  v_global_limit integer := 0;
  v_global_used integer := null;
  v_window interval;
begin
  select * into v_cfg
  from private.dictation_budget_config
  where id = 1;

  if not found then
    raise exception 'DICTATION_BUDGET_UNAVAILABLE' using errcode = 'P0001';
  end if;

  if p_user_id is null or p_duration_seconds is null or p_duration_seconds <= 0 then
    raise exception 'INVALID_DICTATION_DURATION' using errcode = '22023';
  end if;

  if p_duration_seconds > v_cfg.max_recording_seconds then
    raise exception 'DICTATION_DURATION_EXCEEDED' using errcode = 'P0001';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'DICTATION_ACCOUNT_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select exists (
    select 1
    from public.therapist_subscriptions s
    where s.therapist_id = p_user_id
      and s.status in ('active','trialing')
  ) or private.pass_active(p_user_id) into v_is_professional;

  v_plan := case when v_is_professional then 'professional' else 'free' end;
  v_user_limit := case when v_is_professional
    then v_cfg.professional_monthly_seconds
    else v_cfg.free_monthly_seconds
  end;

  v_window := make_interval(secs => v_cfg.rate_limit_window_seconds);

  delete from private.dictation_requests
  where user_id = p_user_id
    and created_at < v_now - v_window;

  select count(*) into v_recent_requests
  from private.dictation_requests
  where user_id = p_user_id
    and created_at >= v_now - v_window;

  if v_recent_requests >= v_cfg.rate_limit_count then
    raise exception 'DICTATION_RATE_LIMIT_EXCEEDED' using errcode = 'P0001';
  end if;

  insert into private.dictation_monthly_usage as u (
    user_id, period_start, seconds_used, last_plan, updated_at
  )
  values (p_user_id, v_period_start, p_duration_seconds, v_plan, v_now)
  on conflict (user_id, period_start)
  do update set
    seconds_used = u.seconds_used + excluded.seconds_used,
    last_plan = excluded.last_plan,
    updated_at = excluded.updated_at
  where u.seconds_used + excluded.seconds_used <= v_user_limit
  returning seconds_used into v_user_used;

  if v_user_used is null then
    if v_is_professional then
      raise exception 'DICTATION_PROFESSIONAL_MONTHLY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;
    raise exception 'DICTATION_FREE_MONTHLY_LIMIT_EXCEEDED' using errcode = 'P0001';
  end if;

  if not v_is_professional then
    select coalesce(sum(amount_paid_minor),0)::bigint
      into v_previous_gross_pence
    from private.billing_revenue_events
    where currency = 'gbp'
      and paid_at >= v_previous_period_start::timestamptz
      and paid_at < v_period_start::timestamptz;

    v_previous_net_pence := floor(v_previous_gross_pence * v_cfg.previous_month_net_factor)::bigint;
    v_budget_pence := v_cfg.base_free_budget_gbp_pence
      + floor(v_previous_net_pence * v_cfg.previous_month_revenue_share)::integer;

    v_global_limit := floor(
      ((v_budget_pence::numeric / 100) / v_cfg.guard_cost_gbp_per_minute) * 60
    )::integer;

    if v_global_limit < p_duration_seconds then
      raise exception 'DICTATION_FREE_GLOBAL_LIMIT' using errcode = 'P0001';
    end if;

    insert into private.dictation_global_monthly_usage as g (
      period_start,
      free_seconds_used,
      free_seconds_limit,
      budget_gbp_pence,
      updated_at
    )
    values (
      v_period_start,
      p_duration_seconds,
      v_global_limit,
      v_budget_pence,
      v_now
    )
    on conflict (period_start)
    do update set
      free_seconds_used = g.free_seconds_used + excluded.free_seconds_used,
      free_seconds_limit = excluded.free_seconds_limit,
      budget_gbp_pence = excluded.budget_gbp_pence,
      updated_at = excluded.updated_at
    where g.free_seconds_used + excluded.free_seconds_used <= excluded.free_seconds_limit
    returning free_seconds_used into v_global_used;

    if v_global_used is null then
      raise exception 'DICTATION_FREE_GLOBAL_LIMIT' using errcode = 'P0001';
    end if;
  end if;

  insert into private.dictation_requests (user_id, created_at)
  values (p_user_id, v_now);

  return jsonb_build_object(
    'plan', v_plan,
    'periodStart', v_period_start,
    'secondsUsed', v_user_used,
    'secondsLimit', v_user_limit,
    'secondsRemaining', greatest(0, v_user_limit - v_user_used),
    'freePoolSecondsUsed', v_global_used,
    'freePoolSecondsLimit', case when v_is_professional then null else v_global_limit end,
    'freePoolBudgetGbpPence', case when v_is_professional then null else v_budget_pence end
  );
end;
$$;
