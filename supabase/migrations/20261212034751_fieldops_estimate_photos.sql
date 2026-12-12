create table public.fieldops_estimate_photos (
 id uuid primary key,
 estimate_id uuid not null references public.estimates(id) on delete restrict,
 category text not null check (category in ('existing','problem','reference','concept','completed')),
 caption text not null default '' check (char_length(caption)<=1000),
 image_data text not null check (char_length(image_data)<=1400000 and image_data like 'data:image/jpeg;base64,%'),
 selected_for_proposal boolean not null default false,
 created_at timestamptz not null default now(),
 deleted_at timestamptz
);
create index fieldops_estimate_photos_estimate_idx on public.fieldops_estimate_photos(estimate_id,created_at desc) where deleted_at is null;
alter table public.fieldops_estimate_photos enable row level security;
revoke all on public.fieldops_estimate_photos from public, anon, authenticated;
grant select,insert,update on public.fieldops_estimate_photos to service_role;
