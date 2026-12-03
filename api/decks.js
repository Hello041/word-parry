// F-15 내 단어장: GET /api/decks, POST /api/decks {id?, name, items}, DELETE /api/decks?id=
// 기기 ID(X-Device-Id)별로만 보이고 고칠 수 있다. 응답은 항상 {decks:[{id, name, items, updatedAt}]}
import { sql, deviceId, fail } from './_lib.js';

const MIN = 4, MAX = 200, TEXT_MAX = 60, NAME_MAX = 30, DECKS_MAX = 30;
const CTRL = /[\u0000-\u001f\u007f]/;
const okText = (s, max) => typeof s === 'string' && s.trim().length > 0 && [...s.trim()].length <= max && !CTRL.test(s);

const list = dev => sql`select id, name, items, updated_at as "updatedAt" from decks where device_id = ${dev} order by updated_at desc`;

export default async function handler(req, res) {
  const dev = deviceId(req);
  if (!dev) return fail(res, 400, 'device');
  try {
    if (req.method === 'GET') return res.status(200).json({ decks: await list(dev) });

    if (req.method === 'DELETE') {
      const id = Number(req.query.id);
      if (!Number.isInteger(id)) return fail(res, 400, 'id');
      await sql`delete from decks where id = ${id} and device_id = ${dev}`;
      return res.status(200).json({ decks: await list(dev) });
    }

    if (req.method !== 'POST') return fail(res, 405, 'method');
    // 입력 검증 (신뢰 경계): 이름 1~30자, 단어 4~200개, 단어·뜻 각 1~60자
    const b = req.body || {};
    if (!okText(b.name, NAME_MAX)) return fail(res, 400, 'name');
    if (!Array.isArray(b.items) || b.items.length < MIN || b.items.length > MAX) return fail(res, 400, 'items');
    if (!b.items.every(x => x && okText(x.word, TEXT_MAX) && okText(x.meaning, TEXT_MAX))) return fail(res, 400, 'item');
    const name = b.name.trim(), items = JSON.stringify(b.items.map(x => ({ word: x.word.trim(), meaning: x.meaning.trim() })));

    if (b.id != null) {
      const id = Number(b.id);
      if (!Number.isInteger(id)) return fail(res, 400, 'id');
      const rows = await sql`update decks set name = ${name}, items = ${items}::jsonb, updated_at = now()
                             where id = ${id} and device_id = ${dev} returning id`;
      if (!rows.length) return fail(res, 404, 'deck'); // 다른 기기의 단어장은 없는 것으로 본다
    } else {
      const rows = await sql`insert into decks (device_id, name, items)
                             select ${dev}, ${name}, ${items}::jsonb
                             where (select count(*) from decks where device_id = ${dev}) < ${DECKS_MAX} returning id`;
      if (!rows.length) return fail(res, 400, 'too_many');
    }
    res.status(200).json({ decks: await list(dev) });
  } catch (e) {
    console.error('decks', e.message);
    fail(res, 500, 'db');
  }
}
