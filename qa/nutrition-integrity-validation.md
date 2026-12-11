# Meal Note Nutrition Integrity — implementation and validation

2026-12-11 · 구현 커밋 `8fb12a2` · 기준 코드 `e3b1567` · 명세 `docs/handoff/Meal_Note_Nutrition_Data_Integrity_Codex_Spec.md`

이 문서는 공개 가능한 코드/합성 데이터 검증 결과만 담는다. 개인 식사, 실제 식품명, 실제 페이지 ID, 운영 기록 건수 및 보정 후보 목록은 포함하지 않는다. 운영 배포와 운영 데이터 쓰기는 수행하지 않았다.

## 요구사항별 결과와 원인

| 요구사항 | 결과 | 확인된 원인 / 적용 내용 |
|---|---|---|
| N-01 식품 매칭 | 구현·격리 검증 완료 | 이름 정규화가 모든 공백·문장부호를 제거하고 메뉴 커버리지를 부분 문자열로 판단했다. NFC/공백 정리/대소문자만 정리하고 정확 일치로 변경. 브랜드·부위·쌀 종류·조리 상태 충돌을 제외하며 복수 후보는 직접 선택한다. |
| N-02 기준 식품 | 구현·격리 검증 완료 | 기존 저장은 분량이 있을 때만 식품 관계를 설정했다. 분량 없이 기존 정체성을 재사용하거나 소유자가 미확인 식별 항목 생성을 선택할 수 있다. 신규 식별 항목에는 숫자·확인일·성분표를 생성하지 않는다. 기존 명시적 실제량 입력의 같은 단위 산정 기능은 회귀 검증하여 유지한다. 검증 출처의 등록/수정은 기존 Notion 관리 경로를 유지한다. |
| N-03 저장·검증 | 구현·격리 검증 완료 | 기존 영속 저널/독립 인증을 재사용. 부모→식품→섭취 단계 ID와 검증 상태 보관, 생성 전 중복 조회, 관계 재조회, 응답 유실 reconcile, 다른 요청 차단. 식품 자료 조회 전 실패는 안전한 동일 요청 재시도를 허용. 이름 수정은 기존 섭취 ID/키 유지. |
| N-04 확인 상태 | 구현·격리 검증 완료 | 수치 유무에 치우친 기존 상태에 식품 연결·구성·자료·기록 상태를 분리한 optional Intake DTO를 추가. 관계 대상의 소스/삭제 여부 확인. 미입력, 자료 조회 불가, 섭취 여부 미확인을 구분한다. |
| N-05 기존 데이터 보정 | 인벤토리·dry-run 완료 / 쓰기 미실행 | 전체 페이지네이션 및 스키마 읽기 확인. 실행 가능한 read-only 감사 스크립트와 속성별 후보/근거/위험/보존 수치 제공. 실제 후보 자료는 저장소 밖 0600 파일에만 보관. 병합·삭제·재키잉·일괄 보정은 별도 승인 대상이다. |
| N-06 UI | 구현·격리 검증 완료 | 반복되는 큰 미확인 수치 카드 대신 날짜/식사별 구성, 확인 상태를 먼저 표시. 자료 상세와 기존 숫자는 접기. 조회 실패에도 가능한 원본 메뉴를 표시하며 재시도 제공. 소유자 세션+활성화+쓰기 준비가 확인될 때만 보정 진입 링크 표시. |
| N-07 반복 메뉴 | 재사용·회귀 검증 완료 | 기존 메뉴 복사 기능 유지. 식품 정체성/식품군만 재사용하고 개인 양·단위·사진·시각·평가는 새 기록에 복사하지 않는다. 변경된 이름과 참조 식품이 다르면 확인을 요구한다. |
| N-08 분석 연계 | 구현·격리 검증 완료 | 오늘/주간/월간이 같은 구성 DTO 사용. 원본 식사 ID, 기간, 조회 시점, 자료 조회 상태/등록 범위 제공. 기존 수분/수면/컨디션 출처 분리와 확정 보고서/버전 정책 유지. 자동 재분석·스케줄 변경 없음. |

## 주요 파일과 로직

| 파일 | 주요 로직 |
|---|---|
| `lib/nutrition-integrity.ts` (신규) | `intakeIntegrity`, `sourceStatus`, `canonicalSourceKey`, `foodIdentityProperties`, `auditNutrition` |
| `lib/nutrition-analysis.ts` | `normalizedFoodName`, `exactFoodMatches`, 정확한 메뉴 커버리지, 기간 구성/출처 메타데이터 |
| `lib/food-store.ts` | `withFoodReferences`, 스키마 Relation ID 정규화, private allowlist 유지, 오류 시 원본 메뉴 fallback, nullable 레거시 응답 타입 유지 |
| `lib/nutrition-contracts.ts`, `lib/nutrition.ts`, `lib/nutrition-api.ts` | optional 상태 필드, 정규화된 식사 ID 비교, 기존 GET 계약에 자료 상태 추가 |
| `lib/nutrition-planner.ts`, `lib/nutrition-automation.ts`, `lib/food-intake-writer.ts` | 기존 pending 키 해시 규칙 유지, 비교/잠금의 키 정규화, 저장 키 원문 보존 |
| `lib/quick-record-store.ts` | 식품 단계 계획/잠금/재조회/reconcile, 동일 요청 복구, 식품 조회 1회 재사용, 기존 영양 스냅샷 재계산 차단 |
| `lib/quick-record-contracts.ts`, `lib/quick-record-service.ts`, `lib/quick-record-api.ts` | optional 구성·연결 입력 검증, 사전 조회 실패 구분, 기존 library/meal API 및 작업 저널 재사용 |
| `app/review/meal-composition.tsx` (신규) | 구성/자료/관계/기록 상태와 제공 메뉴/섭취 미확인 문구 |
| `app/review/nutrition-overview.tsx`, `nutrition-panel.tsx` | 구성 우선, 데이터 확인 상세, 기존 숫자 접기, 원본/오류/빈 상태 구분 |
| `app/review/home-wellness.tsx`, `period-wellness.tsx` | 기존 조회 훅의 재시도 연결 |
| `app/review/quick-record/quick-record-screen.tsx` | 소유자 후보 선택/미확인 생성/식품군 확인, 상세 구성 및 읽기 전용 재조회 |
| `app/review/diary.css` | 기존 `--border`, `--muted`, 본문 폰트/간격/Disclosure/DiaryShell 재사용. 새 브랜드 컬러·메뉴 없음 |
| `scripts/audit-nutrition-integrity.ts` (신규) | 스키마 확인, 전수 조회, 원본 스냅샷, 공란/중복/관계 오류 진단, 변경안 전용 0600 JSON. apply 모드 없음 |
| `scripts/nutrition-integrity-browser.mjs` (신규) | 기존/수정 React 컴포넌트의 합성 화면 비교 및 폭/재시도 검증 |
| `scripts/quick-record-browser.mjs` | 최신 세션 capability와 GET water fixture 보정, 증적 출력 디렉터리 옵션. 제품 코드 우회 없음 |
| `tests/nutrition-integrity.test.ts`, `tests/quick-record-notion.test.ts` | 명세 시나리오 및 실제 어댑터에 대한 격리 API/저널 회귀 검증 |

## QA-01~QA-30

아래 PASS는 **단위/모의 API/격리 브라우저 기준**이다. 운영 저장 성공이나 배포 승인을 의미하지 않는다. `I` = `tests/nutrition-integrity.test.ts`, `Q` = `tests/quick-record-notion.test.ts`, `R` = 기존 회귀 테스트, `B` = 브라우저 증적.

| QA | 결과 | 증적 / 확인 내용 |
|---|---|---|
| 01 동일 이름·별칭 | PASS | I/Q: NFC·공백·대소문자/검증 별칭, 기존 식품 ID 재사용 |
| 02 신규 자료 없음 | PASS | I/Q: 미확인 식별용 속성, 식품 생성 후 재조회 |
| 03 다른 부위 | PASS | I: 닭가슴/닭다리·소고기 부위 오연결 차단 |
| 04 조리법·브랜드 | PASS | I: 조리법/브랜드/쌀 종류 충돌, 복수 후보 선택 |
| 05 중량 미확인 | PASS | I/Q: 새 숫자 생성 없음, NULL 그대로 |
| 06 전부 수치 없음 | PASS | I/B: 합성 3식의 구성 표시, 숫자는 접힘 |
| 07 관계와 자료 구분 | PASS | I/B: linked + source unknown 공존 |
| 08 섭취 기록 없음 | PASS | I: 정확한 미등록 문구, 원본 메뉴 유지 |
| 09 식품 조회 오류 | PASS | I/B: 항목/식품군 보존, 오류+재조회, API 실패를 미등록으로 표시하지 않음 |
| 10 재전송 | PASS | Q: 같은 요청의 쓰기 증가 없음 |
| 11 이름·키 수정 | PASS | I/Q: 이름 변경 후 동일 Intake ID·키, 이스케이프/하이픈 없는 키 비교 및 원문 보존 |
| 12 반복 메뉴 | PASS | I/Q/R: 식품 재사용·새 식사/항목 ID, 과거 수치/사진/시각/평가 미복사 |
| 13 공동 주문 | PASS | I/R: 제공 메뉴 기준, 개인 중량 추정 없음 |
| 14 사진 추정 | PASS | I/R: 사진은 메뉴 후보만, 개인 중량/영양 자동 가정 없음 |
| 15 식품 자료 실패 | PASS | Q: 부모 보존·partial·같은 요청 복구 |
| 16 섭취 응답 유실 | PASS | Q: 원본 키로 reconcile, 새 요청 차단·중복 생성 없음 |
| 17 재조회 실패 | PASS | Q: unknown_outcome 유지, 기존 반환 ID 재조회·재생성 없음 |
| 18 동시 요청 | PASS | Q/R: 동일 식사 동시 저장 1건만 성공, 충돌 409 |
| 19 원본/평가/사진/공유 보호 | PASS | Q/R: 관련 없는 속성·자식 ID·평가·사진 해시·공유 설정 보존. 운영 읽기 비교는 아래 별도 범위 |
| 20 비공개 제외 | PASS | I/Q/R: allowlist 및 기존 private media/water 경계 유지 |
| 21 소유자 외 쓰기 | PASS | Q/R: 독립 owner 세션/CSRF/Origin, 공용 세션 거부 |
| 22 플래그 OFF | PASS | Q/B: OFF 유지, 쓰기 없음 |
| 23 전체 페이지네이션 | PASS | Q: 합성 Food Library/Intake 각각 100건 초과 전수 감사, 쓰기 0 |
| 24 모호·중복 보정안 | PASS | I/Q: ambiguous/conflict 및 invalid relation 진단, 자동 병합/삭제 없음 |
| 25 상태 혼재 | PASS | I: verified/reference/unknown 분리, 불명 자료를 목표 달성으로 환산하지 않음 |
| 26 NULL과 0 | PASS | I/Q/R: 기존 숫자·정밀도 보존, NULL 미확인과 실제 0 구분 |
| 27 재분석 출처·범위 | PASS | I/R: 원본 ID/조회 시점/부분 출처 메타데이터, 확정 보고서·사용자/강사 평가 보호 회귀 |
| 28 수분 중복 | PASS | I/Q/R: Water Log 별도 집계, Meal Log 음료 열량을 새로 합산하지 않음 |
| 29 반응형 | PASS | B: 320/375/430/768/1024/1440 4개 화면 전후 48 렌더링. 별도 owner 72 레이아웃·하단 메뉴·키보드·200% 확대 회귀 |
| 30 기존 기능 | PASS | Q/R/B: 원본 사진 업로드/해시/비공개, 날짜/KST, 평가, 수분, 소유자 인증, 편집 회귀 |

## 실행 결과와 명령

- 착수 기준: `npm ci`, `npm test` → 313/313 통과.
- 최종: `npm test` → **336/336 통과**, 실패/건너뜀 0.
- `npm run typecheck`, `npm run lint`, `npm run build` → 통과. 새 의존성/lockfile 변경 없음.
- `PLAYWRIGHT_PACKAGE=/path/to/playwright node --import tsx scripts/nutrition-integrity-browser.mjs` → 48 전후/폭 렌더링, runtime error 0. 모든 네트워크 모의 응답.
- `QUICK_RECORD_PLAYWRIGHT_PACKAGE=/path/to/playwright QUICK_RECORD_BROWSER_EXECUTABLE=/usr/bin/chromium QUICK_RECORD_EVIDENCE_DIR=qa/nutrition-integrity-evidence/owner node --import tsx scripts/quick-record-browser.mjs` → 72 레이아웃, 인증/OFF/사진/저장/수분 재시도/키보드·확대 회귀, runtime error 0, live writes 0.
- 브라우저 패키지는 환경에 설치된 Playwright를 지정했다. 브라우저 설치/설정은 배포 설정에 추가하지 않았다.
- 실제 스키마 확인과 운영 전후 읽기 비교: 연결 Notion의 데이터 소스/저장된 뷰 사용, `has_more`가 끝날 때까지 조회.

운영용 read-only 스크립트:

```bash
# 기존 로컬 비밀 설정 사용. 토큰·ID를 명령행/공개 파일에 쓰지 않는다.
# NOTION_TOKEN / NOTION_MEAL_LOG_DATA_SOURCE_ID /
# NOTION_FOOD_LIBRARY_DATA_SOURCE_ID / NOTION_FOOD_INTAKE_DATA_SOURCE_ID 필요.
node --env-file-if-exists=.env.local --import tsx scripts/audit-nutrition-integrity.ts /private/absolute/audit.json
```

새 출력 파일만 허용하며 기존 감사 파일을 덮어쓰지 않는다. 기본 로그에는 개인 내용/실제 집계 건수/ID를 출력하지 않는다. 실행 자체가 쓰기 승인 요청이나 보정 실행을 의미하지 않는다.

## 개선 전후 화면

동일한 **가상 데이터·실제 React 컴포넌트** 비교이며 운영 화면 캡처가 아니다. 브랜드 색상, 공통 Shell 및 4개 탭을 유지한다.

| 화면 | 개선 전 | 개선 후 |
|---|---|---|
| 모바일 오늘 375px | [큰 미확인 수치 카드](nutrition-integrity-evidence/before-daily-375.png) | [식사별 구성·자료 상태](nutrition-integrity-evidence/after-daily-375.png) |
| PC 주간 1440px | [영양 수치 우선](nutrition-integrity-evidence/before-weekly-1440.png) | [구성 우선·상세 접기](nutrition-integrity-evidence/after-weekly-1440.png) |

전체 화면은 스크립트로 재생성하며 저장소에는 아래 대표 비교 PNG와 검증 JSON을 보관한다.

[구성 화면 검증 JSON](nutrition-integrity-evidence/browser.json) · [기존 owner 화면 회귀 JSON](nutrition-integrity-evidence/owner/browser.json)

## 운영 데이터 보호 검증

- Food Intake와 Food Library의 작업 전후 **전수 페이지별 전체 조회 속성**을 정렬 정규화 비교: 변경 0, 추가 0, 삭제 0. Relation 및 기존 수치/근거/키 포함.
- 같은 두 데이터 소스의 스키마 속성·옵션·관계 대상 비교: 동일.
- 실제 조회 인벤토리를 새 `auditNutrition` 로직에 넣어 dry-run 생성. 원본·후보는 저장소 밖 접근 제한 파일에만 보관하며 공개 문서에 개인 데이터/실제 건수를 넣지 않았다.
- 이 작업에서 Notion mutation 요청 0. 운영 테스트 레코드 생성, A단계 데이터 보완, Meal Log/평가/강사 의견/확정 리뷰 쓰기, 권한 변경, 스케줄/환경 플래그 변경 없음.
- Goal Progress/Period Review 등 다른 DB 전체의 새 전후 스냅샷을 확보했다고 주장하지 않는다. 이들의 보호는 운영 쓰기 0 및 격리 어댑터/기존 회귀 테스트로 확인했다.

## 미실행·한계·후속 작업

- **운영 배포: 미실행**, 별도 승인 필요. 운영 앱이 변경되었다고 판단하면 안 된다.
- **운영 보정 쓰기: 미실행**, dry-run의 페이지/속성별 명시적 승인 후 별도 실행·재조회 필요. 대량 보정/apply 명령을 추가하지 않았다.
- 운영 앱 자격증명으로 실제 owner 저장/Notion mutation E2E는 미실행. 스키마·기존 데이터 읽기는 실제 연결 Notion에서, 저장 장애/동시성은 모의 인프라에서 검증했다.
- iOS Safari 실기기·소프트 키보드/핀치 확대·노치 safe-area 실기기 검증은 미실행. Linux Chromium의 반응형/짧은 viewport/키보드/글자 확대 증적과 구분한다.
- 검증된 출처/브랜드/별칭의 입력은 기존 Notion 관리 경로를 유지한다. 이번 웹 입력은 정확한 기존 식품 선택 및 미확인 정체성 생성만 제공한다. 실제 근거 확보 없이 ‘자료 확인’으로 승격하지 않는다.
- Notion에는 고유성 제약이 없다. 기존 영속 Redis 저널/잠금/생성 marker 설정이 준비되어야 쓰기가 가능하며, 외부 수동 중복은 409/검토 대상으로 남긴다.
- 기간 구성이 길면 모든 알려진 항목을 유지한다. 조회 대상 식품을 한정하고 동시 조회를 제한했으나 대규모 운영 월간 자료의 지연은 배포 후 읽기 성능 점검 대상이다.

## 롤백

`git revert 8fb12a2`로 코드 변경을 되돌리고 별도 승인된 배포 절차를 적용한다. DB 스키마/데이터 마이그레이션이 없어 운영 데이터 일괄 복원·삭제가 필요하지 않다. 기존 영속 작업의 성공 ID/저널은 삭제하지 않는다. 진행 중인 작업이 있으면 동일 요청의 확인을 먼저 완료하며 OFF 플래그를 임의로 변경하지 않는다.
