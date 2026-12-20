alter table private.free_ai_monthly_usage
  drop constraint free_ai_monthly_usage_used_check,
  add constraint free_ai_monthly_usage_used_check check (used between 0 and 20);

CREATE OR REPLACE FUNCTION public.reserve_free_ai_action(p_user_id uuid, p_feature text, p_request_chars integer DEFAULT 0, p_max_output_tokens integer DEFAULT 0)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_created_at timestamptz;
  v_standard boolean := p_feature = 'client.standard_summary';
  v_used integer := 0;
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
       'client.standard_summary',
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
    if v_standard then return null; end if;
    update private.professional_passes set ai_used=ai_used+1
      where user_id=p_user_id and ai_used < 60;
    if not found then
      raise exception 'PASS_AI_LIMIT' using errcode = 'P0001';
    end if;
    return null;
  end if;

  -- Fail before reserving: bound prompt and response sizes for low-cost Free AI.
  if p_request_chars is null or p_max_output_tokens is null
     or p_request_chars < 1 or p_request_chars > (case when v_standard then 120000 else 12000 end)
     or p_max_output_tokens < 1 or p_max_output_tokens > (case when v_standard then 4000 else 1000 end) then
    raise exception 'FREE_AI_INPUT_TOO_LARGE' using errcode = 'P0001';
  end if;

  -- Zero signals a standard Free summary, still subject to the shared safety cap.
  if not v_standard then
    -- One atomic upsert serializes competing requests for the same account/month.
    insert into private.free_ai_monthly_usage (user_id, period_start, used)
    values (p_user_id, v_period_start, 1)
    on conflict (user_id, period_start)
    do update set used = private.free_ai_monthly_usage.used + 1
    where private.free_ai_monthly_usage.used < 20
    returning used into v_used;

    if v_used is null then
      raise exception 'FREE_AI_MONTHLY_LIMIT' using errcode = 'P0001';
    end if;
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
$function$;
