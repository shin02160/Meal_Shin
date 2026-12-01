# Meal Note Phase 1 구현·검증 결과
2026-12-01 · 작업 저장소: D:/Shin/Meal

## 적용 범위
Meal_Note_Phase1_Codex_Spec.md를 기준으로 구현했다. 사용자가 잘못 첨부했다고 확인한 Place Notes 이미지는 제외했다. 기존 B+C 디자인의 폰트, 로즈/아이보리 토큰, 메뉴 4개, 모바일 단일 스크롤 셸을 유지했다. 배포·푸시 및 실제 Notion 생성/수정/삭제는 수행하지 않았다.

## 구현 결과
- 식품 라이브러리: 기록 화면의 본인 전용 링크 → /review/foods. 이름/브랜드/별칭 검색, 정확도 필터, 최근 공유 식단 사용일 정렬, 별도 상세 URL(?food=ID), 영양표/출처/확인일/메모/최근 연결 식단/Notion 링크. 별칭으로 자동 확정하지 않는다. 사진을 임의 연결하지 않는다.
- 일별 기록·식사 상세: 본인 전용 영양 섹션, 연결 섭취량/정확도/산정 근거, 영양소별 알려진 소계·누락·추정 표시. 0과 null을 구분한다. 커버리지는 자동 확정하지 않고 일부 연결/미연결과 미확인을 표시한다.
- PC는 기존 타임라인·보조 정보 2열, 모바일 기록 화면은 날짜 → 기존 수분 영역 → 타임라인 → 개인용 요약 → 총평 순서다. 식사 메모와 사진/상세 링크를 유지했다.
- 주간·월간: 기존 리포트와 독립적인 읽기 전용 식사 리듬/영양 섹션을 추가했다. 실제 시작·종료 datetime의 유효 주식사만 식사시간 분모에 넣으며, 날짜별 시간 막대/시간 라벨과 간격 목록을 제공한다. 야간 간격은 최근 기록의 날짜와 시·분을 표시한다.
- 식품군은 저장된 multi_select만 포함 확인으로 표시하며 나머지는 미확인이다. 완전한 기록임을 증명할 수 없으므로 '기록상 없음'을 만들지 않는다. 건강 점수·개인 영양 목표·도넛 비율을 생성하지 않는다.
- Food Intake 원본 키 기반 upsert는 서버 전용 서비스로 구현했다. Redis 분산 잠금, 생성 불확실성 표식, 중복 키 중단, 관계 ID 검증, 원본 키 없는 과거 자료 자동 병합 차단, 저장 후 재조회 검증을 적용했다. 브라우저 작성 API/입력 폼은 추가하지 않았다. 실제 자동화·ChatGPT 입력 흐름에 연결하거나 실행하지 않았다.
- 동일 키와 동일 섭취량의 재처리는 저장된 영양 스냅샷을 유지한다. 식품 기준 정보 변경만으로 과거 기록을 다시 계산하지 않는다. 섭취량을 바꿀 때만 해당 항목을 재계산하며, 일반 음식의 재산정 근거/스냅샷 없는 변경은 거절한다.
- 읽기 API는 no-store이며 섹션을 다시 펼치면 재조회한다. 기존 Daily/Period Review 원문이나 저장된 AI 분석을 재작성하지 않는다. 자동화 프롬프트 변경은 명세대로 후속 작업이다.
- Notion 조회 pagination은 기존 모듈을 재사용한다. 읽기 전용 429 요청은 Retry-After를 존중하며 최대 2회 재시도한다(10초를 넘는 대기값은 재시도하지 않고 오류). 쓰기 요청을 무조건 재시도하지 않는다. 기존 7초 요청 timeout을 유지했다.

## 개인 정보 접근
기존 공용 사이트 세션에는 본인/강사 구분이 없다. 따라서 공용 비밀번호를 안다는 이유만으로 새 개인 정보를 반환하지 않는다.
- 사이트 인증 후 추가 본인 확인에 성공한 현재 세션에만 Redis 권한을 30분 부여한다.
- 개인용 비밀번호는 공용 비밀번호와 달라야 한다. 같은 hash뿐 아니라 다른 salt로 같은 비밀번호를 설정해도 해제 요청에서 차단한다.
- 서버에서 본인 확인을 먼저 검사한 뒤 Notion을 조회한다.
- Food Intake는 공유된 Meal Log 관계 ID allowlist로 다시 제한한다. 비공유 식단의 관계/합계/최근 사용 이력은 반환하지 않는다.
- 강사 승인·확정 절차는 추가하지 않았다. 기존 총평 확정 기능은 유지했다.

## 환경 설정
신규 환경변수:
- NOTION_FOOD_LIBRARY_DATA_SOURCE_ID=4296d8c5-8de1-81cb-ad2e-000b055e9f44
- NOTION_FOOD_INTAKE_DATA_SOURCE_ID=4296d8c5-8de1-813c-abae-000b50f67015
- NUTRITION_OWNER_PASSWORD_HASH: 별도 본인 확인용 hash. 기존 OWNER_PASSWORD_HASH를 대체하지 않는다.

개인용 비밀번호 생성: `node scripts/nutrition-owner-password.mjs`
출력된 개인용 비밀번호를 보관하고 NUTRITION_OWNER_PASSWORD_HASH 값을 서버 환경변수에 등록한다. 이 작업에서 실제 비밀번호 생성이나 Vercel 설정 변경은 하지 않았다.

읽기 전용 앱 연동 확인:
`node --env-file-if-exists=.env.local --import tsx scripts/check-food.ts 2026-12-01`
이 스크립트는 스키마/목록/영양 요약만 조회하며 쓰기 서비스를 호출하지 않는다.

## 변경 파일
| 파일 | 변경 |
|---|---|
| lib/nutrition-contracts.ts | 식품·섭취·영양소 타입 |
| lib/nutrition.ts | 비례 계산·소계·추정·KST 식사 리듬 |
| lib/food-store.ts | REST 스키마 검증·공유 범위 관계 조회·독립 실패 처리 |
| lib/food-intake-writer.ts | 서버 전용 원본 키 upsert·잠금·검증 |
| lib/nutrition-access.ts | 별도 본인 확인·30분 세션 |
| lib/nutrition-api.ts | 개인용 목록/일별/기간 읽기 API |
| lib/notion.ts | multi_select 타입·읽기 전용 429 재시도 |
| app/api/[...path]/route.ts | 기존 인증 후 nutrition API 연결 |
| app/review/food-library.tsx | 검색·필터·상세 화면 |
| app/review/nutrition-panel.tsx | 개인용 잠금·식사 리듬·영양 소계 |
| app/review/meal-diary.tsx | 타임라인/식사 상세 연결 |
| app/review/review-screen.tsx | 일별 요약·라이브러리 링크 |
| app/review/page.tsx | 식품 화면 로그인 복귀 허용 |
| app/review/[view]/page.tsx | 식품 화면 라우트 |
| app/review/[view]/period-screen.tsx | 주간·월간 개인용 섹션 |
| app/review/diary.css | 기존 토큰 기반 신규 레이아웃 |
| app/review/diary-shell.tsx | 선택적 children 타입(ReactNode의 undefined 허용과 일치) |
| tests/diary-shell.test.ts | 기존 children 전달 린트 오류 수정 |
| tests/nutrition.test.ts | 신규 계산·권한·저장·독립 실패 테스트 10개 |
| scripts/check-food.ts | 읽기 전용 실연동 진단 |
| scripts/nutrition-owner-password.mjs | 개인용 hash 설정 도구 |
| .env.example | 신규 환경변수 예시 |
| qa/nutrition-phase1.md | 이 보고서 |

## 테스트 결과
- `npm test`: 70개 통과, 0개 실패(기존 60 + 신규 10).
- `npm run typecheck`: 통과.
- `npm run lint`: 통과.
- `npm run build`: 통과.
- `git diff --check`: 통과.
- Edge 및 WebKit 실제 브라우저 렌더링: 개인용 잠금, 검색/필터, 식품 상세 URL, 빈 목록/검색 결과 없음/조회 오류, 일별·주간·월간 요약, 부분 실패 시 식사 리듬 보존, 360/390/768/1440px 가로 넘침 없음, 200% 글꼴, 모바일 수분 우선 배치 통과.
- 5개 기존 화면(오늘/기록/목표/주간/월간): 320/390/767px × 650/844px 뷰포트 × 상단/중간/하단 스크롤, 내비게이션 위치, 최하단 조회, visualViewport 높이/offset 복원, 총평 샘플 저장, PC1440 회귀 통과.
- 위 브라우저 검증은 합성 샘플 API 응답을 사용했다. 실제 iOS/Android 기기의 주소창/소프트 키보드 및 보조 기술은 검증하지 않았다.

## 실제 Notion 읽기 검증
연결된 Notion 커넥터로 Food Library/Food Intake/Meal Log의 실제 스키마와 필요한 레코드를 읽었다. DB를 만들거나 속성을 바꾸지 않았다.
- Food Library 2건, Food Intake 3건. 원본 키는 SQL의 raw 값을 다시 확인하여 기존 UUID:UUID:1 형식과 일치함을 확인했다(행 모드의 Markdown 이스케이프를 실제 백슬래시로 오해하지 않았다).
- 계란국 기준 8g: 29kcal/547mg. 두유 기준 190mL: 70kcal/단백질4.6g. 정확도/식품군 빈 값과 미확인 확인일은 그대로 보존했다.
- 실제 공유 Meal Log 시각을 새 계산 모듈에 넣어 대조했다: 11/30 유효 주식사3건·평균25분·15분 미만0건. 12/1 유효 아침1건·12분·15분 미만1건, 조회 시점 점심 종료 누락1건. 전날 저녁 종료→아침 시작588분(9시간48분).
- 새 앱 REST 어댑터를 실제 NOTION_TOKEN으로 실행하는 검증은 완료하지 못했다. 로컬 .env.local이 없고 서비스 자격증명이 설정되지 않아 읽기 전용 check-food 스크립트가 '서비스 설정을 확인해 주세요'로 종료됐다. 커넥터 읽기 검증과 앱의 실연동 E2E를 동일한 것으로 보고하지 않는다.
- 실 Notion 쓰기·경쟁 요청·재시도 시험은 수행하지 않았다. 저장 검증은 모의 Notion/Redis에서 수행했다.

## AC별 판정
| AC | 결과와 제한 |
|---|---|
| 01 | 실제 신규 DB 스키마 커넥터 확인. 앱 REST 스키마 검증 로직/모의 테스트 통과. 실 앱 토큰 검증 대기 |
| 02–03 | 29/547 및 절반14.5/273.5 계산 테스트 통과. 부분 섭취의 추정 정확도는 입력 계약으로 보존 |
| 04 | 두유70kcal/4.6g 확인. 영양은 Food Intake만 사용하므로 Water Log 열량 중복 없음. 실제 수분190mL 레코드 대조는 미수행 |
| 05 | null/실제0 계산 및 UI 구분 통과 |
| 06 | 실제 12/1 두유 연결 존재 확인. 소계/커버리지 미확인 표시 구현. 실제 데이터로 인증된 앱 화면 E2E는 대기 |
| 07 | 기준량0·단위 불일치·음수 차단 통과 |
| 08–09 | 모의 동시 요청 중복 방지·동일 키 재처리·기준 수정 시 과거 스냅샷 유지 통과. 실제 쓰기 미수행 |
| 10–12 | 실제 시각을 계산 모듈에 대조해 25분/12분/588분 확인 |
| 13–15 | 15분 경계·누락·역전·KST·자정 통과·날짜 건너뜀·간식/음료 가능성 고지 테스트 통과 |
| 16 | Edge/WebKit 360/390/768/1440 및 기존 셸320px 통과. 실기기 미수행 |
| 17 | 공용/미인증 세션 차단 API 테스트·관계 allowlist 테스트 통과. 운영 본인 확인 환경 설정 필요 |
| 18 | 읽기429 재시도·부분 실패·스키마 오류·빈 결과 구분 통과. 운영 장애 주입 미수행 |
| 19 | 기존 전체 목표 회귀 테스트 통과. 목표 코드/분모는 변경하지 않음. 이번 작업에서 운영 목표 화면 E2E는 미수행 |
| 20 | 기존 사진/총평/보고서/수분/목표 테스트와 샘플 브라우저 회귀 통과. 운영 인증 화면은 미검증 |

## 데이터 보완·후속 사항
1. 신규 서버 환경변수와 별도 본인 확인 비밀번호를 설정한 뒤 check-food 읽기 검증 및 운영 인증 화면 검증이 필요하다.
2. 식품군 초기 값은 비어 있어 미확인으로 표시된다. 두유 확인일/원본 라벨도 미확인이며 임의 보완하지 않았다.
3. 초기3건 외 음식은 자동 추정 등록하지 않았다. 전체 식사 영양 커버리지는 확인할 수 없으므로 소계만 제공한다.
4. 기존 ChatGPT/Notion 자동화에서 서버 전용 upsert 서비스를 호출하는 연결 및 프롬프트 수정은 별도 작업이다. 원본 키 없는 기록/불확실한 생성 표식은 자동 병합하지 않고 검토해야 한다.
5. 서비스 내부의 잠금은 같은 서버 서비스를 통과하는 쓰기만 직렬화한다. Notion에서 직접 쓰거나 다른 자동화가 잠금을 무시하면 DB 자체 유일성이 없으므로 경쟁을 완전히 방지할 수 없다.
6. 실제 데이터 생성/수정 없이 검증했으므로 실제 Notion 저장 재조회·경쟁 시험은 별도 시험 데이터와 승인된 환경에서 필요하다.

## 화면 캡처
모두 '샘플 데이터·실제 기록 아님'으로 표시한 렌더링이다. 전체 화면 캡처는 PC, 모바일은 고정 셸 뷰포트 캡처다.
- [화면 모음](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nutrition-review.html)
- [모바일 식품 목록](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nutrition-library-390.png)
- [PC 식품 상세](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nutrition-food-detail-1440.png)
- [모바일 일별 요약](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nutrition-records-390.png)
- [PC 주간 분석](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nutrition-weekly-1440.png)
- [모바일 월간 분석](C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/nutrition-monthly-390.png)


## 배포 요청 후 원격 통합 검증 (2026-12-01)
배포 전 origin/main에 분석 v3 개선(7c16723)이 추가된 것을 확인했다. 원격 코드를 유지하고 개인용 NutritionPanel을 새 분석 구조에 연결했다. 분석 토큰 검사에서 Windows CRLF를 정규화하도록 테스트를 보완했고, 불필요한 기존 eslint 예외 주석을 제거했다.
- 통합 후 npm test: 130개 통과, 실패 0.
- typecheck/lint/build 통과.
- Edge/WebKit: 영양 UI 및 기존 5개 화면 스크롤·탐색·샘플 총평 저장 회귀 재검증.
- 운영 환경변수 변경은 수행하지 않았다. 신규 개인용 기능의 운영 사용에는 위 환경 설정이 필요하다.
