begin;

-- Os caminhos são gerados pelo servidor. Mídias pendentes nunca são listadas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('update-photos', 'update-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create table public.update_photos (
  id uuid primary key default gen_random_uuid(),
  update_id uuid references public.updates(id) on delete set null,
  member_id uuid not null references public.members(id) on delete restrict,
  storage_path text not null unique,
  thumbnail_path text not null unique,
  mime_type text not null default 'image/jpeg' check (mime_type = 'image/jpeg'),
  file_size integer not null check (file_size between 1 and 2097152),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'active', 'deletion_pending', 'deleted')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint active_photo_has_update check (status <> 'active' or update_id is not null)
);
create unique index update_photos_one_active on public.update_photos(update_id) where status = 'active';
create index update_photos_pending_cleanup on public.update_photos(created_at) where status in ('pending', 'deletion_pending');

alter table public.update_photos enable row level security;
revoke all on public.update_photos from anon, authenticated;
grant select on public.update_photos to authenticated;
create policy update_photos_active_read on public.update_photos for select to authenticated
  using (status = 'active' and private.has_active_session());

-- Sem permissões INSERT/UPDATE/DELETE diretas para clientes.
-- A política só permite leitura de objetos que já tenham vínculo ativo.
create policy update_photos_object_read on storage.objects for select to authenticated
  using (bucket_id = 'update-photos' and private.has_active_session() and exists (
    select 1 from public.update_photos p
    where p.status = 'active' and (p.storage_path = name or p.thumbnail_path = name)
  ));

commit;
