-- Apply once after schema.sql. No sample entries are created.
begin;

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  mode text not null default 'locked' check (mode in ('public','locked','private','draft')),
  title text not null check (char_length(title) <= 100),
  body text not null check (char_length(body) <= 50000),
  place text not null check (char_length(place) <= 60),
  weather text not null check (char_length(weather) <= 20),
  image text check (char_length(image) <= 2097152),
  ink jsonb,
  revision integer not null default 1 check (revision > 0)
);
create index diary_order on public.diary_entries (date desc, time desc, id desc);

-- A single author's working copy never modifies a published entry until explicit save.
create table public.diary_autosave (
  id integer primary key check (id = 1),
  version uuid not null default gen_random_uuid(),
  entry jsonb not null
);

alter table public.diary_entries enable row level security;
alter table public.diary_autosave enable row level security;
revoke all on public.diary_entries, public.diary_autosave from public, anon, authenticated;
grant select, insert, update, delete on public.diary_entries, public.diary_autosave to service_role;

-- Keep the original date of the letter even if the entry is removed later.
alter table public.messages
  add column diary_id uuid references public.diary_entries(id) on delete set null,
  add column diary_date date,
  add constraint diary_letter_private check (
    (diary_id is null and diary_date is null) or (diary_date is not null and not is_public)
  );
create index messages_diary_id on public.messages(diary_id) where diary_id is not null;
create policy diary_letters_server_only on public.messages as restrictive
  for all to anon, authenticated
  using (diary_date is null) with check (diary_date is null);
commit;
