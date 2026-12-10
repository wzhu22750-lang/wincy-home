-- ============================================================================
-- Wincy 个人主页 · Supabase 数据库初始化与升级脚本
-- 使用方法：在 Supabase 控制台 -> SQL Editor 中粘贴全部内容并点击 Run
-- （脚本全部使用 if not exists，重复执行安全无损）
-- ============================================================================

-- 1. 站点基础资料与「此刻 / Now」（单行配置，固定 id = 1）
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  name text not null default 'Wincy',
  bio text not null default '別讓我飛，將我溫柔豢養',
  location text not null default '北京 · 冬 · 我的日记本',
  x_url text not null default 'https://x.com/wincy66',
  x_handle text not null default 'X / @wincy66',
  now_lines jsonb not null default '["北京很冷，最近退化到只在寝室待着。","打羽毛球、重读历史、折腾一点匿名小工具。","三十五岁想回江西，在书院学国画和毛笔字。"]'::jsonb,
  now_suggestion jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings add column if not exists now_suggestion jsonb;

insert into public.site_settings (id)
values (1)
on conflict (id) do nothing;

-- 2. 碎碎念归档（支持手动发布 + AI 自动整理草稿审核）
create table if not exists public.fragments (
  id uuid primary key default gen_random_uuid(),
  date_label text not null,
  content text not null check (char_length(trim(content)) between 1 and 2000),
  source text not null default 'manual' check (source in ('manual', 'x_highlight', 'ai_digest')),
  status text not null default 'published' check (status in ('draft', 'published')),
  tag text,
  external_id text unique,
  source_url text,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 兼容已建过旧表的情况，增量补齐字段与约束
alter table public.fragments add column if not exists source text not null default 'manual';
alter table public.fragments add column if not exists status text not null default 'published';
alter table public.fragments add column if not exists tag text;
alter table public.fragments add column if not exists external_id text;
alter table public.fragments add column if not exists source_url text;
alter table public.fragments add column if not exists published_at timestamptz not null default now();

-- 放宽旧的 source check 约束以支持 ai_digest
alter table public.fragments drop constraint if exists fragments_source_check;
alter table public.fragments
  add constraint fragments_source_check
  check (source in ('manual', 'x_highlight', 'ai_digest'));

alter table public.fragments drop constraint if exists fragments_status_check;
alter table public.fragments
  add constraint fragments_status_check
  check (status in ('draft', 'published'));

create unique index if not exists idx_fragments_external_id_unique
  on public.fragments (external_id)
  where external_id is not null;

insert into public.fragments (date_label, content, source, status, published_at)
select v.date_label, v.content, 'manual', 'published', v.published_at
from (values
  ('2026.12.08', '比较是偷走幸福的小偷。', '2026-12-08T12:00:00+08:00'::timestamptz),
  ('2026.12.07', '打球就是开心呀 ^ ^', '2026-12-07T18:00:00+08:00'::timestamptz),
  ('2026.12.06', '回寝室的路上一直在循环播放这首。虽然高中只有两年，但是真的很幸福。', '2026-12-06T22:00:00+08:00'::timestamptz)
) as v(date_label, content, published_at)
where not exists (select 1 from public.fragments limit 1);

-- 3. 匿名收件箱与公开问答（首页留字 + 匿名提问箱共用）
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  content text not null check (char_length(trim(content)) between 1 and 500),
  source text not null default 'home' check (source in ('home', 'ask')),
  answer text,
  is_public boolean not null default false,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_fragments_status_published_at
  on public.fragments (status, published_at desc);
create index if not exists idx_messages_public_created
  on public.messages (is_public, created_at desc);

-- ============================================================================
-- 开启 Row Level Security (RLS)
-- ============================================================================
alter table public.site_settings enable row level security;
alter table public.fragments enable row level security;
alter table public.messages enable row level security;

-- site_settings：所有人可读，写操作仅服务端 service_role
drop policy if exists "site_settings_public_read" on public.site_settings;
create policy "site_settings_public_read"
  on public.site_settings for select
  using (true);

drop policy if exists "site_settings_admin_write" on public.site_settings;
create policy "site_settings_admin_write"
  on public.site_settings for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- fragments：公开只可读 status = 'published'，草稿仅后台 service_role 可见
drop policy if exists "fragments_public_read" on public.fragments;
create policy "fragments_public_read"
  on public.fragments for select
  using (status = 'published');

drop policy if exists "fragments_admin_write" on public.fragments;
create policy "fragments_admin_write"
  on public.fragments for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- messages：匿名仅可提交未公开留言，公开仅可读已公开问答
-- 私密回执（is_public = false 且有 answer 时）通过服务端 API 校验 HMAC-SHA256 回执码后由 service_role 按单条 id 返回，不放开匿名全表查询。
drop policy if exists "messages_public_insert" on public.messages;
create policy "messages_public_insert"
  on public.messages for insert
  with check (is_public = false and answer is null);

drop policy if exists "messages_select_public_or_admin" on public.messages;
create policy "messages_select_public_or_admin"
  on public.messages for select
  using (is_public = true or auth.role() = 'authenticated');

drop policy if exists "messages_admin_update" on public.messages;
create policy "messages_admin_update"
  on public.messages for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "messages_admin_delete" on public.messages;
create policy "messages_admin_delete"
  on public.messages for delete
  using (auth.role() = 'authenticated');
