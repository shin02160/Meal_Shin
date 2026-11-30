# 모바일 하단 내비게이션 수정

## 원인 점검
기존 구조는 문서 스크롤 위에 position:fixed/bottom:0 메뉴를 겹친 방식입니다. 메뉴는 헤더 내부에 있고 콘텐츠에 104px+safe-area 하단 여백을 주었습니다. 메뉴와 콘텐츠가 독립 영역으로 분리되지 않아 콘텐츠가 메뉴 뒤로 지나갑니다. viewportFit 및 VisualViewport 높이/offset 처리가 없었습니다.
수정 전 Edge/WebKit 일반 스크롤 측정은 y=0/700/최하단 모두 메뉴 bottom=844px로 고정되었습니다. 조상 transform/filter/contain은 none, overflow-y는 visible, 이중 세로 스크롤은 없었습니다. 따라서 메뉴가 실제 기기 화면 중간으로 이동하는 직접 원인을 재현·확정한 것은 아닙니다. 이전 full-page 캡처에 고정 메뉴가 중간에 찍히는 현상은 실제 viewport 스크롤과 구분해야 합니다.

## 조치
- DiaryShell 공통 컴포넌트: 상단 브랜드 / minmax(0,1fr) 콘텐츠 스크롤 / 독립 하단 메뉴의 3행.
- 모바일 최상위 셸을 viewport에 고정. 메뉴 자체는 static grid 행이므로 콘텐츠에 겹치지 않습니다. z-index 상향 없음.
- 100vh는 구형 fallback, 실제 height는 100dvh 및 VisualViewport.height. resize/scroll 시 높이와 offsetTop 갱신, pinch zoom 시 강제 크기 보정 해제.
- 모바일 콘텐츠만 overflow-y:auto, 셸/body 문서 스크롤 제거. 표/사진 등 기존 필요한 내부 가로 스크롤 유지.
- Safe Area: viewport-fit=cover, 상단/좌우/하단 소유 영역별 적용.
- 기존 104px 메뉴 보상 여백 제거. 콘텐츠 마지막에 일반24px 여백만 적용.
- 모바일 브랜드 헤더와 메뉴는 유지되고 콘텐츠 영역이 스크롤됩니다. 데스크톱은 원래 문서 스크롤과 상단 메뉴를 유지.
- 오늘/기록/식사 상세/목표/주간/월간 공통 적용. 로그인은 fixed app shell 제외.
- 디자인 토큰/색상/API/Notion/저장·평가·집계 로직 변경 없음.

## 수정 파일
- app/review/diary-shell.tsx: 공통 셸/viewport 이벤트 정리.
- app/review/diary.css: PC grid 정렬, 모바일 viewport/단일 스크롤/독립 footer/Safe Area.
- app/review/review-screen.tsx: 오늘/기록/상세/로그인 셸 연결.
- app/review/[view]/page.tsx: 목표/주간/월간 셸 연결.
- app/layout.tsx: viewport-fit=cover, 사용자 확대 유지.
- tests/diary-shell.test.ts: 메뉴가 scroller 밖에 한 번만 위치/로그인 격리 검증.
- qa/mobile-navigation-fix.md: 본 결과.

## 테스트
- 단위·통합·회귀60개 통과. ESLint/TypeScript/production build 통과(최종 테스트 추가는 앱 변경 없음).
- Edge mobile(Android 계열)/WebKit mobile(iPhone 계열) 에뮬레이션.
- 오늘/기록/목표/주간/월간: 320/390/767px × 높이650/844px × 상단/중간/최하단.
- 메뉴 bottom과 VisualViewport 하단 일치, scroller bottom과 메뉴 top 일치(오차1px 이내), 문서 scrollY=0, 단일 주 세로 scroller, 가로 넘침 없음.
- 마지막 콘텐츠의 하단이 스크롤 영역 안에 들어옴을 검증. 메뉴 아래 콘텐츠 없음.
- VisualViewport.height=420/offsetTop=30 이벤트를 모의 주입해 크기/위치 보정 및 원복 검증.
- 의견 입력→화면844→450 축소→blur→844 복원 시 입력 유지, 샘플 API 저장 통과.
- 메뉴로 기록→분석 이동 정상. PC1440에서는 셸 fixed 아님/콘텐츠 auto scroll 아님/가로 넘침 없음.
- 주간 모바일 최하단 및 PC1440 캡처 육안 확인. 캡처는 샘플 데이터만 사용.

## 캡처
[수정 전 주간 중간 스크롤](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nav-before-weekly-700.png)
[수정 후 주간 최하단](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nav-after-weekly-bottom.png)
[수정 후 PC](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nav-after-weekly-desktop.png)
같은 디렉터리에 home/records/goals/weekly/monthly 각각 top/bottom/desktop 총15장.

## 검증 제한
실제 iOS/Android 하드웨어 없음. 실제 주소창 확장·축소 애니메이션, OS 소프트웨어 키보드, 홈 인디케이터 safe-area 값, pinch zoom 및 스크린리더는 미검증. 주소창/키보드 테스트는 viewport 크기 변경과 이벤트 모의 검증이며 물리 기기 완료로 간주하지 않습니다. 운영 로그인 뒤 실제 데이터 화면 검증 및 실제 Notion 쓰기는 수행하지 않았습니다.

