// F-04 확인: 예시 기록 3개. 서버도 같은 js/score.js를 import하므로 여기서 통과하면 양쪽 결과가 같다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRun } from '../js/score.js';

const ev = s => s.split(' ').map(result => ({ result }));

test('정답만 6개: 콤보 5부터 ×1.5', () => {
  // 100×1 ×4 + 100×1.5 ×2 = 400 + 300
  assert.deepEqual(scoreRun(ev('perfect perfect perfect perfect perfect perfect')), { score: 700, combo: 6, maxCombo: 6 });
});

test('감점은 0점 아래로 내려가지 않고 콤보를 끊음', () => {
  // good 70 → miss 20 → wrong 0 → perfect 100
  assert.deepEqual(scoreRun(ev('good miss wrong miss perfect')), { score: 100, combo: 1, maxCombo: 1 });
});

test('오답을 벤 문제는 정답을 베어도 점수·콤보 없음, 다음 문제부터 다시', () => {
  // perfect 100 → wrong 50 → (같은 문제) perfect 0 → 다음 문제 good 70
  assert.deepEqual(scoreRun(ev('perfect wrong perfect good')), { score: 120, combo: 1, maxCombo: 1 });
  // 모를 때 다 베기(오답 → 정답)가 흘려보내기(놓침)보다 이득이 아님
  assert.ok(scoreRun(ev('perfect wrong perfect')).score <= scoreRun(ev('perfect miss')).score);
});

test('헛스윙은 콤보만 끊고, 배율은 최대 ×4', () => {
  const long = ev(Array(35).fill('good').join(' ')); // 콤보 30부터 ×4 → 70×4 = 280
  const r = scoreRun([...long, { result: 'whiff' }, { result: 'good' }]);
  assert.equal(r.combo, 1);
  assert.equal(r.maxCombo, 35);
  const before = scoreRun(long).score;
  assert.equal(scoreRun(ev(Array(36).fill('good').join(' '))).score - before, 280);
  assert.equal(r.score - before, 70);
});
