// F-07 세트별 단어: GET /api/words?sets=1,2 → {words:[{id, word, meaning, set}]}
// 세트 0은 튜토리얼 단어(F-09). 세트 0 요청은 튜토리얼 시작으로 기록한다(F-16 튜토리얼 완주율의 분모).
import { sql, deviceId, fail } from './_lib.js';

export default async function handler(req, res) {
  const sets = [...new Set(String(req.query.sets || '').split(',').filter(Boolean).map(Number))];
  if (!sets.length || sets.length > 31 || !sets.every(n => Number.isInteger(n) && n >= 0 && n <= 30)) return fail(res, 400, 'sets');
  try {
    const words = await sql`select id, word, meaning, set_no as set from words where set_no = any(${sets}) order by set_no, id`;
    const dev = deviceId(req);
    if (dev && sets.includes(0)) {
      await sql`insert into users (device_id, tutorial_started_at) values (${dev}, now())
                on conflict (device_id) do update set tutorial_started_at = coalesce(users.tutorial_started_at, now())`;
    }
    res.status(200).json({ words });
  } catch (e) {
    fail(res, 500, 'db');
  }
}
