// 배포·DB 연결 확인용 (F-17): GET /api/health
import { sql } from './_lib.js';

export default async function handler(req, res) {
  try {
    const [{ words }] = await sql`select count(*)::int as words from words`;
    res.status(200).json({ ok: true, words });
  } catch (e) {
    res.status(500).json({ ok: false, error: 'db' });
  }
}
