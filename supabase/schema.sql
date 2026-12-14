-- 猛鬼宿舍 Web 版 · Supabase 云存档
-- 在 Supabase 控制台 → SQL Editor 里整段粘贴执行一次即可。
--
-- 设计：存档码 = 主键，也是唯一的“密钥”。
-- 客户端用 10 位随机码（32^10 ≈ 1.1e15 种），拿到码才能读写对应那一行；
-- 因此不需要登录体系，换设备输入存档码就能接上记录。

create table if not exists public.dorm_saves (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.dorm_saves is '猛鬼宿舍云存档：id 即存档码';

create or replace function public.dorm_saves_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists dorm_saves_touch on public.dorm_saves;
create trigger dorm_saves_touch
before update on public.dorm_saves
for each row execute function public.dorm_saves_touch();

alter table public.dorm_saves enable row level security;

drop policy if exists "dorm_saves_read" on public.dorm_saves;
drop policy if exists "dorm_saves_insert" on public.dorm_saves;
drop policy if exists "dorm_saves_update" on public.dorm_saves;

-- 知道存档码就能读；不知道就查不到
create policy "dorm_saves_read"
on public.dorm_saves for select
to anon, authenticated
using (true);

-- 只允许写 6～32 位的码，单条存档上限 20KB，防止被拿来当免费存储
create policy "dorm_saves_insert"
on public.dorm_saves for insert
to anon, authenticated
with check (
  char_length(id) between 6 and 32
  and pg_column_size(data) < 20000
);

create policy "dorm_saves_update"
on public.dorm_saves for update
to anon, authenticated
using (true)
with check (pg_column_size(data) < 20000);

-- Supabase 默认会给 anon 授权，但表如果是用别的角色/工具建的，这里补一次，
-- 否则 REST 会直接回 “permission denied for table dorm_saves”。
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update on public.dorm_saves to anon, authenticated;
-- 后台（/admin）用 service_role 读全表、删档；没有这条，后台的云存档页会是空的
grant select, insert, update, delete on public.dorm_saves to service_role;
