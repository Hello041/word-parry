import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRun } from '../api/_check.js';

const WORDS = 'venue client memo agenda invoice refund deadline budget lease vendor'.split(' ');
// 정상 데일리: 10단어 × 4바퀴, 문제마다 1.5초 간격으로 PERFECT
function daily() {
  const ev = []; let t = 2000;
  for (let lap = 1; lap <= 4; lap++) for (const word of WORDS) ev.push({ word, result: 'perfect', lap, t: (t += 1500) });
  return ev;
}

test('정상 데일리 판은 통과 (판 시작 전 헛스윙, PERFECT 직후 헛스윙 포함)', () => {
  const ev = daily();
  ev.unshift({ word: null, result: 'whiff', lap: 0, t: 500 });
  ev.splice(2, 0, { word: ev[1].word, result: 'whiff', lap: 1, t: ev[1].t + 40 });
  assert.equal(checkRun('daily', ev, WORDS), null);
});

test('틀린 단어는 같은 바퀴에 한 번 더 나와도 통과', () => {
  const ev = daily();
  ev[3] = { ...ev[3], result: 'miss' };
  ev.splice(10, 0, { word: ev[3].word, result: 'good', lap: 1, t: ev[9].t + 700 });
  assert.equal(checkRun('daily', ev, WORDS), null);
});

test('단어를 바꾼 기록은 거절', () => {
  const ev = daily(); ev[5] = { ...ev[5], word: 'apple' };
  assert.equal(checkRun('daily', ev, WORDS), 'word');
});

test('문제 수가 맞지 않으면 거절 (빠진 문제, 안 틀렸는데 두 번)', () => {
  const ev = daily(); ev.pop();
  assert.equal(checkRun('daily', ev, WORDS), 'count');
  const ev2 = daily(); ev2.splice(1, 0, { ...ev2[0], t: ev2[0].t + 700 });
  assert.equal(checkRun('daily', ev2, WORDS), 'count');
});

test('판정 간격 0.15초 미만이 연속이면 거절, 시간이 거꾸로 가도 거절', () => {
  const ev = daily().map((e, i) => ({ ...e, t: 1000 + i * 100 }));
  assert.equal(checkRun('daily', ev, WORDS), 'interval');
  assert.equal(checkRun('endless', ev, []), 'interval');
  const ev2 = daily(); ev2[4].t = 0;
  assert.equal(checkRun('daily', ev2, WORDS), 'order');
});

test('중간에 나간 판(quit)은 안 나온 문제를 허용, 그래도 단어·중복은 검사', () => {
  const ev = daily().slice(0, 13);
  assert.equal(checkRun('daily', ev, WORDS), 'count');
  assert.equal(checkRun('daily', ev, WORDS, true), null);
  const ev2 = ev.slice(); ev2.splice(1, 0, { ...ev2[0], t: ev2[0].t + 700 });
  assert.equal(checkRun('daily', ev2, WORDS, true), 'count');
  assert.equal(checkRun('daily', [...ev, { word: 'apple', result: 'perfect', lap: 2, t: 99999 }], WORDS, true), 'word');
});

test('무한 모드·튜토리얼은 단어와 문제 수를 보지 않는다', () => {
  assert.equal(checkRun('endless', [{ word: 'anything', result: 'perfect', lap: 0, t: 100 }], []), null);
});
