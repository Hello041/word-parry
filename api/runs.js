// F-13 판 기록 제출 + F-16 지표: POST /api/runs
// 브라우저는 점수를 보내지 않는다. 서버가 문제별 기록으로 점수를 다시 계산해 저장한다.
import { sql, kstDate, deviceId, fail } from './_lib.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import { scoreRun } from '../js/score.js';
import { checkRun } from './_check.js';

const MODES = ['daily', 'endless', 'tutorial'];
const RESULTS = ['perfect', 'good', 'wrong', 'miss', 'whiff'];
const DAY = 864e5;

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method');
  const dev = deviceId(req);
  if (!dev) return fail(res, 400, 'device');
  const b = req.body || {};

  // 입력 검증 (신뢰 경계). 형식이 틀리면 400, 형식은 맞지만 게임에서 나올 수 없는 기록이면 422
  if (!MODES.includes(b.mode)) return fail(res, 400, 'mode');
  const events = Array.isArray(b.events) ? b.events : null;
  if (!events || events.length === 0 || events.length > 5000) return fail(res, 400, 'events'); // 무한 모드 긴 판·헛스윙이 많으면 1000줄을 넘어 저장이 계속 실패하던 것 (12/5)
  for (const e of events) {
    if (!e || !RESULTS.includes(e.result) || !Number.isInteger(e.t) || e.t < 0) return fail(res, 400, 'event');
    if (e.word != null && (typeof e.word !== 'string' || e.word.length > 60)) return fail(res, 400, 'event');
    if (e.cut != null && (typeof e.cut !== 'string' || e.cut.length > 60)) return fail(res, 400, 'event');
  }
  const startedAt = Date.parse(b.startedAt), endedAt = Date.parse(b.endedAt);
  const durationMs = endedAt - startedAt;
  if (!(durationMs > 0 && durationMs < 3600e3)) return fail(res, 400, 'time');
  // 자정 직전에 시작한 판은 시작한 날짜로 기록
  const today = kstDate(), yesterday = kstDate(Date.now() - DAY);
  const date = b.date === yesterday ? yesterday : today;
  const firstPlayMs = Number.isInteger(b.firstPlayMs) && b.firstPlayMs >= 0 ? b.firstPlayMs : null;
  // 판 고유 키: 같은 키로 다시 오면 저장하지 않고 처음 저장한 결과를 돌려준다 (없으면 예전 방식대로 저장)
  const runKey = typeof b.runKey === 'string' && UUID.test(b.runKey) ? b.runKey.toLowerCase() : null;

  const { score } = scoreRun(events);
  try {
    // F-13 거절 규칙: 데일리 단어, 문제 수, 판정 간격
    const daily = b.mode === 'daily' ? (await sql`select w.word from daily_words d join words w on w.id = d.word_id where d.date = ${date}`).map(r => r.word) : [];
    const bad = checkRun(b.mode, events, daily, b.quit === true);
    if (bad) return fail(res, 422, bad);
    await sql`insert into users (device_id) values (${dev}) on conflict do nothing`;
    // F-14 기기·날짜당 첫 데일리 판만 랭킹 반영 (고유 인덱스 runs_one_counted가 최종 보증)
    // 판과 문제별 기록을 한 문장으로 저장해서, 하나만 들어가고 하나는 빠지는 일이 없게 한다
    const [run] = await sql.query(
      `with r as (
         insert into runs (device_id, mode, date, score, duration_ms, counted, first_play_ms, retry, run_key)
         values ($1, $2, $3::date, $4, $5, $2 = 'daily' and not exists (
                   select 1 from runs where device_id = $1 and date = $3::date and mode = 'daily' and counted),
                 $6, $7, $13)
         on conflict (device_id, run_key) do nothing
         returning id, counted),
       e as (
         insert into run_events (run_id, word, result, lap, t_ms, cut)
         select r.id, x.word, x.result, x.lap, x.t_ms, x.cut
         from r, unnest($8::text[], $9::text[], $10::int[], $11::int[], $12::text[]) as x(word, result, lap, t_ms, cut))
       select id, counted from r
       union all
       select id, counted from runs where device_id = $1 and run_key = $13 and not exists (select 1 from r)`,
      [dev, b.mode, date, score, durationMs, firstPlayMs, b.retry === true,
       events.map(e => e.word ?? null), events.map(e => e.result),
       events.map(e => (Number.isInteger(e.lap) ? e.lap : null)), events.map(e => e.t), events.map(e => e.cut ?? null), runKey]);
    res.status(200).json({ id: run.id, score, counted: run.counted, date });
  } catch (e) {
    console.error('runs', e.message);
    fail(res, 500, 'db');
  }
}
