import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDeck, bump, pickWeighted } from '../js/endless.js';

test('parseDeck: 엑셀 탭, 쉼표, 빈 줄, 잘못된 줄, 중복', () => {
  const text = 'venue\t장소\r\nclient, 고객\n\n잘못된줄\n,뜻만\nVenue, 중복\nmemo,메모, 쪽지\n';
  const { items, skipped } = parseDeck(text);
  assert.deepEqual(items, [
    { word: 'venue', meaning: '장소' },
    { word: 'client', meaning: '고객' },
    { word: 'memo', meaning: '메모, 쪽지' },
  ]);
  assert.equal(skipped, 3);
});

test('bump: 틀리면 +2, 맞히면 -1, 최소 1', () => {
  const w = {};
  bump(w, 'Venue', false); bump(w, 'venue', false);
  assert.equal(w.venue, 5);
  for (let i = 0; i < 9; i++) bump(w, 'venue', true);
  assert.equal(w.venue, 1);
});

test('pickWeighted: 3번 틀린 단어가 20문제 중 더 자주, 직전 단어는 연속으로 안 나옴', () => {
  const items = 'a b c d e f g h i j'.split(' ').map(word => ({ word, meaning: word }));
  const w = {};
  for (let i = 0; i < 3; i++) bump(w, 'a', false); // a의 가중치 7, 나머지 1
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let prev = null, countA = 0;
  for (let i = 0; i < 20; i++) {
    const x = pickWeighted(items, w, prev, rnd);
    assert.notEqual(x.word, prev);
    if (x.word === 'a') countA++;
    prev = x.word;
  }
  assert.ok(countA >= 4, 'a 출제 ' + countA + '회'); // 균등이면 평균 2회
});
