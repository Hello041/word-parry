// F-06 무한 모드 출제 가중치, F-08 단어장 붙여넣기 파싱. 브라우저 전용 순수 함수 (tests/endless.test.js)

export const DECK_MIN = 4, DECK_MAX = 200, TEXT_MAX = 60;

// 한 줄에 "word, 뜻" 또는 "word<탭>뜻"(엑셀 두 열 복사). 빈 줄은 무시, 형식이 틀린 줄과 중복 단어는 건너뜀
export function parseDeck(text) {
  const items = [], seen = new Set();
  let skipped = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([^\t,]+)[\t,](.+)$/);
    const word = m && m[1].trim(), meaning = m && m[2].replace(/^[\t,\s]+/, '').trim();
    const key = word && word.toLowerCase();
    if (!word || !meaning || word.length > TEXT_MAX || meaning.length > TEXT_MAX || seen.has(key)) { skipped++; continue; }
    seen.add(key);
    items.push({ word, meaning });
  }
  return { items, skipped };
}

// 가중치: 기본 1, 틀리면 +2, 맞히면 −1, 최소 1
export const weightOf = (weights, word) => weights[word.toLowerCase()] || 1;
export function bump(weights, word, ok) {
  const k = word.toLowerCase(), w = weightOf(weights, word);
  weights[k] = ok ? Math.max(1, w - 1) : w + 2;
}

// 가중치 비례로 하나 뽑는다. 직전 단어는 (다른 단어가 있으면) 피한다
export function pickWeighted(items, weights, avoid, rnd = Math.random) {
  const pool = items.length > 1 ? items.filter(x => x.word !== avoid) : items;
  let r = rnd() * pool.reduce((s, x) => s + weightOf(weights, x.word), 0);
  for (const x of pool) if ((r -= weightOf(weights, x.word)) < 0) return x;
  return pool[pool.length - 1];
}
