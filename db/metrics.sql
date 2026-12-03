-- F-16: PRD 성공 지표 6개. Neon SQL Editor에 붙여 넣어 실행한다. 개인정보 없이 기기 ID와 숫자만 쓴다.

-- 1. 데일리 바퀴별 정답률 (목표: 4바퀴가 1바퀴보다 20%p 이상 높음)
--    정답률 = (perfect + good) / (perfect + good + wrong + miss). 오답 베기와 놓침을 모두 실패한 시도로 센다
select lap,
       round(100.0 * count(*) filter (where result in ('perfect','good'))
             / nullif(count(*) filter (where result <> 'whiff'), 0), 1) as accuracy_pct,
       count(distinct run_id) as runs
from run_events e join runs r on r.id = e.run_id
where r.mode = 'daily' and lap is not null
group by lap order by lap;

-- 2. 틀린 단어가 다음 판에서 교정되는 비율 (목표: 50% 이상)
--    어떤 판에서 틀린(wrong/miss) 단어가, 같은 기기의 바로 다음 판에서 처음 나왔을 때 맞힌 비율
with ordered as (
  select id, device_id, lead(id) over (partition by device_id order by created_at) as next_id from runs
), missed as (
  select distinct o.next_id, e.word from ordered o join run_events e on e.run_id = o.id
  where e.result in ('wrong','miss') and o.next_id is not null
), first_try as (
  select distinct on (m.next_id, m.word) m.word, e.result
  from missed m join run_events e on e.run_id = m.next_id and e.word = m.word and e.result <> 'whiff'
  order by m.next_id, m.word, e.t_ms
)
select round(100.0 * count(*) filter (where result in ('perfect','good')) / nullif(count(*), 0), 1) as corrected_pct,
       count(*) as words
from first_try;

-- 3. 링크 열고 첫 판 시작까지 시간 (목표: 5초 이내)
select round(percentile_cont(0.5) within group (order by first_play_ms)::numeric / 1000, 1) as median_sec,
       count(*) as runs
from runs where first_play_ms is not null;

-- 4. 데일리 한 판 소요 시간 (목표: 2분 이내)
select round(percentile_cont(0.5) within group (order by duration_ms)::numeric / 1000, 1) as median_sec,
       count(*) as runs
from runs where mode = 'daily';

-- 5. 튜토리얼 완주율 (목표: 80% 이상)
--    시작 = 튜토리얼 단어를 받은 기기(users.tutorial_started_at), 완주 = 튜토리얼 판을 저장한 기기
select round(100.0 * count(*) filter (where exists (
         select 1 from runs r where r.device_id = u.device_id and r.mode = 'tutorial'))
       / nullif(count(*), 0), 1) as tutorial_done_pct,
       count(*) as started
from users u where tutorial_started_at is not null;

-- 6. 데일리 다음 날 재방문 (목표: 테스트 참가자 절반 이상)
select round(100.0 * count(*) filter (where exists (
         select 1 from runs n where n.device_id = d.device_id and n.mode = 'daily' and n.date = d.first_day + 1))
       / nullif(count(*), 0), 1) as next_day_pct,
       count(*) as devices
from (select device_id, min(date) as first_day from runs where mode = 'daily' group by device_id) d;
