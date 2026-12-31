-- =====================================================================
-- 133studio 웹사이트 · 문의 게시판 설정 (schema.sql 을 실행한 뒤에 한 번)
-- 이름은 모두 s133_ 로 시작합니다. 바이브포투(vft_)와 다른 앱의 표, 계정, 설정은 바꾸지 않습니다.
-- SQL Editor 에 전체를 붙여 넣고 Run. 여러 번 실행해도 저장된 글은 그대로입니다.
-- =====================================================================

-- 1. 표 ---------------------------------------------------------------

-- 문의: 비밀번호는 알아볼 수 없게 바꾼 값(pw)만 저장
create table if not exists public.s133_posts (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('의뢰', '문의')),
  title       text not null check (char_length(title) between 1 and 80),
  name        text not null check (char_length(name) between 1 and 10),
  pw          text not null check (char_length(pw) between 60 and 200),
  body        text not null check (char_length(body) between 1 and 3000),
  contact     text not null default '' check (char_length(contact) <= 80),
  reply       text not null default '' check (char_length(reply) <= 5000),
  replied_at  timestamptz
);

-- 공지: 누구나 읽고 관리자만 씀
create table if not exists public.s133_notices (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  title       text not null check (char_length(title) between 1 and 80),
  body        text not null check (char_length(body) between 1 and 5000)
);

-- 하루 횟수 세기: 글쓰기와 비밀번호 시도. IP 주소는 저장하지 않고 날마다 바뀌는 값으로 셈
create table if not exists public.s133_tries (
  day   date not null,
  who   text not null,
  what  text not null,
  n     int  not null default 1,
  primary key (day, who, what)
);

-- 2. 접근 막기: 방문자는 표를 직접 볼 수 없음. 관리자도 비밀번호 값은 볼 수 없음 ---

alter table public.s133_posts   enable row level security;
alter table public.s133_notices enable row level security;
alter table public.s133_tries   enable row level security;
revoke all on public.s133_posts, public.s133_notices, public.s133_tries from public, anon, authenticated;
grant select (id, created_at, kind, title, name, body, contact, reply, replied_at), update (reply, replied_at), delete on public.s133_posts to authenticated;
grant select, insert (title, body), update (title, body), delete on public.s133_notices to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 's133 posts admin') then
    create policy "s133 posts admin" on public.s133_posts for all to authenticated using (public.s133_is_admin()) with check (public.s133_is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 's133 notices admin') then
    create policy "s133 notices admin" on public.s133_notices for all to authenticated using (public.s133_is_admin()) with check (public.s133_is_admin());
  end if;
end $$;

-- 3. 안에서만 쓰는 기능 -----------------------------------------------

-- 오늘의 무작위 값. 하루가 바뀌고 처음 부를 때 지난 값, 13개월 지난 방문 기록, 1년 지난 문의를 지움
create or replace function public.s133_day_salt() returns text
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; salt text;
begin
  insert into public.s133_secret (name, value) values ('salt-' || today, gen_random_uuid()::text) on conflict (name) do nothing;
  if found then
    delete from public.s133_secret where name like 'salt-%' and name <> 'salt-' || today;
    delete from public.s133_visits where day < today - 400;
    delete from public.s133_pages  where day < today - 400;
    delete from public.s133_tries  where day < today;
    delete from public.s133_posts  where created_at < now() - interval '1 year';
  end if;
  select value into salt from public.s133_secret where name = 'salt-' || today;
  return salt;
end $$;

-- 하루 p_max 번까지만 허락
create or replace function public.s133_allow(p_who text, p_what text, p_max int) returns void
language plpgsql security definer set search_path = '' as $$
declare c int;
begin
  insert into public.s133_tries as t (day, who, what) values ((now() at time zone 'Asia/Seoul')::date, p_who, p_what)
  on conflict (day, who, what) do update set n = t.n + 1 returning n into c;
  if c > p_max then raise exception 'limit' using errcode = 'P0001'; end if;
end $$;

-- 우리 사이트 서버인지 확인하고, 보낸 기기를 오늘만 쓰는 값으로 바꿈
create or replace function public.s133_who(p_key text, p_device text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is distinct from (select value from public.s133_secret where name = 'stats_key') then raise exception 'bad_key' using errcode = '42501'; end if;
  return left(encode(sha256(convert_to(public.s133_day_salt() || coalesce(p_device, ''), 'UTF8')), 'hex'), 24);
end $$;

-- 4. 기능 -------------------------------------------------------------

-- 방문 기록: 전과 같고, 게시판 화면(board)도 셈
create or replace function public.s133_track(p_key text, p_visitor text, p_country text, p_region text, p_page text, p_view boolean, p_secs int) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; who text; n int;
begin
  who := public.s133_who(p_key, p_visitor);
  if p_page is null or p_page !~ '^(home|work|website|about|contact|board|work-[a-z0-9]{1,40})$' then return; end if;

  insert into public.s133_visits as v (day, visitor, country, region, hits)
  values (today, who, left(coalesce(p_country, ''), 2), left(coalesce(p_region, ''), 3), 1)
  on conflict (day, visitor) do update set hits = v.hits + 1 returning hits into n;
  if n > 500 then return; end if;                                  -- 한 기기가 지나치게 많이 보내면 무시
  if (select count(*) from public.s133_pages where day = today) >= 300 then return; end if;

  insert into public.s133_pages as p (day, page, views, secs)
  values (today, p_page, p_view::int, least(greatest(coalesce(p_secs, 0), 0), 1800))
  on conflict (day, page) do update set views = p.views + excluded.views, secs = p.secs + excluded.secs;
end $$;

-- 목록: 누구나. 공지는 내용까지, 문의는 번호·종류·날짜·답변 여부만
create or replace function public.s133_board() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'date', to_char(created_at at time zone 'Asia/Seoul', 'YYYY.MM.DD')) order by id desc), '[]') from public.s133_notices),
    'posts',   (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'done', reply <> '', 'date', to_char(created_at at time zone 'Asia/Seoul', 'YYYY.MM.DD')) order by id desc), '[]')
                from (select * from public.s133_posts where created_at > now() - interval '1 year' order by id desc limit 500) p))
$$;

-- 글쓰기: 우리 사이트 서버만. 한 곳에서 하루 5개, 전체 하루 100개까지
create or replace function public.s133_board_write(p_key text, p_device text, p_kind text, p_title text, p_name text, p_pw text, p_body text, p_contact text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare who text := public.s133_who(p_key, p_device); new_id bigint;
begin
  perform public.s133_allow(who, 'write', 5);
  perform public.s133_allow('', 'write', 100);
  insert into public.s133_posts (kind, title, name, pw, body, contact) values (p_kind, p_title, p_name, p_pw, p_body, coalesce(p_contact, '')) returning id into new_id;
  return new_id;
end $$;

-- 비밀글 열기: 비밀번호가 맞는지는 우리 사이트 서버가 확인. 한 곳에서 하루 30번, 글 하나에 하루 200번까지
create or replace function public.s133_board_open(p_key text, p_device text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who text := public.s133_who(p_key, p_device);
begin
  perform public.s133_allow(who, 'open', 30);
  if not exists (select 1 from public.s133_posts where id = p_id and created_at > now() - interval '1 year') then return null; end if;
  perform public.s133_allow('', 'post-' || p_id, 200);
  return (select jsonb_build_object('pw', pw, 'post', jsonb_build_object('id', id, 'kind', kind, 'title', title, 'name', name, 'body', body, 'reply', reply, 'date', to_char(created_at at time zone 'Asia/Seoul', 'YYYY.MM.DD')))
          from public.s133_posts where id = p_id);
end $$;

-- 작성자가 자기 글 지우기: 서버가 비밀번호를 확인한 뒤에만 부름
create or replace function public.s133_board_remove(p_key text, p_device text, p_id bigint, p_pw text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.s133_who(p_key, p_device);
  delete from public.s133_posts where id = p_id and pw = p_pw;
  return found;
end $$;

revoke all on function public.s133_day_salt(), public.s133_allow(text, text, int), public.s133_who(text, text), public.s133_board(),
  public.s133_track(text, text, text, text, text, boolean, int), public.s133_board_write(text, text, text, text, text, text, text, text),
  public.s133_board_open(text, text, bigint), public.s133_board_remove(text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.s133_board() to anon, authenticated;
grant execute on function public.s133_track(text, text, text, text, text, boolean, int), public.s133_board_write(text, text, text, text, text, text, text, text),
  public.s133_board_open(text, text, bigint), public.s133_board_remove(text, text, bigint, text) to anon;

-- 5. 처음 공지 2개: 처음 실행할 때만 넣음 (관리자 화면에서 고치거나 지울 수 있음) ---

do $$
declare how text := E'오른쪽 위의 ''글쓰기''를 눌러 의뢰나 문의를 남겨 주세요. 작업 범위, 일정, 예산을 함께 적어 주시면 답변드리는 데 도움이 됩니다. 파일은 첨부할 수 없으니, 보내실 자료가 있으면 Contact의 메일로 보내 주세요.\n\n답변은 목록에서 글을 누르고, 글을 쓸 때 정한 비밀번호를 넣으시면 보실 수 있습니다. 답변이 달린 글은 목록에 ''답변 완료''로 표시됩니다.\n\n등록할 때 나오는 글 번호를 기억해 두시면 찾기 쉽습니다. 비밀번호는 133studio도 알 수 없어 찾아 드릴 수 없습니다. 잊으셨다면 글을 새로 남기시거나 메일로 문의해 주세요.';
begin
  insert into public.s133_secret (name, value) values ('board_notices', '2') on conflict (name) do nothing;
  if found then
    insert into public.s133_notices (title, body) values
    ('개인정보와 보관 기간', E'문의하신 내용은 답변을 드리는 데에만 씁니다. 모든 문의는 비밀글이며, 작성자와 133studio만 볼 수 있습니다.\n\n글은 작성 후 1년이 지나면 삭제합니다. 그 전에 지우고 싶으시면 글을 열어 ''글 삭제''를 눌러 주세요.\n\n자세한 내용은 Contact 아래의 개인정보 처리방침에서 보실 수 있습니다.'),
    ('문의와 답변 확인 방법', how);
  elsif (select value from public.s133_secret where name = 'board_notices') = 'done' then   -- 공지가 3개이던 첫 설정문을 실행한 경우: 두 공지를 하나로
    delete from public.s133_notices where title = '답변 확인하는 방법' and body like '목록에서 글을 누르고, 글을 쓸 때 정한 비밀번호를%';
    update public.s133_notices set title = '문의와 답변 확인 방법', body = how where title = '문의 남기는 방법' and body like '오른쪽 위의 ''글쓰기''를 눌러 의뢰나 문의를%';
    update public.s133_secret set value = '2' where name = 'board_notices';
  end if;
end $$;

notify pgrst, 'reload schema';

-- 6. 확인: 아래 결과에 '게시판 준비 완료'가 나오면 성공입니다 ----------
select case when count(*) = 3 then '게시판 준비 완료' else '확인 필요' end as "결과", count(*) as "만든 표", (select count(*) from public.s133_notices) as "공지"
from pg_tables where schemaname = 'public' and tablename in ('s133_posts', 's133_notices', 's133_tries');
