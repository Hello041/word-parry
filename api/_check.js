// F-13 거절 규칙. 순수 함수라 tests/check.test.js에서 바로 검사한다 (DB 없음)
// 통과하면 null, 거절이면 이유 문자열을 돌려준다.
const TAPS = ['perfect', 'good', 'wrong', 'whiff']; // 탭으로 생기는 결과 (miss는 몸에 닿아서 생김)
const ENDS = ['perfect', 'good', 'miss'];          // 한 문제를 끝내는 결과
const LAPS = 4, MIN_GAP = 150;

export function checkRun(mode, events, dailyWords, quit = false) {
  // 판정 간격: 탭 사이가 0.15초 미만인 것이 두 번 연속이면 거절.
  // 게임은 PERFECT·GOOD 직후 0.04~0.06초 뒤 한 번 더 탭할 수 있지만, 그다음 탭은 쿨다운(0.25초 이상) 때문에 불가능하다
  let prev = -Infinity, prevTap = null, short = 0;
  for (const e of events) {
    if (e.t < prev) return 'order';
    prev = e.t;
    if (!TAPS.includes(e.result)) continue;
    if (prevTap != null && e.t - prevTap < MIN_GAP) { if (++short >= 2) return 'interval'; }
    else short = 0;
    prevTap = e.t;
  }
  if (mode !== 'daily') return null;

  // 데일리 단어: 모든 기록의 단어가 그날 단어 10개 중 하나여야 한다 (판 시작 전 헛스윙만 단어 없음)
  const words = new Set(dailyWords);
  if (!words.size) return 'word';
  const ends = new Map(), bad = new Map();
  for (const e of events) {
    if (e.word == null) { if (e.result === 'whiff') continue; return 'word'; }
    if (!words.has(e.word)) return 'word';
    if (!(Number.isInteger(e.lap) && e.lap >= 1 && e.lap <= LAPS)) return 'count';
    const k = e.word + '\n' + e.lap;
    if (ENDS.includes(e.result)) ends.set(k, (ends.get(k) || 0) + 1);
    if (e.result === 'wrong' || e.result === 'miss') bad.set(k, (bad.get(k) || 0) + 1);
  }
  // 문제 수: 단어마다 바퀴마다 1번. 틀린(오답 베기·놓침) 단어만 같은 바퀴에 한 번 더 나와서 2번
  // 중간에 나간 판(F-22)은 아직 안 나온 문제(0번)를 허용한다. 2번을 넘거나 안 틀렸는데 2번인 것은 여전히 거절
  for (const w of words) for (let lap = 1; lap <= LAPS; lap++) {
    const k = w + '\n' + lap, n = ends.get(k) || 0;
    if (!(n === 1 || (n === 2 && bad.get(k)) || (quit && n === 0))) return 'count';
  }
  return null;
}
