# Meal Note Wellness UI/UX 통합 개선 — 구현·검증 보고

> 후속 변경: AI 하루 총평은 외부 ChatGPT 작성·Notion 저장·웹 조회 전용으로 변경되었습니다. 아래 AI 생성 인수 기준은 이전 설계의 기록이며 최신 범위는 [외부 AI 조회 보고서](external-ai-read-2026-12-02.md)를 따릅니다.

2026-12-02 KST / 시작 HEAD `5fce863` / 운영 배포하지 않음.

## 구현 결과와 범위

- 홈: 공통 공개 read model의 식사·수분·카페인·수면 요약 4개, 같은 날짜 섹션 링크, 활성 목표 3개 미리보기와 전체 개수·당일 평가. 기존 토끼와 실제 사진/placeholder 유지.
- 기록: DOM 및 모바일 순서 `식사(강사 의견 포함) → 수분 → 카페인 → 수면 → AI 하루 총평`. 식사별 컨디션 1회, 하루는 통계만. 기존 강사 PUT/충돌/초안 보존, 명시적 작성/수정 버튼. AI와 다른 영역.
- 분석: 기존 확정 보고서·강사/사용자 의견 보존. 현재 공개 원본의 식사시간/달성비율·수분·카페인·수면·활동 지표, 날짜별 추세와 텍스트 대체, 전체 활성 목표 현황. 기존 버전 정책 유지.
- 공통: 의미별 카드/섹션, native Disclosure, scoped tokens, 사진 높이·공백 축소, 해시 앵커 보존. 기존 단일 모바일 scroller/내비게이션 구조 유지. 수분 저장/창 복귀 시 읽기 모델 재조회.
- AI 하루 총평: 미연결 준비 상태 UI와 owner-only API 계약, 입력 지문/수치·근거 검증 계약을 준비했다. 실제 생성·저장·lock·예약 서비스는 미구현/승인 대기이다. 준비 상태를 분석 결과로 꾸미지 않는다.

## 정책 충돌 처리

MD 기능/데이터 계약이 목업보다 우선한다. 최근 사용자 명시 요청인 컨디션·활동·수면·카페인 공개 조회를 유지한다(사이트 접속 비밀번호는 유지). 신규 AI 본문·운동·체형은 본인 확인 유지. 제거 요청된 Notion 원본 링크는 복원하지 않는다. 목업 음식 사진·135mg·가상 총평·목표 달성률을 하드코딩하지 않았다. 실제 코드 폰트는 Pretendard이며 MD의 SUIT 언급보다 현재 코드 토큰을 보존했다.

## UI/DQ 추적

| ID | 확인된 AS-IS 원인 | 변경 결과 / 파일 |
|---|---|---|
| UI-01 | 홈에 수면 read model 없음 | home-wellness + wellness-summary의 공통 수면 요약 |
| UI-02 | 홈 카페인 요약 없음 | 음료 mg/건수/미확인 카드, 수분과 분리 |
| UI-03 | goals 전체 설명 map | 최대3개 제목/전체개수/당일 평가, 목표 상세는 전체 |
| UI-04 | 식사 패널과 하단 rows 재렌더 | DayPhase2Provider 공유, 하루 summaryOnly |
| UI-05 | 총평이 aside, 영양/컨디션 수분 아래 혼재 | 식사 내 강사 의견, DOM 01~05 재배치 |
| UI-06 | readFeelings 분모가 모든 shared meal | 주식사 분모 및 명시적 응답 분리 |
| UI-07 | 중복 수면 날짜/제목, 분 단위만 출력 | 공통 durationText + sleepClock, 구간/실제 분리 |
| UI-08 | 카페인 전체 접힘·영양 라벨 기술적 | 카페인 요약 상시, 상세 접힘·영양 정보 라벨 |
| UI-09 | 큰 사진/패널 여백·마지막 타임라인 선 | 사진 높이 제한, 기존 토큰 간격, 마지막 선 정리 |
| UI-10 | ISO fetchedAt/반복 읽기전용/집계 문구 | 기본 문구 제거·의미 있는 설명은 도움말 |
| UI-11 | 일반 anchor hash도 초기화됨 | token 해시만 제거·앵커 유지/scroll margin. 상단 잘림 자체는 재현 미확정, 실제 기기 검증 남음 |
| UI-12 | 신규 패널 개별 markup | WellnessMetric/Section/MetricTrend + 기존 Disclosure |
| UI-13 | 별도 Wellness 진입 위주, 분석에 수면 KPI 부재 | 공개 요약 6지표·추세·수면 상세·목표 연결 |
| DQ-01 | 커피/간식 분모 포함, 포만감만 있어도 컨디션 응답 | 유효 컨디션 선택만 응답, 주식사 relation 범위 |
| DQ-02 | 활동률에 응답 분모/커버리지 맥락 부족 | 실천율과 응답수/주식사수, 평균 시간 별도 |
| DQ-03 | 홈 미연결/episode 평균 단위 | 같은 수면 어댑터·KST 기상일, 유효 구간 일별 합산 후 평균 |
| DQ-04 | latest timestamp가 미확인 음료도 포함 | 카페인 확인/추정 포함 최신시각 분리, 0/null/스냅샷 보존 |

## 실제 Notion 확인 (읽기 전용)

기존 10개 data source 스키마 fetch 성공. Meal & Feeling의 12/2 아침: `배부름`, `편안함`, `활동함`, 만족도/활동 시간 null. 원본 키가 mealId 형식임을 확인해 읽기 별칭 호환. Sleep Log의 12/2: UTC 12/1 15:00~20:10 = KST 00:00~05:10, 만족도2, 실제 수면 null 확인. 이 데이터를 디자인 캡처에 사용하지 않았다. 앱 REST의 실제 토큰·운영 로그인으로 신규 read model 전체를 조회한 것은 아니며 connector 검증과 구분한다. DB/원본 데이터 변경 없음.

## 검증 결과

- 전체 `npm test`: 157 PASS, 0 FAIL. 기존146 + 신규11. `qa/uiux-unit-results.txt`.
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check` 통과(최종 확인 결과 기준).
- Edge + WebKit mock API 브라우저: 홈/기록/주간/월간×7개 폭, top/bottom·날짜 이동·직접 선택·수면 앵커·요약/상세·목표3/전체6·총평 수정 저장·수분 프리셋5/직접 입력·저장 후 갱신·미기록/부분실패/오류/지연·200% 폰트·500/650/844px 높이 변화 PASS.
- native 키보드/VoiceOver/TalkBack/실제 iOS·Android는 미검증. WebKit은 실제 iPhone 하드웨어 검증이 아니다. 200%는 폰트 확대 검증이다.
- 로컬 proxy의 Host 매핑에서 발생하는 `_rsc ... access control checks` 경고만 QA에서 분리했다. 그 외 pageerror는 검증 실패로 처리했다. 운영 브라우저에서 동일 경고가 없다는 주장은 하지 않는다.
- 상태 캡처 중 loading 파일은 지연 응답 후 정상 화면이다. 로딩 순간 캡처라고 주장하지 않는다.

## 캡처 및 비교

[PC/모바일 검토 갤러리](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/meal-note-uiux-review.html). 모두 샘플 표시. 홈/기록/주간/월간 390·1440px, 모바일 웰니스/수면, 홈 상태별 캡처. AS-IS는 이전 단계 캡처를 별도 비교 링크로 제공하며 동일 시점 fixture 전후 비교로 오인하지 않는다.

## 60개 인수 기준 결과

PASS는 아래에 명시한 단위·mock 브라우저 범위의 통과이다. 운영 실데이터/실제 기기까지 통과를 뜻하지 않는다. BLOCKED는 신규 저장소 승인·연결이 필요한 실생성 경로이다. NOT RUN은 구현되어도 추가 수동/경쟁 검증이 필요한 항목이다.

| ID | 상태 | 검증 유형 및 결과 / 한계 |
|---|---|---|
| AC-H01 | PASS | 310분/만족도2/null 단위+공통 SleepSummary 사용. 홈→같은 날짜 수면 앵커 브라우저 PASS (브라우저 캡처는 별도 샘플). |
| AC-H02 | PASS | null/0 및 카페인 미확인 단위 PASS. 홈 브라우저는 확인/추정 카페인 샘플 표시도 검증. |
| AC-H03 | PASS | 홈 3개 미리보기·전체6개 링크 브라우저 PASS, 상세 목표 전체 노출 기존 회귀 PASS. |
| AC-H04 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-H05 | PASS | 이전 날짜 800ms/새 날짜20ms 지연 mock에서 날짜 전환 후 과거 수치가 덮어쓰지 않음을 Edge/WebKit 검증. Abort/path 상태 격리. |
| AC-R01 | PASS | 식사→강사 의견→수분→카페인→수면→AI DOM 순서 Edge/WebKit PASS. |
| AC-R02 | PASS | 식사별 컨디션 1회 렌더·커피 무기록 숨김·하루 집계만 별도, 브라우저 PASS. |
| AC-R03 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-R04 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-R05 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-R06 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-R07 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-R08 | PASS | 명시적 수정 버튼·숨김 textarea·기존 PUT 저장 mock 브라우저 PASS; 실제 Daily Review 쓰기 없음. |
| AC-R09 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-R10 | PASS | 빠른 추가 5개·물180mL·직접190mL mock 브라우저 PASS. 기존 236.5mL/473mL/651mL/190mL 정책 단위 및 저장 회귀 PASS. |
| AC-D01 | PASS | Notion 어댑터 mock에서 아침+커피+비공개 식사 → 응답 1/1 통합 테스트 PASS. |
| AC-D02 | PASS | 활동함1/안함1/미기록1 → 실천50%, 응답2/3, 평균10분 테스트 PASS. |
| AC-D03 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D04 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D05 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D06 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D07 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D08 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D09 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D10 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D11 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D12 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D13 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-D14 | PASS | mealId 키 별칭 읽기 호환·관계 우선 테스트, 중복 원본 거부 기존 회귀 PASS. |
| AC-P01 | PASS | 주간 현재 공개 지표·수면/수분/카페인 상세 Edge/WebKit 브라우저 PASS. 기간 상한은 오늘까지. |
| AC-P02 | PASS | 월간 Edge/WebKit 브라우저+기존 월/윤년 기간 유틸 단위 테스트 PASS. |
| AC-P03 | PASS | 텍스트 대체 포함 막대 추세, null gap·0 구분 단위 테스트 PASS. |
| AC-P04 | PASS | 3식사 12/17/15분 → 전체 평균44/3분, 음료 제외 테스트 PASS. |
| AC-P05 | PASS | 기존 waterPeriodSummary 정책 유지. 달성·평가 가능 분모 표시, 수분 집계 단위 회귀 PASS. |
| AC-P06 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-P07 | PASS | 기존 저장 보고서 공개/원문/확정/버전/재검토 테스트 및 분석 브라우저 회귀 PASS. 신규 지표는 별도 현재 조회. |
| AC-A01 | BLOCKED | UI/원본 분리 및 계약 테스트 PASS. 신규 AI DB/실제 저장 경로 미승인. |
| AC-A02 | BLOCKED | 중간/완료 계약 단위 테스트 PASS. 실제 분석 생성은 DB/모델 연결 전 BLOCKED. |
| AC-A03 | BLOCKED | 빈 입력 계약 거부 PASS. 실생성 요청은 미연결 API 503으로 차단. |
| AC-A04 | BLOCKED | metric/source ID 검증 계약 PASS. 자유 문장 수치 검증·모델 실응답 검증 미구현. |
| AC-A05 | BLOCKED | 실제 lock/idempotency 저장 서비스는 승인 후 구현 대상. 현재 생성 503, 원본 쓰기 없음. |
| AC-A06 | BLOCKED | canonical fingerprint/stale 계약 PASS. 실제 저장 성공본과 원본 변경 연동은 미연결. |
| AC-A07 | BLOCKED | 성공본 보존 계약 PASS. 모델/Notion 저장 오류 복구 운영 경로는 미연결. |
| AC-A08 | PASS | 미연결 준비 상태 UI + owner-only GET unavailable, POST 503 API 테스트 PASS. |
| AC-A09 | PASS | scheduler/자동 시간/생성 버튼 없음. 수동 생성 운영 서비스도 승인 전 차단. |
| AC-A10 | BLOCKED | 신규 DB 미생성으로 저장 후 실재조회 검증 불가. |
| AC-G01 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-G02 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-X01 | PASS | Edge/WebKit, 홈/기록/주간/월간×320/360/390/430/768/1024/1440에서 문서·scroller overflow 검사 PASS. |
| AC-X02 | NOT RUN | Edge/WebKit 7개 폭 top/bottom 및 앵커 PASS. 실제 iOS safe-area/주소창 수동 검증 NOT RUN. |
| AC-X03 | NOT RUN | 200% 폰트·500/650/844px 높이 복원·textarea focus PASS. OS 소프트 키보드/실제 기기 수동 검증 NOT RUN. |
| AC-X04 | NOT RUN | native details, aria-expanded/controls, 텍스트 추세 대체 단위 검증 PASS. 실제 스크린리더 낭독 NOT RUN. |
| AC-X05 | PASS | 주요 홈/기록에 조회시각 UTC·읽기전용 반복 제거, 집계 안내 접힘. 수면/카페인 의미 있는 정확도 유지. |
| AC-X06 | PASS | 현재 실제 Pretendard 기반 토큰/토끼 유지. 명세 SUIT 언급은 코드와 차이가 있어 폰트 임의 교체 없음. 샘플 PC/모바일 캡처 검토. |
| AC-S01 | PASS | 최근 사용자 공개 승인에 따라 컨디션/활동/카페인/수면은 사이트 접속자 조회 허용. 운동·체형·신규 AI는 별도 본인 확인 API 테스트 PASS. |
| AC-S02 | NOT RUN | 사이트/본인 세션 분리·expiry 단위 회귀 PASS. 본인→강사 전환·뒤로가기 실제 브라우저 시나리오 NOT RUN. |
| AC-S03 | PASS | 공유 식단/사진/보고서 기존 회귀 PASS. 신규 AI·운동·체형이 summary에 포함되지 않는 projection 테스트 PASS. |
| AC-S04 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-S05 | PASS | 기존 기능 회귀 단위/통합 테스트 및 신규 wellness-uiux.test.ts 범위 검증. 운영 쓰기 테스트 없음. |
| AC-S06 | PASS | 라이브 Notion 조회만 수행. mock 외 레코드 쓰기·DB 생성·자동화 등록·운영 배포 없음. |

합계: PASS 48 / BLOCKED 8 / NOT RUN 4 / FAIL 0.

## 승인 대기 및 잔여 작업

- [신규 AI 하루 총평 DB 계획](../docs/DAILY_AI_REVIEW_MIGRATION_PLAN.md): DB1개·속성/관계/환경변수·본인 권한·수동 생성 단계·실패 복구/롤백. 생성/권한 부여/환경변수 등록/예약/배포는 미실행.
- AI 자유 문장 사실성 검증·실제 저장 멱등성/lock/재조회/성공본 보호는 아직 동작하는 서비스가 아니다. 계약 테스트만 완료했다.
- X02/X03/X04/S02 추가 검증, 실제 운영 로그인 상태의 공개 요약 호출 및 실제 기기 검증 필요.
- 식사/수분/수면/컨디션의 서버 데이터 캐시는 no-store, 날짜별 요청 abort 및 path 키 격리. Notion 외부 수정은 창 복귀/재진입 시 갱신하며 실시간 push 동기화는 제공하지 않는다.
- 기록이 없는 신규 기능을 위해 예시 값/영양 점수/가상 강사 의견을 추가하지 않았다.

## 배포·롤백

배포 승인 전 운영은 기존 5fce863을 유지한다. 승인 후 새 커밋으로 배포하고 로그인된 운영 API/화면을 읽기 전용 검증한다. 롤백은 이전 커밋 재배포로 수행하며 Notion 데이터 삭제/스키마 되돌리기는 없다.

## 변경 파일

- `app/review/[view]/period-screen.tsx`
- `app/review/[view]/review-metrics.tsx`
- `app/review/daily-ai-review.tsx`
- `app/review/diary-home.tsx`
- `app/review/diary-resource.ts`
- `app/review/diary.css`
- `app/review/health-access.tsx`
- `app/review/home-wellness.tsx`
- `app/review/hydration-total.tsx`
- `app/review/meal-diary.tsx`
- `app/review/nutrition-panel.tsx`
- `app/review/period-goal-status.tsx`
- `app/review/period-wellness.tsx`
- `app/review/phase2-health.tsx`
- `app/review/review-screen.tsx`
- `app/review/sleep-panel.tsx`
- `app/review/water-card.tsx`
- `app/review/wellness-ui.tsx`
- `docs/DAILY_AI_REVIEW_MIGRATION_PLAN.md`
- `docs/Meal_Note_UIUX_Wellness_Codex_Spec_v1.0.md`
- `lib/daily-ai-contract.ts`
- `lib/diary-display.ts`
- `lib/nutrition.ts`
- `lib/wellness-api.ts`
- `lib/wellness-contracts.ts`
- `lib/wellness-display.ts`
- `lib/wellness-phase2.ts`
- `lib/wellness-phase3.ts`
- `lib/wellness-store.ts`
- `lib/wellness-summary.ts`
- `qa/uiux-unit-results.txt`
- `qa/wellness-uiux-2026-12-02.md`
- `tests/wellness-api.test.ts`
- `tests/wellness-uiux.test.ts`

## 브라우저 재현 자료

`qa/wellness-uiux-browser.playwright.txt`는 playwright-cli run-code에 전달하는 샘플 QA 함수이다. 로컬 격리 proxy/fixture는 `%TEMP%/meal-phase2-20261130`의 `proxy.cjs`, `fixture.cjs`, `seed.json`, `run-uiux.ps1`를 재사용했다. 단독 운영 테스트 스크립트가 아니다. 최종 Edge/WebKit 결과 로그를 qa에 별도 보관한다.

## 로컬 커밋 및 저장 상태

- 데이터/계약 분리 커밋: `ced3da3`.
- UI·회귀 테스트·QA 산출물은 후속 로컬 커밋에 포함한다. 원격 푸시/배포하지 않는다.
- 추가 검증 자료: `qa/wellness-uiux-browser.playwright.txt`, `qa/uiux-msedge-result.txt`, `qa/uiux-webkit-result.txt`.
