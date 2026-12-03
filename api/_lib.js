// api/ 안의 공용 코드. 파일 이름이 _로 시작하면 Vercel이 URL로 만들지 않는다.
import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);

// "오늘"은 한국 시간 자정 기준 (CLAUDE.md 규칙)
export const kstDate = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// F-11 기기 ID: 요청 헤더 X-Device-Id. 형식이 틀리면 null
export const deviceId = req => {
  const id = req.headers['x-device-id'];
  return typeof id === 'string' && UUID.test(id) ? id.toLowerCase() : null;
};

export const fail = (res, code, error) => res.status(code).json({ error });
