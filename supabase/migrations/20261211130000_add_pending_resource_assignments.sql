alter table public.client_request_items
  drop constraint if exists client_resource_assignments_status_check,
  add constraint client_request_items_status_check
    check (status in ('assigned','sent','opened','in_progress','completed','awaiting_review','reviewed','cancelled'));

create or replace function public.create_client_request_with_items(
  p_user_id uuid,
  p_client_id uuid,
  p_resource_version_ids uuid[],
  p_token_hashes text[],
  p_instruction text,
  p_due_at timestamptz,
  p_idempotency_key text,
  p_expires_at timestamptz,
  p_assign_only boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_request public.client_requests%rowtype;
  existing_request public.client_requests%rowtype;
  assignment_json jsonb;
  eligible_count integer;
begin
  if cardinality(p_resource_version_ids) = 0
    or cardinality(p_resource_version_ids) <> cardinality(p_token_hashes) then
    raise exception 'A matching resource and token list is required' using errcode = '22023';
  end if;

  perform 1
  from public.clients
  where id = p_client_id
    and user_id = p_user_id;
  if not found then
    raise exception 'Client not found' using errcode = 'P0002';
  end if;

  if nullif(p_idempotency_key, '') is not null then
    select *
    into existing_request
    from public.client_requests
    where user_id = p_user_id
      and idempotency_key = p_idempotency_key;

    if found then
      select coalesce(
        jsonb_agg(to_jsonb(item) order by array_position(p_resource_version_ids, item.resource_version_id)),
        '[]'::jsonb
      )
      into assignment_json
      from public.client_request_items item
      where item.client_request_id = existing_request.id;

      return jsonb_build_object(
        'request', to_jsonb(existing_request),
        'assignments', assignment_json,
        'duplicate', true
      );
    end if;
  end if;

  select count(*)
  into eligible_count
  from public.resource_versions version
  join public.resource_library_items resource on resource.id = version.resource_id
  where version.id = any(p_resource_version_ids)
    and version.user_id = p_user_id
    and resource.user_id = p_user_id
    and resource.audience <> 'therapist';

  if eligible_count <> cardinality(p_resource_version_ids) then
    raise exception 'One or more resources could not be sent' using errcode = '22023';
  end if;

  insert into public.client_requests (
    user_id,
    client_id,
    therapist_instruction,
    due_at,
    delivery_channel,
    idempotency_key
  )
  values (
    p_user_id,
    p_client_id,
    coalesce(p_instruction, ''),
    p_due_at,
    'copy_link',
    nullif(p_idempotency_key, '')
  )
  returning * into created_request;

  insert into public.client_request_items (
    user_id,
    client_id,
    client_request_id,
    resource_version_id,
    sent_snapshot,
    client_access_token_hash,
    client_access_expires_at,
    status
  )
  select
    p_user_id,
    p_client_id,
    created_request.id,
    version.id,
    jsonb_build_object(
      'title', version.client_title,
      'description', version.client_description,
      'completionMode', version.completion_mode,
      'resourceVersionId', version.id
    ),
    input.token_hash,
    p_expires_at,
    case when p_assign_only then 'assigned' else 'sent' end
  from unnest(p_resource_version_ids, p_token_hashes)
    with ordinality as input(version_id, token_hash, ordinal)
  join public.resource_versions version on version.id = input.version_id
  order by input.ordinal;

  select coalesce(
    jsonb_agg(to_jsonb(item) order by array_position(p_resource_version_ids, item.resource_version_id)),
    '[]'::jsonb
  )
  into assignment_json
  from public.client_request_items item
  where item.client_request_id = created_request.id;

  return jsonb_build_object(
    'request', to_jsonb(created_request),
    'assignments', assignment_json,
    'duplicate', false
  );
end;
$$;

revoke all on function public.create_client_request_with_items(
  uuid, uuid, uuid[], text[], text, timestamptz, text, timestamptz, boolean
) from public, anon, authenticated;
grant execute on function public.create_client_request_with_items(
  uuid, uuid, uuid[], text[], text, timestamptz, text, timestamptz, boolean
) to service_role;
