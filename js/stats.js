// F-18·F-19 정답률. 브라우저(결과 화면)와 서버(api/stats.js)가 이 파일 하나를 같이 쓴다.
// 문제 단위: perfect·good·miss가 한 문제를 끝낸다. 그 문제에서 오답 베기(wrong)나 놓침이 있었으면 틀린 문제.
// 헛스윙은 세지 않는다. 무한 모드에서 오답 베기로 체력이 0이 되면 끝나지 않은 문제도 틀린 문제로 센다.

export function questions(events) {
  const out = [];
  let open = null; // 지금 문제에서 오답 베기가 있었던 단어
  for (const e of events) {
    if (e.result === 'wrong') { open = e.word; continue; }
    if (e.result === 'perfect' || e.result === 'good' || e.result === 'miss') {
      out.push({ word: e.word, ok: e.result !== 'miss' && open !== e.word });
      open = null;
    }
  }
  if (open != null) out.push({ word: open, ok: false });
  return out;
}

export function accuracy(events) {
  const qs = questions(events);
  return { n: qs.length, ok: qs.filter(q => q.ok).length };
}

export const pct = ({ n, ok }) => (n ? Math.round((100 * ok) / n) : 0);
