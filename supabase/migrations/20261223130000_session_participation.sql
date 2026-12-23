-- Session composition is independent of speaker identity and of clinical notes.
create table public.session_participation (
 session_id uuid primary key references public.sessions(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 client_id uuid not null references public.clients(id) on delete cascade,
 kind text not null check (kind in ('individual','couples','group'))
);
alter table public.session_participation enable row level security;
revoke all on public.session_participation from public,anon,authenticated;

create function public.set_session_participation(p_id uuid,p_version uuid,p_session text,p_kind text,p_previous text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); target uuid; cid uuid;
begin
 select s.id,s.client_id into target,cid from public.zoom_transcripts z
 join public.sessions s on s.id::text=z.session_ref and s.user_id=uid and s.client_id=z.client_id
 join public.clients c on c.id=s.client_id and c.user_id=uid
 where z.id=p_id and z.therapist_user_id=uid and z.source_version=p_version
 and z.session_ref=p_session and z.deleted_at is null
 and coalesce(z.source_review->>'state','') not in ('needs_review','separated')
 for update of s;
 if target is null or (select kind from public.session_participation where session_id=target and owner_id=uid and client_id=cid)
 is distinct from p_previous then raise exception 'Refresh the session'; end if;
 if p_kind is null then
   delete from public.session_participation where session_id=target and owner_id=uid and client_id=cid;
 else
   insert into public.session_participation(session_id,owner_id,client_id,kind) values(target,uid,cid,p_kind)
   on conflict(session_id) do update set kind=excluded.kind
   where session_participation.owner_id=uid and session_participation.client_id=cid;
   if not found then raise exception 'Refresh the session'; end if;
 end if;
end $$;
revoke all on function public.set_session_participation(uuid,uuid,text,text,text) from public,anon;
grant execute on function public.set_session_participation(uuid,uuid,text,text,text) to authenticated;

create or replace function public.resolve_transcript_roles(p_ids uuid[],p_owner uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if auth.role()='service_role' then uid:=p_owner; end if;
 if uid is null or (p_owner is not null and p_owner<>uid) or cardinality(p_ids)>500 then raise exception 'Invalid scope'; end if;
 return (
 select coalesce(jsonb_object_agg(r.key,r.value || jsonb_build_object(
   'sessionType',p.kind,'participantCount',(
     select count(distinct j->>'zoom_user_id') from jsonb_array_elements(
       case when z.source='zoom_my_notes' and jsonb_typeof(z.structured_transcript->'speakers')='array'
       then z.structured_transcript->'speakers' else '[]'::jsonb end) j
     where j->>'zoom_user_id' ~ '^[A-Za-z0-9_-]{16,64}$'
   ))),'{}'::jsonb)
 from jsonb_each(public.resolve_transcript_roles_internal(uid,p_ids)) r
 join public.zoom_transcripts z on z.id=r.key::uuid and z.therapist_user_id=uid
 left join public.session_participation p on p.session_id::text=z.session_ref and p.owner_id=uid and p.client_id=z.client_id
 );
end $$;
revoke all on function public.resolve_transcript_roles(uuid[],uuid) from public,anon;
grant execute on function public.resolve_transcript_roles(uuid[],uuid) to authenticated,service_role;

