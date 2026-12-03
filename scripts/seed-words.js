// db/words.csv를 words 테이블에 넣는다: npm run db:seed
// 처음 10개 = 튜토리얼(set_no 0), 나머지 300개 = TSL 빈도순 10개씩 set_no 1~30
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL 없음: .env.example 참고');
const sql = neon(process.env.DATABASE_URL);
const lines = readFileSync(new URL('../db/words.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1);
const rows = lines.map((line, i) => {
  const [word, meaning] = line.split(',');
  if (!word || !meaning) throw new Error(`${i + 2}번째 줄 형식 오류: ${line}`);
  return { word: word.trim(), meaning: meaning.trim(), set_no: i < 10 ? 0 : Math.floor((i - 10) / 10) + 1 };
});
if (rows.length !== 310) throw new Error(`단어 수가 310이 아님: ${rows.length}`);

// 같은 단어는 뜻·세트만 갱신 (여러 번 실행해도 안전)
await sql.query(
  `insert into words (word, meaning, set_no)
   select * from unnest($1::text[], $2::text[], $3::int[])
   on conflict (word) do update set meaning = excluded.meaning, set_no = excluded.set_no`,
  [rows.map(r => r.word), rows.map(r => r.meaning), rows.map(r => r.set_no)]
);
const stat = await sql`select set_no, count(*)::int as n from words group by set_no order by set_no`;
console.log('ok:', stat.map(s => `${s.set_no}:${s.n}`).join(' '));
