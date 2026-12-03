// F-12 오늘의 단어: GET /api/daily → {date, words:[{id, word, meaning}]}
// 그날 첫 요청 때 최근 7일에 나온 단어를 빼고 10개를 뽑아 저장, 이후엔 저장된 것을 돌려준다.
import { neon } from '@neondatabase/serverless';

export const kstDate = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

export default async function handler(req, res) {
  const sql = neon(process.env.DATABASE_URL);
  const date = kstDate();
  const load = () => sql`
    select w.id, w.word, w.meaning from daily_words d join words w on w.id = d.word_id
    where d.date = ${date} order by d.position`;
  try {
    let words = await load();
    if (words.length < 10) {
      // 동시에 두 요청이 와도 (date, position) 기본키 충돌로 먼저 들어간 10개만 남는다
      await sql`
        insert into daily_words (date, word_id, position)
        select ${date}::date, id, row_number() over ()
        from (select id from words
              where set_no between 1 and 30
                and id not in (select word_id from daily_words
                               where date >= ${date}::date - 7 and date < ${date}::date)
              order by random() limit 10) t
        on conflict do nothing`;
      words = await load();
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ date, words });
  } catch (e) {
    res.status(500).json({ error: 'db' });
  }
}
