// F-14 오늘의 랭킹: GET /api/ranking?date= → {date, top:[{nickname, score, ms}], me:{rank, score}|null}
import { sql, kstDate, deviceId, fail } from './_lib.js';

export default async function handler(req, res) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : kstDate();
  const dev = deviceId(req);
  try {
    // 동점이면 소요 시간이 짧은 순, 그것도 같으면 먼저 낸 순
    const top = await sql`
      select coalesce(u.nickname, '익명') as nickname, r.score, r.duration_ms as ms
      from runs r left join users u on u.device_id = r.device_id
      where r.date = ${date} and r.mode = 'daily' and r.counted
      order by r.score desc, r.duration_ms, r.created_at limit 10`;
    let me = null;
    if (dev) {
      const [row] = await sql`
        select r.score, (select count(*)::int + 1 from runs o
          where o.date = r.date and o.mode = 'daily' and o.counted
            and (o.score > r.score or (o.score = r.score and (o.duration_ms < r.duration_ms
                 or (o.duration_ms = r.duration_ms and o.created_at < r.created_at))))) as rank
        from runs r where r.device_id = ${dev} and r.date = ${date} and r.mode = 'daily' and r.counted`;
      if (row) me = { rank: row.rank, score: row.score };
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ date, top, me });
  } catch (e) {
    fail(res, 500, 'db');
  }
}
