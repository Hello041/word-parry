// F-04 점수 계산. 브라우저(js/game.js)와 서버(api/runs.js)가 이 파일 하나를 같이 쓴다.
// events: [{result:'perfect'|'good'|'wrong'|'miss'|'whiff', ...}] 판에서 일어난 순서대로
// 정답 기본 70 + PERFECT 보너스 30: 랭킹이 타이밍보다 단어 실력 순이 되게 (변경 12/4)
export const BASE = { perfect: 100, good: 70 };
export const PENALTY = 50;

// 콤보 5마다 +0.5, 최대 ×4
export const mult = combo => 1 + Math.min(6, Math.floor(combo / 5)) * 0.5;

export function scoreRun(events) {
  let score = 0, combo = 0, maxCombo = 0, cut = false; // cut: 지금 문제에서 오답을 벴는지
  for (const e of events) {
    if (e.result in BASE && cut) {
      cut = false; // 오답을 벤 문제는 정답을 베어도 점수·콤보 없음. "모를 땐 다 베기"가 이득이 되지 않게 (변경 12/4)
    } else if (e.result in BASE) {
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      score += Math.round(BASE[e.result] * mult(combo));
    } else if (e.result === 'wrong' || e.result === 'miss') {
      score = Math.max(0, score - PENALTY);
      combo = 0;
      cut = e.result === 'wrong'; // 놓침은 문제를 끝내고, 오답 베기는 문제가 계속된다
    } else if (e.result === 'whiff') {
      combo = 0; // 헛스윙: 점수 변화 없이 콤보만 끊김 (F-01)
    }
  }
  return { score, combo, maxCombo };
}
