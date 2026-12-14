-- 猛鬼宿舍 Web 版 · Supabase 云存档
-- 在 Supabase 控制台 → SQL Editor 里整段粘贴执行。可重复执行。
--
-- 设计：存档码 = 主键，也是唯一的“密钥”。
-- 客户端用 10 位随机码（32^10 ≈ 1.1e15 种），拿到码才能取到对应那一行。
--
-- 安全边界（2026.12 修订）：
--   表本身对 anon / authenticated **不开放**。直接 GET /rest/v1/dorm_saves 会被拒绝（401/403），
--   想读全表、猜 id、覆盖别人的存档都做不到；匿名只能调用下面两个函数，
--   而两个函数都必须提供正确的存档码。旧版本里的
--   `using (true)` 读/写策略会让任何人列出全部存档码，本文件会把它删掉。

create table if not exists public.dorm_saves (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.dorm_saves is '猛鬼宿舍云存档：id 即存档码，只允许凭码通过函数访问';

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

-- 删掉旧版开放策略，并收回表级权限（这一步是补上“可枚举全表”的漏洞）
drop policy if exists "dorm_saves_read" on public.dorm_saves;
drop policy if exists "dorm_saves_insert" on public.dorm_saves;
drop policy if exists "dorm_saves_update" on public.dorm_saves;
revoke all on public.dorm_saves from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
-- 后台 /admin 用 service_role 读全表、删档；service_role 同时绕过 RLS
grant select, insert, update, delete on public.dorm_saves to service_role;
revoke all on function public.dorm_saves_touch() from public;

-- 读：只有拿对存档码才返回那一行，拿错返回空
create or replace function public.dorm_saves_get(p_code text)
returns table (id text, data jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.data, s.updated_at
  from public.dorm_saves s
  where s.id = upper(btrim(coalesce(p_code, '')))
  limit 1;
$$;

-- 写：按码 upsert。码必须是 6–32 位大写字母/数字，单条 20KB 以内。
-- 表里最多 5000 条（约 100MB 上限），防止匿名把免费额度当网盘刷。
create or replace function public.dorm_saves_put(p_code text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if v_code !~ '^[A-Z0-9]{6,32}$' then
    raise exception 'bad save code' using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) >= 20000 then
    raise exception 'bad save payload' using errcode = '22023';
  end if;
  if (select count(*) from public.dorm_saves) >= 5000 then
    raise exception 'save store is full' using errcode = '54000';
  end if;
  insert into public.dorm_saves (id, data) values (v_code, p_data)
  on conflict (id) do update set data = excluded.data, updated_at = now();
end;
$$;

revoke all on function public.dorm_saves_get(text) from public;
revoke all on function public.dorm_saves_put(text, jsonb) from public;
grant execute on function public.dorm_saves_get(text) to anon, authenticated, service_role;
grant execute on function public.dorm_saves_put(text, jsonb) to anon, authenticated, service_role;

-- PostgREST 缓存刷新，函数建好后立刻可用
notify pgrst, 'reload schema';
