-- =====================================================================
-- 133studio 웹사이트 · Supabase 설정
-- 이름은 모두 s133_ 로 시작합니다. 바이브포투(vft_)와 다른 앱의 표, 계정, 설정은 바꾸지 않습니다.
-- SQL Editor 에 전체를 붙여 넣고 Run. 여러 번 실행해도 저장된 내용은 그대로입니다.
-- 문의 게시판은 board.sql 에 있습니다. 이 파일을 다시 실행했으면 board.sql 도 이어서 다시 실행해 주세요.
-- =====================================================================

-- 1. 표 ---------------------------------------------------------------

-- 관리자: 한 사람만 (only_one 때문에 두 줄이 들어갈 수 없음)
create table if not exists public.s133_admin (
  only_one  boolean primary key default true check (only_one),
  user_id   uuid not null references auth.users(id) on delete cascade
);

-- 사이트 내용: 'public' = 방문자에게 보이는 것, 'admin' = 숨긴 작품까지 전부
create table if not exists public.s133_content (
  key         text primary key check (key in ('public', 'admin')),
  data        jsonb not null check (pg_column_size(data) < 1000000),
  updated_at  timestamptz not null default now()
);

-- 방문: 하루에 기기당 한 줄. IP 주소는 저장하지 않음
create table if not exists public.s133_visits (
  day      date not null,
  visitor  text not null,
  country  text not null default '',
  region   text not null default '',
  hits     int  not null default 0,
  primary key (day, visitor)
);

-- 화면별로 본 횟수와 머문 시간(초)
create table if not exists public.s133_pages (
  day    date not null,
  page   text not null,
  views  int  not null default 0,
  secs   int  not null default 0,
  primary key (day, page)
);

-- 통계용 열쇠와, 매일 바뀌는 무작위 값
create table if not exists public.s133_secret (
  name   text primary key,
  value  text not null
);
insert into public.s133_secret (name, value)
values ('stats_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

-- 2. 접근 막기: 기본은 모두 잠그고, 필요한 것만 엽니다 ----------------

alter table public.s133_admin   enable row level security;
alter table public.s133_content enable row level security;
alter table public.s133_visits  enable row level security;
alter table public.s133_pages   enable row level security;
alter table public.s133_secret  enable row level security;

revoke all on public.s133_admin, public.s133_content, public.s133_visits, public.s133_pages, public.s133_secret from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.s133_content to anon, authenticated;

-- 지금 로그인한 사람이 133studio 관리자인지
create or replace function public.s133_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.s133_admin where user_id = auth.uid())
$$;

-- 3. 기능 -------------------------------------------------------------

-- 저장: 관리자만. 다른 기기에서 먼저 저장했으면 덮어쓰지 않고 알려 줌
create or replace function public.s133_save(p_admin jsonb, p_public jsonb, p_seen timestamptz) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare last timestamptz; stamp timestamptz := clock_timestamp();
begin
  if not public.s133_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('s133_save'));
  select updated_at into last from public.s133_content where key = 'admin';
  if last is distinct from p_seen then raise exception 'stale' using errcode = 'P0001'; end if;
  insert into public.s133_content (key, data, updated_at) values ('admin', p_admin, stamp), ('public', p_public, stamp)
  on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at;
  return stamp;
end $$;

-- 방문 기록: 통계용 열쇠를 가진 우리 사이트 서버만 쓸 수 있음
create or replace function public.s133_track(p_key text, p_visitor text, p_country text, p_region text, p_page text, p_view boolean, p_secs int) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; salt text; who text; n int;
begin
  if p_key is distinct from (select value from public.s133_secret where name = 'stats_key') then raise exception 'bad_key' using errcode = '42501'; end if;
  if p_page is null or p_page !~ '^(home|work|website|about|contact|work-[a-z0-9]{1,40})$' then return; end if;

  -- 하루가 지나면 무작위 값을 바꿔, 지난 기록을 누구의 기기인지 되짚을 수 없게 함. 13개월 지난 기록은 지움
  insert into public.s133_secret (name, value) values ('salt-' || today, gen_random_uuid()::text) on conflict (name) do nothing;
  if found then
    delete from public.s133_secret where name like 'salt-%' and name <> 'salt-' || today;
    delete from public.s133_visits where day < today - 400;
    delete from public.s133_pages  where day < today - 400;
  end if;
  select value into salt from public.s133_secret where name = 'salt-' || today;
  who := left(encode(sha256(convert_to(salt || coalesce(p_visitor, ''), 'UTF8')), 'hex'), 24);

  insert into public.s133_visits as v (day, visitor, country, region, hits)
  values (today, who, left(coalesce(p_country, ''), 2), left(coalesce(p_region, ''), 3), 1)
  on conflict (day, visitor) do update set hits = v.hits + 1 returning hits into n;
  if n > 500 then return; end if;                                  -- 한 기기가 지나치게 많이 보내면 무시
  if (select count(*) from public.s133_pages where day = today) >= 300 then return; end if;

  insert into public.s133_pages as p (day, page, views, secs)
  values (today, p_page, p_view::int, least(greatest(coalesce(p_secs, 0), 0), 1800))
  on conflict (day, page) do update set views = p.views + excluded.views, secs = p.secs + excluded.secs;
end $$;

-- 통계 보기: 관리자만
create or replace function public.s133_stats(p_from date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.s133_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  return jsonb_build_object(
    'today',   (now() at time zone 'Asia/Seoul')::date,
    'days',    (select coalesce(jsonb_object_agg(day, n), '{}') from (select day, count(*) n from public.s133_visits group by day) a),
    'regions', (select coalesce(jsonb_agg(b), '[]') from (select country, region, count(*) n from public.s133_visits where day >= p_from group by 1, 2 order by 3 desc) b),
    'pages',   (select coalesce(jsonb_agg(c), '[]') from (select page, sum(views) views, sum(secs) secs from public.s133_pages where day >= p_from group by 1 order by 2 desc) c));
end $$;

-- 관리자 지정: Supabase 화면(SQL Editor)에서만 실행할 수 있음
create or replace function public.s133_set_admin(p_email text) returns table ("결과" text, "통계 열쇠" text)
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then
    return query select '실패: ' || trim(p_email) || ' 계정이 없습니다. 이메일 철자와 1단계를 확인해 주세요.', ''::text; return;
  end if;
  insert into public.s133_admin (only_one, user_id) values (true, u) on conflict (only_one) do update set user_id = excluded.user_id;
  return query select '완료: ' || trim(p_email) || ' 계정이 관리자입니다.', value from public.s133_secret where name = 'stats_key';
end $$;

revoke all on function public.s133_is_admin(), public.s133_save(jsonb, jsonb, timestamptz), public.s133_track(text, text, text, text, text, boolean, int),
  public.s133_stats(date), public.s133_set_admin(text) from public, anon, authenticated;
grant execute on function public.s133_is_admin() to anon, authenticated;
grant execute on function public.s133_save(jsonb, jsonb, timestamptz), public.s133_stats(date) to authenticated;
grant execute on function public.s133_track(text, text, text, text, text, boolean, int) to anon;

-- 4. 규칙과 이미지 보관함 ---------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('s133-files', 's133-files', true, 3145728, array['image/jpeg'])
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 's133 content read') then
    create policy "s133 content read" on public.s133_content for select to anon, authenticated using (key = 'public' or public.s133_is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 's133 files read') then
    create policy "s133 files read" on storage.objects for select to authenticated using (bucket_id = 's133-files' and public.s133_is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 's133 files add') then
    create policy "s133 files add" on storage.objects for insert to authenticated with check (bucket_id = 's133-files' and public.s133_is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 's133 files remove') then
    create policy "s133 files remove" on storage.objects for delete to authenticated using (bucket_id = 's133-files' and public.s133_is_admin());
  end if;
end $$;

notify pgrst, 'reload schema';

-- 5. 확인: 아래 결과에 '준비 완료'가 나오면 성공입니다 -----------------
select case when count(*) >= 5 then '준비 완료' else '확인 필요' end as "결과", count(*) as "만든 표"
from pg_tables where schemaname = 'public' and tablename like 's133\_%';
