insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('practice-resource-files', 'practice-resource-files', false, 2097152, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
