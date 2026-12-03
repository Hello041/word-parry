-- WORD PARRY 스키마 (개발 스펙 "API와 DB"). 여러 번 실행해도 안전하다.

create table if not exists words (
  id      serial primary key,
  set_no  int  not null check (set_no between 0 and 30), -- 0 = 튜토리얼, 1~30 = TSL 10개 단위
  word    text not null unique,
  meaning text not null
);

create table if not exists users (
  device_id  uuid primary key,
  nickname   text check (char_length(nickname) between 2 and 12),
  created_at timestamptz not null default now()
);

create table if not exists daily_words (
  date     date not null,
  word_id  int  not null references words(id),
  position int  not null check (position between 1 and 10),
  primary key (date, position),
  unique (date, word_id)
);

create table if not exists decks (
  id         serial primary key,
  device_id  uuid not null,
  name       text not null,
  items      jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists decks_device_idx on decks(device_id);

create table if not exists runs (
  id            serial primary key,
  device_id     uuid not null,
  mode          text not null check (mode in ('daily','endless','tutorial')),
  date          date not null,
  score         int  not null,
  duration_ms   int  not null,
  counted       boolean not null default false,
  first_play_ms int,
  retry         boolean not null default false,
  created_at    timestamptz not null default now()
);
-- 기기·날짜당 랭킹 반영 판은 하나 (F-14)
create unique index if not exists runs_one_counted
  on runs(device_id, date) where mode = 'daily' and counted;
create index if not exists runs_rank_idx on runs(date, score desc, duration_ms) where counted;

create table if not exists run_events (
  run_id int  not null references runs(id) on delete cascade,
  word   text not null,
  result text not null check (result in ('perfect','good','wrong','miss')),
  lap    int,
  t_ms   int  not null
);
create index if not exists run_events_run_idx on run_events(run_id);

-- 12/3 변경: 헛스윙 기록(whiff)과 오답 베기 때 벤 단어(cut) 저장 (스펙 변경(12/3), F-10 오답 목록)
alter table run_events add column if not exists cut text;
alter table run_events drop constraint if exists run_events_result_check;
alter table run_events add constraint run_events_result_check
  check (result in ('perfect','good','wrong','miss','whiff'));
alter table run_events alter column word drop not null; -- 헛스윙은 문제와 무관해 단어가 없다

-- 12/3 변경: 튜토리얼 시작 시각 (F-16 튜토리얼 완주율 = 완주 기기 / 시작 기기)
alter table users add column if not exists tutorial_started_at timestamptz;

-- 12/3 변경: 판 고유 키. 응답을 못 받고 "다시 시도"해도 같은 판이 두 번 저장되지 않게 한다 (F-13)
alter table runs add column if not exists run_key uuid;
create unique index if not exists runs_key_idx on runs(device_id, run_key);
