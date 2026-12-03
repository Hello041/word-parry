// F-11 닉네임: PUT /api/me {nickname} → {ok}. 로그인 없이 기기 ID에 닉네임만 붙인다.
import { sql, deviceId, fail } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'PUT') return fail(res, 405, 'method');
  const dev = deviceId(req);
  if (!dev) return fail(res, 400, 'device');
  const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';
  // 2~12자, 제어문자 금지 (화면에는 textContent로만 넣으므로 HTML은 그대로 글자로 보인다)
  if ([...nickname].length < 2 || [...nickname].length > 12 || /[\u0000-\u001f\u007f]/.test(nickname)) return fail(res, 400, 'nickname');
  try {
    await sql`insert into users (device_id, nickname) values (${dev}, ${nickname})
              on conflict (device_id) do update set nickname = excluded.nickname`;
    res.status(200).json({ ok: true });
  } catch (e) {
    fail(res, 500, 'db');
  }
}
