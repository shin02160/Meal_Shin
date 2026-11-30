# 분석 탭 v3 디자인 적용 기준

첨부 [v3 명세](../docs/Meal_Note_Analysis_Design_Codex_Spec_v3.md)는 [B단계 v2](../docs/Meal_Note_Phase_B_Codex_Spec_v2.md)에 추가 적용한다. 대화에 제공된 모바일·PC 시안은 정보 위계 참고이며 장식 그림, 검색·알림, 신규 메뉴, 모바일 4열 KPI는 추가하지 않았다.

`DESIGN_SYSTEM.md`의 v1.1 보라색 값은 과거 MVP 기준이다. 현재 실행 코드의 `diary.css` 및 `phase2.css`에 있는 로즈 브랜드·아이보리 Editorial 토큰을 우선했다. 전역 배경/기존 탭의 토큰 값을 변경하지 않았다. 신규 스타일은 분석 컴포넌트와 `.analysis-v3` 범위에서 적용한다.

## 토큰 매핑

| 역할 | 실제 재사용/추가 토큰 | 실행값·적용 |
|---|---|---|
| 배경 | 기존 `--bg` | `#faf7f2` 유지 |
| 표면 | 기존 `--surface` | `#fffdf9`, KPI |
| 보조 표면 | 기존 `--alt`, `--soft` | `#f3ece3`, `#ede3d6` |
| 브랜드 | `--analysis-brand`, `--analysis-brand-strong` | 현재 헤더/메뉴의 `#b64c68`, `#943951`을 분석 역할 토큰으로 추가. 활성 주간/월간·포커스 |
| 제목/본문/보조 | 기존 `--ink`, `--body`, `--muted` | `#342d27`, `#51483f`, `#71665c` |
| 긍정 | `--analysis-positive:var(--success)` | 기존 `#4d7555` |
| 주의 | `--analysis-attention` | 추가 역할 `#904e48`. 미달/오류 텍스트·그래프 |
| 상태 배경 | `--analysis-positive-soft`, `--analysis-attention-soft`, `--analysis-checking-soft` | `#edf2e9`, `#f8e8e7`, 기존 soft |
| 수분 | `--analysis-water:var(--water-ink)` | 기존 `#2e6a7b`. 추가 수분 판단/차트를 만들지 않음 |
| 경계/조작 경계 | 기존 `--border`, `--analysis-control:var(--field)` | 구분선 `#e4dbd0`, KPI·기간/그래프 조작 경계 `#8a796b` |
| 간격 | `--analysis-space-1`~`6` | 4/8/12/16/24/32px, 기존 간격 척도 유지 |
| Radius | `--analysis-radius:var(--radius-control)` | 기존 12px |
| 터치 | `--analysis-touch` | 44px |
| 페이지 제목 | 기존 MealEditorial 세리프 | 모바일 28px / PC 36px |
| 섹션/항목 | `--analysis-section`, `--analysis-item` | 모바일 20/16px, PC 22/17px |
| 본문/보조 | `--analysis-body`, `--analysis-small` | 모바일 14/12px, PC 15/13px, line-height 1.7 |
| KPI 수치 | `--analysis-value` | 모바일 28px, PC 32px |

컴포넌트별 색상은 토큰을 참조한다. 계산된 막대의 너비·기준선 위치만 CSS 사용자 속성으로 전달한다. 데이터가 없을 때 0% 막대를 꾸며내지 않는다.

## 대비·상태

| 텍스트/배경 | 대비 | 기준 |
|---|---:|---|
| 브랜드 / surface | 4.89:1 | 일반 텍스트 AA |
| 긍정 / 긍정 배경 | 4.63:1 | 일반 텍스트 AA |
| 주의 / 주의 배경 | 5.25:1 | 일반 텍스트 AA |
| muted / alt | 4.77:1 | 일반 텍스트 AA |
| accent-hover / soft | 7.57:1 | 일반 텍스트 AA |
| field / bg | 3.91:1 | 주요 경계 3:1 |

달성·미달·잠정·판단 보류·검증 중·오류를 아이콘과 텍스트로 구분한다. 원본 계산 지표와 실제 저장된 사용자/강사 확정 평가는 구분하며 화면 상태가 Notion을 확정하지 않는다.

## 컴포넌트·반응형

- `AnalysisNavigator`: 중앙 기간 1회, ISO 주차 보조 표기, 이전/다음, 접힌 직접 날짜 선택. 공통 `Disclosure`, `DiaryIcon` 재사용.
- `MetricCard`: 제목/수치/1~2줄 보조와 접힌 산출 근거. 390px 2×2, 320px 1열. PC도 반폭 가용 폭에 맞춰 2열.
- `AnalysisStatus`, `ComparisonBars`: 재사용 상태와 25% 기준선. 미확인과 실제 0을 구분. 소스 및 분모를 함께 표시.
- `GoalReading`: 목표/실제/상태/해석 및 각각의 단백질·채소 존재 횟수. 기존 개선 목표 접근 링크 유지.
- `StoredAnalysisItems`: 명시적 제목/독립 강조/목록을 항목으로 표현. 명시적으로 라벨이 있는 근거·해석·실천·측정 필드는 구분한다. 라벨 없는 레거시 문장은 의미를 추측해 분할하지 않고 전문을 보존한다.
- `CoachAnalysis`: 명시된 강사 요약/AI 해석·분류 라벨 구분. 일별 원문과 작성·확정 이력 기능은 기존 컴포넌트 사용.
- `DiaryShell`의 모바일 헤더/독립 스크롤/하단 내비게이션/safe-area 유지. PC는 같은 DOM 순서에서 KPI/목표, 긍정/개선, 강사/실천 2열. 기존 앱의 네 메뉴 외에 메뉴를 추가하지 않는다.
- `Disclosure`, `ReportBody`, `ReportMarkdown`, `FeedbackMessage` 재사용. 상세 기본 접힘·aria-expanded·표 내부 가로 스크롤 유지. 본문 말줄임/행 수 제한을 추가하지 않았다.

## 증적과 제약

[구현·QA 보고](../qa/analysis-v3-2026-11-30.md)를 따른다. 가상 샘플만 디자인 화면에 사용했다. 320/375/390/430 및 1024/1280/1440px Chromium, CSS 200% zoom, 키보드 조작은 검증했지만 iOS Safari·Android Chrome 실기기는 미실행이다.
