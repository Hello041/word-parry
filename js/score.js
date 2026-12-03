// F-04 점수 계산. 브라우저(js/game.js)와 서버(api/runs.js)가 이 파일 하나를 같이 쓴다.
// events: [{result:'perfect'|'good'|'wrong'|'miss'|'whiff', ...}] 판에서 일어난 순서대로
export const BASE = { perfect: 100, good: 40 };
export const PENALTY = 50;

// 콤보 5마다 +0.5, 최대 ×4
export const mult = combo => 1 + Math.min(6, Math.floor(combo / 5)) * 0.5;

export function scoreRun(events) {
  let score = 0, combo = 0, maxCombo = 0;
  for (const e of events) {
    if (e.result in BASE) {
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      score += Math.round(BASE[e.result] * mult(combo));
    } else if (e.result === 'wrong' || e.result === 'miss') {
      score = Math.max(0, score - PENALTY);
      combo = 0;
    } else if (e.result === 'whiff') {
      combo = 0; // 헛스윙: 점수 변화 없이 콤보만 끊김 (F-01)
    }
  }
  return { score, combo, maxCombo };
}
