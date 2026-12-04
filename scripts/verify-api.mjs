// 실제 Neon DB로 API 동작을 확인한다: npm run verify:api (.env의 DATABASE_URL 필요)
// 테스트용 기기 ID 4개로만 쓰고, 끝나면 그 기기의 행을 모두 지운다. 실패하면 어느 확인에서 멈췄는지 보여준다.
import assert from 'node:assert/strict';
import runs from '../api/runs.js';
import ranking from '../api/ranking.js';
import me from '../api/me.js';
import decks from '../api/decks.js';
import stats from '../api/stats.js';
import daily, { fill } from '../api/daily.js';
import { sql } from '../api/_lib.js';

const A = '00000000-0000-4000-8000-00000000aa01', B = '00000000-0000-4000-8000-00000000aa02', C = '00000000-0000-4000-8000-00000000aa03', D = '00000000-0000-4000-8000-00000000aa04';
const call = (h, { method = 'GET', dev, body, query = {} } = {}) => new Promise(r => {
  const res = { setHeader() {}, status(c) { this.c = c; return this; }, json(b) { r({ c: this.c, b }); } };
  h({ method, headers: dev ? { 'x-device-id': dev } : {}, body, query }, res);
});
const ok = (name, fn) => { fn(); console.log('✓', name); };

const t0 = new Date(Date.now() - 90000).toISOString(), t1 = new Date().toISOString();
const words = (await call(daily)).b.words.map(w => w.word);
const dailyEvents = () => { // 정상 데일리: 10단어 × 4바퀴, 1.5초 간격 PERFECT
  const ev = []; let t = 2000;
  for (let lap = 1; lap <= 4; lap++) for (const word of words) ev.push({ word, result: 'perfect', lap, t: (t += 1500) });
  return ev;
};
const post = (dev, body) => call(runs, { method: 'POST', dev, body: { mode: 'daily', events: dailyEvents(), startedAt: t0, endedAt: t1, ...body } });

try {
  // ---- F-13 판 기록 제출, 거절 규칙, 중복 저장 방지 ----
  const key = crypto.randomUUID();
  const first = await post(A, { runKey: key, score: 1 });
  ok('F-13 정상 판 저장, 보낸 점수(1)는 무시하고 서버가 계산', () => { assert.equal(first.c, 200); assert.ok(first.b.score > 1); assert.equal(first.b.counted, true); });
  const again = await post(A, { runKey: key });
  const [{ n }] = await sql`select count(*)::int as n from runs where device_id = ${A}`;
  ok('F-13 같은 runKey로 다시 보내면 같은 판을 돌려주고 새로 저장하지 않음', () => { assert.equal(again.b.id, first.b.id); assert.equal(n, 1); });
  assert.deepEqual((await post(A, { events: dailyEvents().map((e, i) => i === 3 ? { ...e, word: 'apple' } : e) })).b, { error: 'word' });
  console.log('✓ F-13 단어를 바꾼 기록 거절');
  assert.deepEqual((await post(A, { events: dailyEvents().slice(0, -1) })).b, { error: 'count' });
  console.log('✓ F-13 문제 수가 모자란 기록 거절');
  assert.deepEqual((await post(A, { events: dailyEvents().map((e, i) => ({ ...e, t: 1000 + i * 100 })) })).b, { error: 'interval' });
  console.log('✓ F-13 0.1초 간격 연타 기록 거절');
  assert.equal((await post(A, { retry: true })).b.counted, false);
  console.log('✓ F-14 같은 날 두 번째 판은 랭킹 미반영');
  const q = await post(D, { events: dailyEvents().slice(0, 13), quit: true });
  ok('F-22 데일리 중간에 나간 판은 저장되고 첫 판이면 랭킹 반영', () => { assert.equal(q.c, 200); assert.equal(q.b.counted, true); });

  // ---- F-11 닉네임, F-14 랭킹 ----
  assert.equal((await call(me, { method: 'PUT', dev: A, body: { nickname: 'x' } })).c, 400);
  assert.equal((await call(me, { method: 'PUT', dev: A, body: { nickname: ' 검증A ' } })).c, 200);
  const rk = (await call(ranking, { dev: A })).b;
  ok('F-11·F-14 닉네임 2~12자, 랭킹에 내 순위', () => { assert.ok(rk.top.some(x => x.nickname === '검증A')); assert.equal(rk.me.score, first.b.score); });
  assert.equal((await call(runs, { method: 'POST', body: {} })).c, 400);
  console.log('✓ F-11 기기 ID 없는 요청 거절');

  // ---- F-15 내 단어장 ----
  const items = k => Array.from({ length: k }, (_, i) => ({ word: 'w' + i, meaning: '뜻' + i }));
  const s1 = await call(decks, { method: 'POST', dev: B, body: { name: ' 토익 ', items: items(5) } });
  const id = s1.b.decks[0].id;
  ok('F-15 단어장 저장, 이름 앞뒤 공백 정리', () => { assert.equal(s1.c, 200); assert.equal(s1.b.decks[0].name, '토익'); });
  assert.equal((await call(decks, { dev: C })).b.decks.length, 0);
  assert.equal((await call(decks, { method: 'POST', dev: C, body: { id, name: 'x', items: items(4) } })).c, 404);
  await call(decks, { method: 'DELETE', dev: C, query: { id: String(id) } });
  assert.equal((await call(decks, { dev: B })).b.decks.length, 1);
  console.log('✓ F-15 다른 기기의 단어장은 안 보이고 수정·삭제 안 됨');
  for (const [k, name] of [[3, 'a'], [201, 'a'], [4, '  ']]) assert.equal((await call(decks, { method: 'POST', dev: B, body: { name, items: items(k) } })).c, 400);
  console.log('✓ F-15 3개, 201개, 빈 이름 거절');

  // ---- F-19 내 기록 ----
  let t = 1000; const e = (word, result, x = {}) => ({ word, result, t: (t += 1000), lap: 0, ...x });
  await call(runs, { method: 'POST', dev: B, body: { mode: 'endless', startedAt: t0, endedAt: t1,
    events: [e(words[0], 'miss'), e('w1', 'wrong', { cut: 'w2' }), e('w1', 'perfect'), e('w2', 'good'), e(words[0], 'wrong', { cut: 'w3' })] } });
  const sb = (await call(stats, { dev: B })).b, sc = (await call(stats, { dev: C })).b;
  ok('F-19 문제 단위 정답률 (4문제 중 1개), 자주 틀리는 단어와 뜻', () => {
    assert.deepEqual(sb.total, { n: 4, ok: 1 });
    assert.equal(sb.weak[0].word, words[0]); assert.equal(sb.weak[0].n - sb.weak[0].ok, 2);
    assert.equal(sb.weak.find(w => w.word === 'w1').meaning, '뜻1'); // 단어장에서 찾은 뜻
    assert.equal(sb.days.length, 7);
  });
  ok('F-19 다른 기기의 기록이 섞이지 않음', () => assert.deepEqual(sc.total, { n: 0, ok: 0 }));

  // ---- F-12 복습 단어: 어제 2 + 사흘 전 1 + 새 단어 7 (먼 미래 날짜로 시험) ----
  const ids = (await sql`select id from words where set_no between 1 and 30 order by id limit 20`).map(r => r.id);
  const put = (date, list) => sql`insert into daily_words (date, word_id, position)
    select ${date}::date, x, row_number() over () from unnest(${list}::int[]) x`;
  await put('2099-01-09', ids.slice(0, 10)); await put('2099-01-07', ids.slice(10, 20));
  await fill('2099-01-10'); await fill('2099-02-20');
  const got = (await sql`select word_id from daily_words where date = '2099-01-10'`).map(r => r.word_id);
  ok('F-12 복습 단어: 어제 2개 + 사흘 전 1개 + 새 단어 7개', () => {
    assert.equal(new Set(got).size, 10);
    assert.equal(got.filter(x => ids.slice(0, 10).includes(x)).length, 2);
    assert.equal(got.filter(x => ids.slice(10, 20).includes(x)).length, 1);
  });
  const [{ c }] = await sql`select count(distinct word_id)::int as c from daily_words where date = '2099-02-20'`;
  ok('F-12 복습할 날 기록이 없으면 새 단어 10개', () => assert.equal(c, 10));
  console.log('\n모두 통과');
} finally {
  await sql`delete from runs where device_id in (${A}, ${B}, ${C}, ${D})`;
  await sql`delete from decks where device_id in (${A}, ${B}, ${C}, ${D})`;
  await sql`delete from users where device_id in (${A}, ${B}, ${C}, ${D})`;
  await sql`delete from daily_words where date >= '2099-01-01'`;
  console.log('테스트 행 삭제 완료');
}
