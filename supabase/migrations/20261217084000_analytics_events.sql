-- Apply once in Supabase SQL Editor to enable full event-level analytics.
begin;

create table if not exists public.analytics_events (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  visitor_id  text not null check (char_length(visitor_id) between 8 and 64),
  session_id  text not null check (char_length(session_id) between 8 and 64),
  event_type  text not null check (event_type in (
    'page_view',
    'diary_view',
    'diary_leave',
    'diary_complete',
    'unlock_ok',
    'unlock_fail',
    'note_submit',
    'letter_submit'
  )),
  path        text not null check (char_length(path) <= 200),
  diary_id    uuid references public.diary_entries(id) on delete set null,
  entry_src   text check (entry_src is null or char_length(entry_src) <= 40),
  referrer    text check (referrer is null or char_length(referrer) <= 120),
  device      text check (device in ('mobile', 'desktop')),
  duration_ms integer check (duration_ms is null or (duration_ms >= 0 and duration_ms <= 7200000)),
  max_scroll  smallint check (max_scroll is null or (max_scroll >= 0 and max_scroll <= 100))
);

create index if not exists idx_analytics_created_at
  on public.analytics_events (created_at desc);
create index if not exists idx_analytics_diary_id
  on public.analytics_events (diary_id, created_at desc)
  where diary_id is not null;
create index if not exists idx_analytics_event_type
  on public.analytics_events (event_type, created_at desc);
create index if not exists idx_analytics_session
  on public.analytics_events (session_id, created_at asc);

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public, anon, authenticated;
grant select, insert, delete on public.analytics_events to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;

commit;
