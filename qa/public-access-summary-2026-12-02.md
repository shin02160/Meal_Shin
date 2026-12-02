# 공개 접근 및 하루 식사 요약 개선 — 2026-12-02

## 구현 결과
- 운영 Meal Note 호스트에서 사이트 비밀번호·Wellness 본인 확인 없이 모든 화면을 조회한다. 로그인/접속 종료 UI를 제거했다. 기존 비공개 호스트의 링크 보호는 유지한다.
- AI 하루 총평·영양·수면·컨디션·활동 등 Wellness 조회도 공개한다. 공유 식단/사진 필터, 보고서 공개 조건, 읽기 전용 엔드포인트, Origin 검사와 기존 저장 정책은 유지한다.
- 상세 접기 영역과 부모 경계선이 각각 표시되던 원인을 확인했다. 타임라인 항목 경계 하나만 남기고 요약/강사 의견 사이 중복 경계선을 제거했다.
- 하루 식사 요약을 기존 디자인 토큰의 카드로 변경했다. 식사 리듬·영양 소계를 즉시 표시하고 컨디션/활동 현황, 영양 상세 펼치기를 유지했다. 영양 소계는 연결된 항목만 포함하며 전체 식사 합계가 아님을 명시한다. 미확인과 0, 추정치를 구분한다.

## 변경 파일
- 접근: lib/auth.ts, lib/wellness-api.ts, app/api/[...path]/route.ts, app/review/[view]/page.tsx, health-access.tsx, wellness-screen.tsx, review-screen.tsx, [view]/period-screen.tsx
- UI: app/review/meal-summary-card.tsx (신규), app/review/diary.css
- 회귀: tests/integration.test.ts, nutrition.test.ts, period-review.test.ts, report-visibility.test.ts, water-api.test.ts, wellness-api.test.ts, public-access-summary.test.ts (신규)

## 검증 결과
- 단위·통합 테스트 168개 통과, 실패 0. typecheck/lint/production build 통과.
- Edge 및 WebKit: 쿠키 없는 홈/기록/개선 목표/주간/월간/식품/Wellness 7개 화면 진입, 비밀번호·접속 종료 UI 없음 확인.
- 320/360/390/430/768/1024/1440px 홈·기록·분석 화면: 가로 넘침, 고정 내비게이션, 요약 즉시 표시, 경계선 계산 스타일 검증 통과.
- 날짜 이동·직접 선택, 메모 펼치기, 상세 조회, 강사 총평 저장, 수분 프리셋/직접 입력 및 갱신 회귀 검증 통과. 브라우저 저장 검증은 격리된 모의 API에서 수행했다.
- 로딩/실패/미기록/일부 데이터 실패, 날짜 응답 경합, 글자 확대 및 화면 높이 변경 검증 통과.

## 범위와 미검증 사항
- 실제 Notion 레코드/스키마, 운영 환경변수를 변경하지 않았다. 기존 인증 환경변수는 호환성을 위해 보존한다. AUTH_STORE는 기존 쓰기 보호에도 사용되므로 제거하지 않는다.
- 운영 배포는 수행하지 않았다. 실제 운영 URL의 무인증 조회와 신규 AI DB의 앱 토큰 읽기는 배포 후 검증 대상이다.
- 브라우저는 로컬 프로덕션 빌드 + 격리 모의 데이터로 검증했다. 실제 iOS/Android 기기 및 키보드 동작은 직접 검증하지 않았다.
- 과거 QA 문서의 본인 전용 설명은 본 요청으로 변경되며 이 문서가 현재 공개 접근 정책이다.
