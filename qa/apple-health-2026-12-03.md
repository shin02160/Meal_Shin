# Apple 건강 수면 연동 구현·검증 결과

- 작업일: 2026-12-03 KST
- 기준: main / `570b15e`. 시작 작업트리 깨끗함. 서버·데이터와 웹 UI·가이드를 로컬 커밋으로 분리.
- 상태: **서버·웹 구현 및 격리 QA 완료. 실제 iPhone/Watch 연동·운영 쓰기는 미검증. 운영 도입 완료가 아님.**
- 배포/푸시/운영 수면 쓰기/스키마 변경/자동화 등록: 모두 미수행.
- 새 DB 생성 없음. 기존 26개 속성을 읽기 전용으로 확인. 활성 2건의 기존 수동 속성 9개가 작업 전후 동일.

## 구현 결과

### API·데이터 보호

- `POST /api/sleep/apple-health/sync`: HTTPS + 전용 Bearer 토큰. 공개 브라우저 세션/Origin으로 쓰기를 허용하지 않음. `SLEEP_SYNC_ENABLED`가 true가 아니면 비활성.
- 512 KiB/2,000개 샘플, 스키마·날짜·offset·출처·미래 측정 검사. 일반 최근 72시간/최근 3일, 별도 토큰 과거 재처리 최대 366일. 요청 한 번에 현지 기상일 1개만 갱신.
- 기존 Redis 공유 날짜 잠금/생성 보호 마커 재사용. 전체 페이지네이션 후보 조회·중복 충돌·잠금 갱신·저장 후 속성/단일 후보 재검증.
- 같은 요청 ID는 본문 지문에 결합. 정상 동일 데이터는 unchanged, 마지막 정상 동기화 시각 유지. 비어 있거나 출처가 불명확한 데이터로 0분 행을 만들지 않음.
- PATCH는 자동 17개 속성만 허용. 기존 9개 수동값은 요청에서 제외. 신규 생성은 기록명과 자동 속성만 사용.
- 생성·수정 응답 유실은 재조회로 복구하며, 불확실한 PATCH도 재전송하지 않고 영속 수정 보호 마커가 확인될 때까지 후속 쓰기를 차단한다. 불확실한 생성 POST를 재전송하지 않음. 결과가 계속 불명확하면 보호 마커를 남겨 수동 확인 전 재생성을 막음.
- Notion 버전 `2026-03-11` 유지. 수면 전용 전송 계층에서 429 Retry-After 및 안전한 조회 재시도·명백한 429 쓰기 재시도 적용. 긴 대기는 즉시 재시도하지 않고 오류 반환.
- 완료 기록에 짧은/부분/오래된 데이터는 kept_existing. 축소 정정은 **별도 재처리 토큰 + confirmReduction:true + 새 requestId + 완료 측정값**일 때만 허용. 일반 토큰으로는 403.
- 건강 payload/토큰/메모를 로그에 기록하지 않음. Redis에는 요청 지문·잠금만 저장. 기존 Analytics URL 정리 및 custom event 차단 정책 유지.

### 계산 및 읽기 DTO

- UTC instant로 계산, 측정 IANA/확인된 offset으로 현지 기상일 결정. +08/+09·자정·DST 처리. 불확실한 시간대는 저장 중단.
- 90분 이하 수면 간격으로 후보 세션 구성. 이전 날짜 18시~대상 날짜 12시에 겹치는 최장 수면을 선택. 동률·복수 Watch·충돌 단계는 확인 요청. 낮잠을 합산하지 않음.
- 대상 날짜의 Watch 후보 우선. 다른 날 Watch 기록만 있는 경우 대상 날짜의 확인된 Apple 건강 부분 측정을 막지 않음. unknown 출처는 자동 저장 제외.
- 신뢰 가능한 inBed 경계가 없고 관측 실제 수면이 180분 미만이면 부분 측정(운영 충실도 기준, 건강 목표 아님). 명세의 60분 core/deep 예제는 부분·각성null로 검증.
- 상세 단계 우선, 미분류 잔여만 포함. inBed 별도, 동일 구간 union, gap은 각성으로 바꾸지 않음. 연속 awake 병합, inBed가 유효할 때만 효율 계산.
- fixture: 실제 수면 **290분**, 코어170/깊은60/REM60, 각성10분/1회, 효율92.1%. 순서·중복 변화에도 같은 결과.
- JSON v1의 각 text chunk는 UTF-16 1,800자 이하, 100개 이하. Unicode와 긴 실제 timeline 재조립·검증 테스트 포함.
- 기존 수면 응답 필드 유지. `manual`, `measured`, `effective`, `sleepDate`, `syncState`, `source`, `syncedAt`, `measurementIssues` 추가. 기존 평균 필드의 수동 의미는 보존하고, 새 `health` 집계로 완료 측정 우선 통계를 제공.
- 새 평균은 유효한 날짜당 대표 수면 1개만 포함. 부분 측정만 있는 날·중복·기상일 미확인 수동값은 기본 실제 수면 통계에서 제외. 0과 미기록 구분.

### UI·분석

- Little Wellness Diary/Cardless 구조 및 현재 로즈·라벤더·본문 폰트 유지. 다른 탭의 전면 디자인 변경 없음.
- 홈: 완료 측정 → 직접 입력 실제 수면 → 기록된 체류 간격 순서로 **라벨을 구분**. 제안/설정 목표와 진행률 표시.
- 기록: 측정 실제 수면과 직접 입력값/시각/만족도/메모 분리, 차이 안내, 출처·완료/부분·마지막 동기화/미연동 표시.
- 실제 시간축 단계 도형, 범례, 날짜 넘김, 미측정 공백, 키보드·44px 텍스트 버튼을 통한 구간 선택. 작은 색 구간만으로 조작을 요구하지 않음.
- 기록 탭 수면 조회 실패 시 **같은 날짜의 마지막 정상 값만** 경고와 함께 보존. 다른 날짜에 이전 값을 노출하지 않음.
- 주/월: 평균, 유효일·측정/직접 입력일·부분일·누락일, 기록률과 목표 달성률 별도, 만족도 분모, 효율, 3일 이상 동일 Watch 표본의 단계 비율.
- 웰니스 상세: 현지 D-1 카페인/수분/운동 일정, D 기상 후 식사 컨디션 연결. 하루 종일 나눠 마신 커피는 마지막 시각을 추정하지 않음. 운동 일정은 수행 증명으로 바꾸지 않으며 인과·진단을 생성하지 않음.
- 기존 강사 총평, 사용자 평가, 수동 AI 평가, 저장된 AI 분석 및 자동화 프롬프트 변경 없음.

## 변경 파일

| 범위 | 파일 |
|---|---|
| 계약·계산 | lib/sleep-health-contracts.ts, sleep-health-normalize.ts, sleep-health-summary.ts, sleep-health-links.ts |
| 동기화·저장 | lib/sleep-health-sync.ts, sleep-health-notion.ts, sleep-health-properties.ts |
| 기존 연결 | lib/wellness-contracts.ts, wellness-overview.ts, wellness-phase3.ts, app/api/[...path]/route.ts |
| 수면 UI | app/review/sleep-health.tsx, sleep-health-resource.ts, sleep-health.css, sleep-panel.tsx |
| 홈·분석 연결 | app/review/home-wellness.tsx, period-wellness.tsx, wellness-screen.tsx, app/layout.tsx |
| 설정·점검 | .env.example, scripts/sleep-sync-token.mjs, check-sleep-health.ts |
| 테스트 | tests/sleep-health.test.ts, sleep-health-api.test.ts, sleep-health-ui.test.ts, sleep-health-fixture.ts |
| 가이드·근거 | docs/APPLE_HEALTH_SETUP.md, apple-health-payload.example.json, qa/apple-health-test-results.txt, apple-health-browser-results.json, apple-health-notion-readonly.json |

## 실행한 검증

- 기준 전체 테스트 170개 → 최종 **202개 통과 / 실패 0**.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `git diff --check` 통과.
- Edge/WebKit: 홈·기록·주간·월간·웰니스 5화면 × 320/375/390/768/1024/1440px, 완료/부분/오류, 마지막 정상본 유지, 단계 Enter 선택, 200% 글자·시스템 dark·감소 모션, 높이500/650/844px. 런타임 예외 0. 단계 경계 대비 5.44:1·7px를 실제 계산 스타일로 확인.
- 기존 광범위 브라우저 회귀: 7화면 × 9폭(320~1440), 날짜/지연 응답, 강사 총평, 수분 프리셋·직접 입력 및 갱신 통과. 저장 요청은 격리 프록시에만 수행.
- 운영 Notion 연결 도구로 26개 속성 및 기존 2건 수동 불변을 확인. 실제 개인값·ID·토큰을 QA 파일에 저장하지 않음.
- 현재 운영의 기존 수면 GET은 정상(오류 없음) 확인. 새 자동 속성의 앱 토큰 쓰기 권한은 검증하지 않음.
- 로컬 `.env.local` 부재로 새 스키마 점검 스크립트의 앱 토큰 실행은 실패 안내를 확인. 연결된 Notion 조회를 앱 토큰 쓰기 검증으로 간주하지 않음.

## SL-QA-01~36

**PASS(격리)는 실제 iPhone/운영 Notion 저장 합격을 뜻하지 않는다.** 실제/스테이징 쓰기를 하지 않은 항목은 아래 환경 범위를 함께 읽어야 한다.

| ID | 결과 | 근거 / 제한 |
|---|---|---|
| 01 | PASS(읽기) | 실제 스키마26·활성2건 및 수동9속성 불변. connector 기준 |
| 02 | PASS(격리) | 같은 mock page ID, 303/4/메모/원본키 및 9수동값 유지. 실제 동기화 미수행 |
| 03 | PASS(격리) | 1행 생성, 수동값 미생성, 키/날짜 검증 |
| 04 | PASS(격리) | 같은 payload 3회: created/unchanged/unchanged, 생성1회 |
| 05 | PARTIAL | API 동시 호출은 1행+409. 외부 Notion 직접 생성은 잠금에 참여 불가: 중복 감지409, 삭제하지 않음 |
| 06 | PASS(격리) | 날짜 후보2개는409, 임의 수정/병합0 |
| 07 | PASS(격리) | 잘못된 토큰/기능 비활성에서 Notion 호출0, HTTPS·별도 정정 권한 |
| 08 | PASS(격리) | 생성 직후 네트워크 유실 후 재조회 복구, 추가 생성0 |
| 09 | PASS(격리) | 빈/unknown은 no_data, 0분 신규0 |
| 10 | PASS(격리) | 완료→부분/짧음 유지, 별도 권한·명시 확인의 완료 축소 정정만 허용 |
| 11 | PASS(격리) | 429 Retry-After,503·readback 실패, 같은 요청 재시도. 실제 단말 네트워크 단절 미수행 |
| 12 | PASS(검사/테스트) | 런타임 raw/토큰 로그 코드 없음, 오류는 짧은 코드/안내. 기존 Analytics 정리 테스트 포함 |
| 13 | PASS(단위) | 자정 경계·현지 기상일 |
| 14 | PASS(단위) | +08/+09·불명확 offset409 |
| 15 | PASS(단위) | DST 시작/종료 elapsed time |
| 16 | PASS(단위) | Watch+iPhone 중복 제거·대상 날짜 Watch 우선 |
| 17 | PASS(단위) | inBed 합산 제외·효율 분모 별도 |
| 18 | PASS(단위) | 상세 우선·미분류 잔여 |
| 19 | PASS(단위) | 서로 다른 상세 단계/복수 Watch 충돌 |
| 20 | PASS(단위) | 연속 awake 1회·gap 미합산 |
| 21 | PASS(단위) | inBed 없음 효율null |
| 22 | PASS(단위/UI) | 총수면 부분 측정, 단계/각성 미측정 |
| 23 | PASS(단위) | 밤 대표만 선택·낮잠 합산 안 함 |
| 24 | PASS(단위/API) | 400/413/422, 시간·enum·미래·요청 범위 거부 |
| 25 | PASS(단위) | 300구간 JSON 다중 청크 재결합 동등, Unicode 보존 |
| 26 | PASS(격리) | 자동17개만 PATCH, 동시 수동 메모 최신값 유지 |
| 27 | PASS(렌더/브라우저) | 측정290/수동303·만족도4·원문 구분 |
| 28 | PASS(단위) | 7일: 유효3/부분1/누락3, 평균분모3·기록률3/7 |
| 29 | PASS(단위/회귀) | 월경계·기존 날짜 fallback·동일 날짜 중복 통계 제외 |
| 30 | NOT RUN | 실제 iPhone 단축어 수동 실행·권한·출력 추출 |
| 31 | NOT RUN | 실제 잠금/해제 상태 자동 실행·실기기 재시도 |
| 32 | NOT RUN | 건강 앱 원본 vs 실제 저장 분/단계 대조 |
| 33 | PASS(격리) | 요청한 대상 날짜만 갱신, 다른 날짜 snapshot 불변. 실제 다음 날 자동화는 미수행 |
| 34 | PARTIAL | unknown 제외/총수면 부분 처리 통과. 실제 단축어 필드 제공 여부 미확인 |
| 35 | PARTIAL | PC/모바일 폭·시스템 dark(기존 light 테마 유지)·키보드·확대 통과. 실기기/VoiceOver/TalkBack 미검증 |
| 36 | PASS(회귀/격리) | 식단·수분·강사 총평·기존 수면 보존 202테스트 및 브라우저 회귀. Notion 직접 수동 CRUD는 운영 쓰기 금지로 미수행 |

## 캡처

모두 **가상 샘플**이며 실제 건강 데이터가 아니다.

공통 경로: `C:/Users/SMART-TN-093/.codex/visualizations/2026/11/15/01a1e173-1c76-7873-8e6e-431d1df102ff/`

- 갤러리: `meal-note-apple-health-review.html`
- PC·모바일: `apple-health-{home|records|weekly|monthly|wellness}-{390|1440}.png`
- 단계 선택: `apple-health-stages-{390|1440}.png`
- 상태: `apple-health-state-{complete|partial|error}-390.png`
- 화면 캡처만으로 동기화 성공을 판정하지 않았으며 실제 API 쓰기는 격리 mock 테스트에 근거한다.

## 운영 전 남은 일 / 제약

1. **실기기 게이트**: 단축어가 각 단계/출처/ISO 시각을 실제 제공하는지, Watch 동기화 지연·건강 읽기 권한·잠금 상태를 검증해야 한다. 브라우저/PWA HealthKit 직접 접근은 구현하지 않았고 가능한 것으로 표시하지 않는다.
2. **실제 저장 게이트**: 앱 토큰의 자동 속성 쓰기 권한 및 실단말→서버→Notion은 별도 테스트 환경 또는 첫 실제 동기화 승인 후 검증한다. 테스트 DB를 새로 만들지 않았다.
3. **외부 수동 생성 제약(P0)**: Notion 고유 제약이 없고 직접 편집은 서버 잠금을 우회한다. 동일 날짜 동시 새 행 생성까지 원자적으로 막을 수 없다. 충돌 감지·409·데이터 보존은 구현했지만 P0 전체 인수를 완료했다고 선언하지 않는다.
4. **보호 마커 복구**: 불확실 생성 후 원본에 행이 없으면 운영자 확인이 필요하다. 강제 해제 API나 자동 삭제를 제공하지 않는다.
5. **성능/운영 부하**: 현지 날짜 관련 기록 조회는 읽기 전용이지만 추가 Notion 조회가 발생한다. 실제 운영량 부하 시험과 앱 토큰 새 필드 조회는 미수행.
6. **입력 경로 보존**: 기존 웹에는 수면 수동 CRUD가 없었다. Notion 수동 입력을 유지하며 새로운 공개 편집 API를 추가하지 않았다.

**설정·배포·롤백 방법은 `docs/APPLE_HEALTH_SETUP.md` 참조. 기능 플래그는 기본 false이며 첫 실제 동기화는 승인 후 진행한다.**
