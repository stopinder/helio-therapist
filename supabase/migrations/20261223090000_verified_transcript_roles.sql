create table public.transcript_role_confirmations (
 transcript_id uuid primary key references public.zoom_transcripts(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 client_id uuid not null references public.clients(id) on delete cascade,
 session_ref text not null, source_version uuid not null,
 roles jsonb not null, revision uuid not null default gen_random_uuid(),
 confirmed_at timestamptz not null default now()
);
create index transcript_role_scope on public.transcript_role_confirmations(owner_id,client_id);
alter table public.transcript_role_confirmations enable row level security;
revoke all on public.transcript_role_confirmations from public,anon,authenticated;

create function public.invalidate_transcript_roles() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.source_version is distinct from new.source_version or old.client_id is distinct from new.client_id
    or old.session_ref is distinct from new.session_ref or old.therapist_user_id is distinct from new.therapist_user_id
    or new.deleted_at is not null or old.original_transcript is distinct from new.original_transcript or old.structured_transcript is distinct from new.structured_transcript then
    delete from public.transcript_role_confirmations where transcript_id=old.id;
  end if;
  return new;
end $$;
revoke all on function public.invalidate_transcript_roles() from public,anon,authenticated;
create trigger clear_changed_transcript_roles after update on public.zoom_transcripts
 for each row execute function public.invalidate_transcript_roles();

-- Internal resolver. Only the authenticated wrapper below is exposed to the app.
create function public.resolve_transcript_roles_internal(p_owner uuid,p_ids uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
with src as materialized (
 select z.id,z.client_id,z.session_ref,z.source_version,z.original_transcript,case when z.source='zoom_my_notes' then z.structured_transcript end structured_transcript,
 p.full_name,c.display_name,c.preferred_name,f.roles,f.revision,d.speaker_identities legacy,
 (select nullif(i.provider_user_id,'') from public.integrations i where i.user_id=p_owner and i.provider='zoom' limit 1) zoom_id
 from public.zoom_transcripts z
 join public.clients c on c.id=z.client_id and c.user_id=p_owner
 join public.sessions s on s.id::text=z.session_ref and s.client_id=c.id and s.user_id=p_owner
 left join public.profiles p on p.id=p_owner
 left join public.transcript_role_confirmations f on f.transcript_id=z.id and f.owner_id=p_owner
   and f.source_version=z.source_version and f.client_id=c.id and f.session_ref=z.session_ref
 left join public.session_capture_drafts d on d.transcript_id=z.id and d.client_id=c.id and d.user_id=p_owner
   and d.session_id=s.id and d.status='reviewed'
 where z.therapist_user_id=p_owner and z.id=any(p_ids) and z.deleted_at is null
 and coalesce(z.source_review->>'state','') not in ('needs_review','separated')
), labels as (
 select s.id,btrim(m[1]) label,count(*) entries,min(ord) first_line
 from src s cross join lateral regexp_matches(replace(s.original_transcript,E'\\n[',E'\n['),
 '^[ \t]*(?:\[[0-9:.]+\][ \t]*)?([^:\r\n]{1,80}):[ \t]*\S','gn') with ordinality as x(m,ord)
 where btrim(m[1])<>'' group by s.id,btrim(m[1])
), stable as (
 select s.id,trim(j->>'display_name') label,min(j->>'zoom_user_id') zid
 from src s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.structured_transcript->'speakers')='array' then s.structured_transcript->'speakers' else '[]' end) j
 group by s.id,trim(j->>'display_name')
 having count(*)=1 and min(j->>'zoom_user_id') ~ '^[A-Za-z0-9_-]{16,64}$'
), prior as (
 select f.client_id,j->>'zoom_user_id' zid,min(f.roles->>trim(j->>'display_name')) role
 from public.transcript_role_confirmations f join public.zoom_transcripts z on z.id=f.transcript_id
 and z.client_id=f.client_id and z.source_version=f.source_version and z.therapist_user_id=f.owner_id
 cross join lateral jsonb_array_elements(case when jsonb_typeof(z.structured_transcript->'speakers')='array' then z.structured_transcript->'speakers' else '[]' end) j
 where f.owner_id=p_owner and f.client_id in (select client_id from src) and z.deleted_at is null
 and coalesce(z.source_review->>'state','') not in ('needs_review','separated')
 and z.source='zoom_my_notes' and j->>'zoom_user_id' in (select zid from stable)
 group by f.client_id,j->>'zoom_user_id'
 having count(distinct f.roles->>trim(j->>'display_name'))=1
), matches as (
 select s.id,l.label,l.entries,l.first_line,
 case when s.roles->>l.label in ('Client','Therapist','Exclude') then s.roles->>l.label
 when s.legacy->>l.label in ('Client','Therapist') then s.legacy->>l.label
 when s.legacy->>l.label='Other participant' then 'Exclude'
 when l.label ~* '^(therapist|clinician|counsellor|counselor|psychotherapist)$' then 'Therapist'
 when l.label ~* '^(client|patient)$' then 'Client'
 when st.zid=s.zoom_id and pr.role is distinct from 'Client' then 'Therapist'
 when pr.role='Client' and st.zid is distinct from s.zoom_id then 'Client'
 when pr.role='Therapist' and s.zoom_id is null then 'Therapist' end verified,
 case when l.label !~* '^(speaker|participant|unknown|[0-9])' then
 case when lower(l.label)=lower(trim(s.full_name)) and lower(l.label) not in (lower(s.display_name),lower(coalesce(s.preferred_name,''))) then 'Therapist'
 when lower(l.label) in (lower(s.display_name),lower(s.preferred_name)) and lower(l.label)<>lower(coalesce(s.full_name,'')) then 'Client' end end suggestion
 from labels l join src s using(id) left join stable st using(id,label)
 left join prior pr on pr.client_id=s.client_id and pr.zid=st.zid
)
select coalesce(jsonb_object_agg(s.id,jsonb_build_object('version',s.source_version,'revision',s.revision,'session',s.session_ref,
 'speakers',coalesce((select jsonb_agg(jsonb_build_object('label',label,'count',entries,'verified',verified,'suggestion',suggestion) order by first_line) from matches where id=s.id),'[]'::jsonb))),'{}'::jsonb) from src s
$$;
revoke all on function public.resolve_transcript_roles_internal(uuid,uuid[]) from public,anon,authenticated;

create function public.resolve_transcript_roles(p_ids uuid[],p_owner uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if auth.role()='service_role' then uid:=p_owner; end if;
 if uid is null or (p_owner is not null and p_owner<>uid) or cardinality(p_ids)>500 then raise exception 'Invalid scope'; end if;
 return public.resolve_transcript_roles_internal(uid,p_ids);
end $$;
revoke all on function public.resolve_transcript_roles(uuid[],uuid) from public,anon;
grant execute on function public.resolve_transcript_roles(uuid[],uuid) to authenticated,service_role;

create function public.confirm_transcript_roles(p_id uuid,p_version uuid,p_revision uuid,p_session text,p_roles jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cid uuid; snapshot jsonb; rev uuid;
begin
 select client_id into cid from public.zoom_transcripts where id=p_id and therapist_user_id=uid
 and session_ref=p_session and source_version=p_version and deleted_at is null for update;
 if cid is null then raise exception 'Source changed'; end if;
 snapshot:=public.resolve_transcript_roles_internal(uid,array[p_id])->p_id::text;
 if snapshot is null or (snapshot->>'revision')::uuid is distinct from p_revision then raise exception 'Reload speaker review'; end if;
 if p_roles is null or jsonb_typeof(p_roles)<>'object' or jsonb_array_length(snapshot->'speakers') not between 1 and 30
 or (select count(*) from jsonb_object_keys(p_roles))<>jsonb_array_length(snapshot->'speakers')
 or exists(select 1 from jsonb_array_elements(snapshot->'speakers') j where coalesce(p_roles->>(j->>'label'),'') not in ('Client','Therapist','Exclude'))
 then raise exception 'Invalid speaker choices'; end if;
 insert into public.transcript_role_confirmations(transcript_id,owner_id,client_id,session_ref,source_version,roles)
 values(p_id,uid,cid,p_session,p_version,p_roles)
 on conflict(transcript_id) do update set roles=excluded.roles,revision=gen_random_uuid(),confirmed_at=now()
 returning revision into rev;
 return rev;
end $$;
revoke all on function public.confirm_transcript_roles(uuid,uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.confirm_transcript_roles(uuid,uuid,uuid,text,jsonb) to authenticated;