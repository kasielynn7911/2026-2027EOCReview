insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('daily-a1-packets','daily-a1-packets',false,15728640,array['application/pdf'])
on conflict(id) do nothing;

update storage.buckets
set allowed_mime_types=array_append(allowed_mime_types,'application/octet-stream')
where id='daily-check-files' and not ('application/octet-stream'=any(allowed_mime_types));
