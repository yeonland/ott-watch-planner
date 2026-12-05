-- SCENE SIDE 클라우드 저장용 테이블
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 한 번이면 된다 (여러 번 실행해도 안전)
-- 계정마다 한 줄: 보관함(library), OTT 구독(subscriptions), OST 기록(ost)을 브라우저와 같은 JSON 모양 그대로 저장한다

create table if not exists public.user_records (
  user_id uuid primary key references auth.users (id) on delete cascade,
  library jsonb not null default '{}'::jsonb,
  subscriptions jsonb not null default '[]'::jsonb,
  ost jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 예전 버전으로 이미 테이블을 만들었어도 OST 칸이 생기도록 한다
alter table public.user_records add column if not exists ost jsonb not null default '{}'::jsonb;

-- 잘못된 요청으로 한 줄이 커지는 것을 막는다 (작품 수천 편을 기록해도 1MB보다 훨씬 작다)
alter table public.user_records drop constraint if exists user_records_size;
alter table public.user_records add constraint user_records_size
  check (pg_column_size(library) + pg_column_size(subscriptions) + pg_column_size(ost) < 1000000);

-- 행 수준 보안: 로그인한 사람은 자기 기록만 읽고 쓸 수 있다
alter table public.user_records enable row level security;

drop policy if exists "read own records" on public.user_records;
create policy "read own records" on public.user_records
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "insert own records" on public.user_records;
create policy "insert own records" on public.user_records
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "update own records" on public.user_records;
create policy "update own records" on public.user_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "delete own records" on public.user_records;
create policy "delete own records" on public.user_records
  for delete to authenticated using ((select auth.uid()) = user_id);
