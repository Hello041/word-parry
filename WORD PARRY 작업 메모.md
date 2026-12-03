# WORD PARRY 작업 메모

Dec 3, 2026 · @김정효

제출하지 않는 개인용 메모다. 마감은 12월 5일(토) 23:55.

## 일정

번호는 개발 스펙의 구현 순서 번호다.

| 날짜 | 할 일 | 끝났을 때 상태 |
| --- | --- | --- |
| 12/3 (목) 오후\~밤 | 1 뼈대와 배포, 2 단어 데이터 | 배포 URL에서 데모가 열리고 DB에 단어 300개 |
| 12/4 (금) | 3 데일리 핵심, 4 기록과 랭킹, 5 튜토리얼. 동기 몇 명에게 플레이 테스트 | 필수 흐름 완성: 처음 방문 → 튜토리얼 → 데일리 → 결과·랭킹 |
| 12/5 (토) 오전 | 6 무한 모드와 단어장, 7 점수 검증 (되는 만큼) | 기능 동결, 이후 코드 변경은 버그 수정만 |
| 12/5 (토) 오후 | 스터디·회고 문서, 발표 영상 녹화 | 21시까지 제출물 완성 |
| 12/5 (토) 21:00\~23:55 | 최종 확인, 제출 | 23:55 전에 제출 완료 |

## 체크리스트

**오늘 준비**

- [x] DB 확정: Neon
- [x] GitHub 저장소 만들기
- [x] Vercel에 저장소 연결, 첫 배포 URL 확인
- [x] Neon 프로젝트 만들고 연결 주소를 Vercel 환경 변수에 넣기 (저장소에는 넣지 않기)
- [ ] TSL 단어 300개 고르고 한글 뜻 검수

**제출물**

- [ ] ① 기획 문서: WORD PARRY PRD
- [ ] ② 개발 스펙: WORD PARRY 개발 스펙
- [ ] ③ 스터디 문서: 몰랐던 것 → 공부한 방법 → 적용과 결과
- [ ] ④ 회고 문서: 어려움과 해결, 배운 점, 남은 한계
- [ ] ⑤ 배포 URL (다른 기기·LTE에서 접속 확인)
- [ ] 발표 영상: 문제와 기획 → 스펙 문서 → 배포 URL에서 완료 조건 시연 → 변경과 회고

**제출 직전**

- [ ] 배포 URL에서 데일리 한 판, 랭킹 조회가 되는지
- [ ] 문서의 링크가 전부 열리는지, 공유 설정이 되어 있는지

## 스터디·회고 소재

지금까지 나온 것들이다. 구현하면서 막히거나 바꾼 것을 아래에 계속 추가한다.

**스터디 (몰랐던 것 → 공부한 방법 → 적용)**

| 몰랐던 것 | 공부한 방법 | 적용과 결과 |
| --- | --- | --- |
| 게임 "손맛"을 만드는 원리 | sakurai-skill(사쿠라이 마사히로 영상 요약)로 데모 리뷰 | 히트스톱 중 맞은 쪽 떨림, 흑백 플래시, 흔들림 감쇠, 칼 자세의 예비·후속 동작 적용 |
| 코드로 픽셀 이펙트 만들기 | pixelfx 라이브러리의 렌더-확인-수정 방식 | 패링·크리티컬·불꽃·연기 4개 적용. 캐릭터보다 커서 가리는 문제 발견 |
| 단어를 기억에 남기는 방법 | 인출 연습 연구 (Karpicke & Roediger, 2007) | 데일리 10개 × 4바퀴, 비슷한 간격 반복 |
| 무료로 쓸 수 있는 단어 목록 | TSL과 라이선스(CC BY-SA 4.0) 확인 | 출처 표기하고 300개 사용 |
| 무료 DB의 차이 | Supabase와 Neon 무료 플랜 비교 | Supabase는 7일 비활성 시 일시정지 → 자동으로 깨어나는 Neon 선택 |

**회고 (판단과 변경)**

- 주제 변경: PARRY 60(여가)은 "그냥 다른 게임 하면 되지 않나"에 약해서, 같은 엔진에 학습을 더한 WORD PARRY로 전환
- 60초 제한 → 데일리 4바퀴 + 무한 모드: 외우던 단어가 시간 때문에 끊기는 문제
- 이펙트 크기 피드백: 폭발이 주인공을 가림, 적 등장 위치가 안 보임, 베기가 티가 안 남. 수정해봤다가 이전 버전으로 되돌림
- 탄속: 거리에 따라 변하던 속도를 고정 속도로, 판정을 시간에서 거리(원) 기준으로 변경
- 배포: 이미 배운 Vercel을 선택해 막혔을 때 혼자 해결할 수 있게 함
- (12/3, F-17) 데모 옮기기: 데모가 claude.ai 아티팩트 한 파일(HTML·CSS·JS·pixelfx 합본)이라 그대로 내려받을 수 없었음 → 내용을 읽어 `index.html`(화면), `js/pixelfx.js`(이펙트), `js/game.js`(게임)로 나눠 옮김. 이후 기능 수정은 `game.js`만 건드리면 됨
- (12/3, F-17) pixelfx는 npm에 없음(404) → 데모에 쓰던 번들 파일을 `js/pixelfx.js`로 그대로 두고 MIT 출처 주석 유지. 옮긴 뒤 이펙트 4개(parry, crit, spark, poof)를 Node에서 그려 픽셀이 찍히는지 확인
- (12/3, F-17) 모바일 확대 방지: 데모에 없던 `maximum-scale=1, user-scalable=no`, `touch-action:manipulation` 추가 (스펙 F-17 "확대·스크롤 방지")
- (12/3) DB 스키마: 튜토리얼 단어 10개를 `words.set_no = 0`으로 넣기로 함(스펙은 1~30만 적혀 있음). 랭킹 "기기·날짜당 1판"은 부분 고유 인덱스(`where mode='daily' and counted`)로 DB가 직접 막게 함
- (12/3) 배포 구성: 13주차 강의는 Vercel(화면) + Render(Node 서버) + Neon(DB) 3개였음 → 서버를 Vercel 서버 함수(`/api`)로 만들어 2개로 줄임. 화면과 API가 같은 도메인이라 CORS·API 주소 설정이 필요 없고, Render 무료 플랜의 잠들기(첫 요청 지연)도 피함
- (12/3, 단어 데이터) TSL은 단독 목록이 아니라 NGSL(기초 2,809개) 위에 얹는 1,250개라서, 빈도순 상위에 `mister`, `e-book`, `o'clock`, 시험 지시문 용어(`infer`, `distractor`), 너무 쉬운 단어(`sandwich`, `birthday`)가 섞여 있었음 → 이런 단어를 빼고 빈도순 300개 선택(`TSL_12_stats.csv` 순위 기준). 세트 1이 가장 자주 나오는 단어
- (12/3, 단어 데이터) 한글 뜻이 겹치면 데일리에서 정답과 함정을 구분할 수 없음 → 검사 스크립트로 중복 뜻 3쌍(goods·merchandise "상품", brochure·directory "안내 책자", car·automobile "자동차")을 찾아 고침. 뜻 300개는 AI 초안이라 직접 검수 필요

## 링크 모음

| 항목 | 용도 |
| --- | --- |
| [WORD PARRY PRD](https://claude.ai/artifact/GjdTrkdXC4uMs53r89RZDh) | 제출 ① |
| [WORD PARRY 개발 스펙](https://claude.ai/artifact/9K4SctiZipb81XbaixHPSZ) | 제출 ② |
| [WORD PARRY 데모](https://claude.ai/artifact/9NStrargya9xqJ5wxGVyJ9) | 구현 시작점 |
| [PARRY 60 데모](https://claude.ai/artifact/EsaZ1vDFCwmDHzNVyGF4Jo) | 이전 주제, 회고용 |
| [PARRY 60 추가 기획·디자인 요소](https://claude.ai/artifact/9E2LcD7xVh4ieCZEhpMP5i) | 피드백 메모, 회고용 |
| [The TOEIC Service List](https://newgeneralservicelist.com/toeic-service-list) | 단어 출처 |
| [Neon 문서](https://neon.com/docs/introduction) | DB |
| [Vercel Hobby 플랜](https://vercel.com/docs/plans/hobby) | 배포 |
