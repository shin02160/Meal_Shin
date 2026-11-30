# Meal Note B+C 리뉴얼 — 1차 구현 계획

작성: 2026-11-30. 범위: 홈·일별 식사 기록·식사 상세. 운영 배포와 Notion 쓰기는 제외한다.

## AS-IS / TO-BE

| 영역 | AS-IS | 1차 TO-BE |
|---|---|---|
| 진입 | / → /review, 일별 목록·총평·수분의 긴 화면 | / → /review/home, 요약 홈을 추가하고 /review 기록 경로 유지 |
| 홈 | 별도 화면 없음 | 날짜·인사·작은 토끼, 오늘의 식탁, 완료 식사 시간, 기존 수분 요약, 활성 목표 전체, 해당 날짜 총평 |
| 식사 기록 | 동일 크기 카드 반복, 원문·사진·총평 혼합 | 시간순 타임라인, 상세 이동, 사진·접힌 메모, 기존 총평과 수분 기능 유지 |
| 식사 상세 | 사진 갤러리만 존재 | /review?date=…&meal=… 직접 링크, 대표 사진·확대·음식 원문·시간·접힌 메모 |
| 시각 체계 | SUIT·보라·피치·세이지 카드 | 범위 지정 B 토큰, Pretendard, 크림·더스티 핑크, 선과 여백, 사진 중심 |
| 분석 | 기존 주간·월간 화면 | 기존 화면 유지. C Wellness Atelier는 디자인 검토 이후 별도 확장 |
| 데이터 | meals/reviews/water/goals API, Notion 서버 어댑터 | 동일 API·서버 계약, 클라이언트 표시와 탐색만 변경 |

## 라우트·데이터 연결

- /review/home?date=YYYY-MM-DD: 기존 ReviewScreen의 인증·일별 조회를 재사용한다.
- /review?date=YYYY-MM-DD: 기존 식사 조회, 일별 총평 읽기/수정/저장, 수분 기록을 유지한다.
- /review?date=YYYY-MM-DD&meal=ID&from=home: 당일 공유 조회 결과 내 ID로만 상세를 선택한다. 별도 비공개 원본 조회 없음.
- /api/meals?date=…: Meal의 foods/sharedNote/mealNote/images/startAt/endAt/displayDuration만 사용한다.
- /api/reviews/…: 기존 총평과 작성 상태. 작성자 데이터가 없으므로 강사 이름이나 발언을 생성하지 않는다.
- /api/water?date=…: 기존 summary와 설정을 표시한다. 180mL 프리셋·목표·음료 정책은 유지한다.
- /api/goals: Tracker 조회 결과에서 진행중/유지 전체를 표시한다. 수분 관리 시작일 전 제외 규칙 유지.
- 주간·월간·목표 기존 경로를 유지하며 홈에서도 접근 가능하게 한다.

## 토큰·컴포넌트

- diary.css의 .diary-app 범위에서만 B 팔레트·간격·표면·입력 토큰을 적용한다.
- 본문 Pretendard 로컬 WOFF2 + 기존 SUIT/시스템 폴백. 브랜드의 작은 serif 포인트는 시스템 serif 폴백 사용.
- 4/8/12/16/24/32/48px 리듬, 버튼 44px, 사진 12px·표면 16px, 150~220ms 전환, reduced-motion 유지.
- DiaryNav / DiaryDateNavigator / DiaryIcon / DiaryHome / MealTimeline / MealDetail / MealPhoto를 분리한다.
- 사진 확대는 기존 native dialog 동작(ESC·닫기·이전/다음)을 재사용·정리한다. 이미지 없음과 로드 실패 상태 제공.
- 변경 대상: app/page.tsx, app/layout.tsx, app/review/page.tsx, app/review/review-screen.tsx, app/review/review-header.tsx, app/review/[view]/page.tsx, 신규 diary 컴포넌트·스타일, 필요한 읽기 전용 표시 헬퍼와 테스트, 폰트·라이선스, 본 계획과 QA 보고서.

## 구현 순서

1. 기존 화면의 PC·모바일 기준 캡처. 샘플 QA 데이터 사용을 화면에 명시한다.
2. 범위 지정 토큰·공통 탐색/날짜/아이콘/사진 컴포넌트.
3. 홈의 식탁·기간 유효 시간·수분·전체 활성 목표·총평.
4. 일별 타임라인 및 식사 상세 직접 링크. 메모 기본 접힘, 원문 보존.
5. 320/375/390/768/1024/1440px 실제 브라우저 캡처·기능 테스트.
6. 테스트·lint·typecheck·build 및 명세 반영/미검증 항목 보고.

## 유지·제외

음식 생성·수정·삭제는 Notion에서만 한다. 식사 메모는 공유된 일별·상세에만 표시하고 주간·월간 분석/AI 입력으로 보내지 않는다. 없는 칼로리·영양소·섭취 비율·건강 점수·작성자·목표 관계를 만들지 않는다. 캘린더·새로운 기록 입력·타이머는 추가하지 않는다. 강사 승인 단계를 추가하지 않는다. 다른 Universe 서비스는 수정하지 않는다.

기존 승인 전 데이터 제약(11/28 비공개 식단 연결 평가)은 변경하지 않는다. 실서비스 데이터는 디자인 샘플에 쓰지 않는다. 운영 데이터 연동은 서버 계약 회귀 테스트와 기존 검증을 기준으로 보존하며 직접 운영 쓰기는 하지 않는다.
