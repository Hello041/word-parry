import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, accuracy, pct } from '../js/stats.js';

test('문제 단위 정답률: 오답 베기 후 정답은 틀린 문제, 헛스윙은 안 셈', () => {
  const ev = [
    { word: null, result: 'whiff' },
    { word: 'venue', result: 'perfect' },
    { word: 'client', result: 'wrong', cut: 'memo' },
    { word: 'client', result: 'good' },          // 오답 베기 뒤 정답 → 틀린 문제
    { word: 'memo', result: 'whiff' },
    { word: 'memo', result: 'miss' },
    { word: 'agenda', result: 'good' },
  ];
  assert.deepEqual(questions(ev).map(q => q.ok), [true, false, false, true]);
  assert.deepEqual(accuracy(ev), { n: 4, ok: 2 });
  assert.equal(pct(accuracy(ev)), 50);
});

test('무한 모드에서 오답 베기로 끝난 판: 끝나지 않은 문제도 틀린 문제', () => {
  const ev = [{ word: 'a', result: 'perfect' }, { word: 'b', result: 'wrong', cut: 'c' }];
  assert.deepEqual(accuracy(ev), { n: 2, ok: 1 });
  assert.equal(pct({ n: 0, ok: 0 }), 0);
});
