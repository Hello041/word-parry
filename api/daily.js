// F-12 오늘의 단어: GET /api/daily → {date, words:[{id, word, meaning}]}
// 그날 첫 요청 때 10개를 뽑아 저장, 이후엔 저장된 것을 돌려준다.
// 10개 = 복습(어제 단어 2 + 사흘 전 단어 1) + 새 단어(최근 7일에 안 나온 것). 복습할 날의 기록이 없으면 그만큼 새 단어로 채운다
import { sql, kstDate } from './_lib.js';

const load = date => sql`
  select w.id, w.word, w.meaning from daily_words d join words w on w.id = d.word_id
  where d.date = ${date} order by d.position`;

// 동시에 두 요청이 와도 (date, position) 기본키 충돌로 먼저 들어간 것만 남는다
export const fill = date => sql`
  with rev as (
    (select word_id from daily_words where date = ${date}::date - 1 order by random() limit 2)
    union all
    (select word_id from daily_words where date = ${date}::date - 3
       and word_id not in (select word_id from daily_words where date = ${date}::date - 1)
     order by random() limit 1)
  ), fresh as (
    select id as word_id from words
    where set_no between 1 and 30
      and id not in (select word_id from daily_words where date >= ${date}::date - 7 and date < ${date}::date)
    order by random() limit 10 - (select count(*) from rev)
  )
  insert into daily_words (date, word_id, position)
  select ${date}::date, word_id, row_number() over (order by random())
  from (select word_id from rev union all select word_id from fresh) p
  on conflict do nothing`;

export default async function handler(req, res) {
  const date = kstDate();
  try {
    let words = await load(date);
    if (words.length < 10) { await fill(date); words = await load(date); }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ date, words });
  } catch (e) {
    res.status(500).json({ error: 'db' });
  }
}
