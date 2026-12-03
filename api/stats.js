// F-19 내 기록: GET /api/stats
// 이 기기의 데일리·무한 모드 판 기록(튜토리얼 제외)으로 정답률을 계산한다. 계산은 F-18과 같은 js/stats.js
import { sql, kstDate, deviceId, fail } from './_lib.js';
import { questions } from '../js/stats.js';

const DAY = 864e5, RUNS_MAX = 300, WEAK_N = 5;

export default async function handler(req, res) {
  if (req.method !== 'GET') return fail(res, 405, 'method');
  const dev = deviceId(req);
  if (!dev) return fail(res, 400, 'device');
  try {
    // 같은 시각(t_ms)이면 오답 베기를 먼저: 오답 베기 직후 멈춤 중에 놓침이 같은 시각으로 기록될 수 있다
    // shortcut: 최근 300판만 센다, 판이 훨씬 많아지면 판별 정답 수를 runs에 저장해 두고 합산
    const rows = await sql`
      select r.id, r.mode, r.date::text as date, e.word, e.result
      from (select id, mode, date from runs where device_id = ${dev} and mode in ('daily', 'endless')
            order by id desc limit ${RUNS_MAX}) r
      join run_events e on e.run_id = r.id
      order by r.id, e.t_ms, (e.result = 'wrong') desc`;

    const runs = new Map();
    for (const x of rows) {
      if (!runs.has(x.id)) runs.set(x.id, { mode: x.mode, date: x.date, events: [] });
      runs.get(x.id).events.push(x);
    }
    const add = (o, ok) => { o.n++; if (ok) o.ok++; };
    const zero = () => ({ n: 0, ok: 0 });
    const total = zero(), modes = { daily: zero(), endless: zero() }, byDay = new Map(), words = new Map();
    for (const r of runs.values()) for (const q of questions(r.events)) {
      add(total, q.ok); add(modes[r.mode], q.ok);
      if (!byDay.has(r.date)) byDay.set(r.date, zero());
      add(byDay.get(r.date), q.ok);
      const k = q.word.toLowerCase();
      if (!words.has(k)) words.set(k, { word: q.word, ...zero() });
      add(words.get(k), q.ok);
    }
    const days = [];
    for (let i = 6; i >= 0; i--) { const date = kstDate(Date.now() - i * DAY); days.push({ date, ...(byDay.get(date) || zero()) }); }

    // 자주 틀리는 단어: 틀린 횟수가 많은 순, 같으면 정답률이 낮은 순
    const weak = [...words.values()].filter(w => w.n > w.ok)
      .sort((a, b) => (b.n - b.ok) - (a.n - a.ok) || a.ok / a.n - b.ok / b.n).slice(0, WEAK_N);
    if (weak.length) {
      // 뜻은 TSL 단어에서 먼저 찾고, 없으면 이 기기의 단어장에서 찾는다
      const keys = weak.map(w => w.word.toLowerCase());
      const found = await sql`
        select lower(word) as k, meaning, 0 as src from words where lower(word) = any(${keys})
        union all
        select lower(x->>'word'), x->>'meaning', 1 from decks d, jsonb_array_elements(d.items) x
        where d.device_id = ${dev} and lower(x->>'word') = any(${keys})
        order by src`;
      const meaning = new Map();
      for (const f of found) if (!meaning.has(f.k)) meaning.set(f.k, f.meaning);
      for (const w of weak) w.meaning = meaning.get(w.word.toLowerCase()) || '';
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ total, modes, days, weak });
  } catch (e) {
    console.error('stats', e.message);
    fail(res, 500, 'db');
  }
}
