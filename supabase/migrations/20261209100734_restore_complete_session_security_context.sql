-- Restore the execution context required by the session lifecycle trigger.
-- complete_session checks auth.uid() against the session owner before updating.
alter function public.complete_session(uuid, text, integer) owner to postgres;
alter function public.complete_session(uuid, text, integer) security definer;

revoke all on function public.complete_session(uuid, text, integer) from public, anon;
grant execute on function public.complete_session(uuid, text, integer) to authenticated, service_role;
