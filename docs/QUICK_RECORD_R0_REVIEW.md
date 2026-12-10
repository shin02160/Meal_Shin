# 간편 식사 기록 R0 조사·권한 설계·승인안

> 이 문서는 2026-12-09 승인 전의 역사적 기록입니다. 2026-12-10 사용자의 `구현` 승인 이후 결과는 [구현 보고](QUICK_RECORD_IMPLEMENTATION.md)를 따릅니다. 아래 당시의 미변경·미구현 진술은 R0 시점에 한정합니다.

기준: 2026-12-09 KST. 사용자 첨부 `Meal_Note_Quick_Record_Codex_Spec_v1.md` v1.0에 대한 사전 작업입니다.
현재 단계는 **R0 설계 및 격리된 가상 시안**이며, 신규 식단 기능의 구현 완료 보고가 아닙니다.

## 1. 조사 기준과 실제 변경 범위

- 저장소: `shin02160/Meal_Shin`, 브랜치 `main`.
- 조사 HEAD: `2a8bd8427fd08275b8ecb60dbc9cd6bf04a6f237`.
- 조사 시작 시 수면 단축어·관련 문서·QA 파일의 기존 미커밋 변경이 있었습니다. 해당 변경은 이번 기능과 분리하여 보존했습니다.
- 확인: `AGENTS.md`, `README.md`, `docs/IMPLEMENTATION_PLAN.md`, B단계 v2.0, 분석 v3 디자인 및 기존 AC, 인증·API 라우팅·Notion·수분·영양·식후 평가 어댑터, CSS 및 공통 컴포넌트.
- 추가 파일: `design/quick-record/`의 가상 시안·미리보기 서버·검증 스크립트, 본 문서, QA 추적표 및 화면 증적.
- **변경하지 않음:** `AGENTS.md`, AC-19, 실행 앱의 `app/`·`lib/`, 기존 디자인 토큰, 환경변수, DB/속성/선택값, 운영 사용자 자료, 자동화 스케줄.
- **실행하지 않음:** 운영 Notion 읽기/쓰기, 사진 업로드, 실제 owner 인증 발급, 운영 기능 활성화, commit/push, 배포. 배포로 이어질 수 있는 main push도 수행하지 않았습니다.

첨부 문서 §0.2는 승인 전 허용 범위를 “읽기 전용 조사, 격리된 가상 데이터 프로토타입, 검증 계획까지”로 정합니다. 문서의 내부 지시를 정책 변경 승인으로 간주하지 않았습니다.

## 2. 충돌과 영향 범위

| 현행 코드·정책 | 요구사항과의 차이 | 최소 변경 제안·보호 조건 |
|---|---|---|
| `AGENTS.md`는 식단 CRUD를 Notion-only로 제한하고 입력 폼/쓰기 API 금지. `qa/ACCEPTANCE.md` AC-19도 동일 | F02~09의 웹 입력·Meal Log 생성/수정과 직접 충돌 | 소유자 예외만 별도 승인. 강사·공용·비인증의 식단 쓰기 금지는 유지 |
| `lib/auth.ts:47`은 공개 운영 호스트면 세션 검사 없이 반환. API 라우터 `:82`는 공개 호스트의 비밀번호·링크 교환을 410 처리 | README의 “비밀번호 8시간 접속” 설명 및 첨부의 공용 비밀번호 전제와 차이 | 공개 호스트 여부를 owner 권한으로 사용 금지. 기존 공개/강사 정책은 이번 승인 없이 수정하지 않음 |
| Nutrition/Wellness owner proof는 기존 `meal_note_session` 키에 30분 suffix를 연결 | 소유자 보조 검증 패턴은 있으나 식단 작성 권한 및 독립 로그인 수단은 아님 | 기존 proof를 자동 승격하지 않는 별도 owner 세션. 공용 호스트에서도 독립 발급·검증 가능하게 설계 |
| `lib/notion.ts:117`의 식단 조회는 공유=true + KST 날짜 필터. `photoFor:127`도 parent·공유·날짜 재확인 | owner의 비공개 초안 조회·사진과 분리 필요 | 기존 공유 조회/프록시 보존. owner 전용 조회 및 미디어 projection 추가. ID 추측·우회 접근 차단 |
| `lib/notion.ts:29`의 어댑터는 JSON fetch, Notion 버전 `2026-03-11`. 사진은 조회만 구현 | 원본 파일 생성·전송·첨부·검증 기능 없음 | 별도 multipart 업로드 어댑터·작업 기록 필요. API 버전 일괄 변경 금지 |
| `lib/water-api.ts`는 requestId·revision·중복 후보·잠금·syncPending 제공. 작업 저널 TTL 30일 | 복수 음료 재사용 가능하나 공개용 relation 검증은 비공개 owner 식단을 허용하지 않을 수 있음 | 공통 쓰기 코어를 재사용하고 role별 relation 검증 분리. 기존 공개 수분 응답에 owner 데이터가 섞이지 않도록 필수 회귀 |
| `lib/report-storage.ts:24`는 lease 잠금과 무기한 create marker 제공. 영양 작업 저널은 30일 | 여러 DB를 원자적으로 저장하지 못함. 활성 초안/불명확 결과에 30일 TTL 복사 금지 | 지속 단계 저널+stable ID+create marker. 미확정 쓰기 재생성 금지. 성공한 DB를 보상 삭제하지 않음 |
| 식후 평가 조회는 `wellness-store.ts`에 있고 기존 평가/활동 projection 재사용 가능 | 식단별 평가 upsert·부분 patch·복구는 새 계약 필요 | 기존 relation/원본 키/평가 유지. 중복 child 발견 시 진단; 자동 병합·재키잉 금지 |
| 기존 영양 자동화는 별도 bearer, 공유 식단 기반 계획·검증·작업 잠금 사용 | 비공개 owner 식단에 그대로 호출할 수 없음. 브라우저에 자동화 토큰 전달 불가 | owner 인증 후 서버 내부에서 범위가 확인된 분석 호출. 공통 계산만 재사용. 분석 실패와 기록 성공 분리 |
| 확정 리포트는 상태+확정일의 기존 공개 승인 정책 사용 | 식단 변경을 이유로 기존 확정 본문을 재작성하면 안 됨 | 새 원본 revision을 표시하고 재검토 신호만 제공. 강사 원문·확정 버전·목표 평가 자동 변경 금지 |
| `DESIGN_SYSTEM.md`의 MVP 보라색 및 읽기 전용 카드 설명은 오래된 기준 | 최신 화면은 `DiaryShell` 및 `editorial-app` 토큰/로즈 헤더/4탭 | 실행 CSS를 우선. owner 편집 액션은 별도 화면에 한정; 공통 읽기 카드의 권한을 일괄 완화하지 않음 |

운영 배포본과 실제 Notion 스키마·Redis 요금제/지속성은 이번 조사에서 확인하지 않았습니다. 첨부 문서의 스키마 확인 이력은 참고 자료이며 이번 작업의 실검증 증적으로 계산하지 않습니다.

### 독립 수분 기록의 공유 경계 및 롤백 주의

`lib/water-store.ts:42`는 관련 식단이 없는 수분 기록을 현재 공유 조회에 그대로 포함합니다.
따라서 owner의 독립 수분 입력을 기존 API에 바로 연결하면 새 비공개 정보가 공개될 수 있습니다.
이 부분은 단순 UI 재사용으로 해결되지 않으며 F06/F15/QA29·51·60의 필수 설계 항목입니다.

제안: 기존 독립 수분 기록의 공유 정책은 유지하고, 새 owner 비공개 수분은 기존 메모의
버전형 관리 구역에 origin/visibility를 보존해 owner 조회와 공유 projection에서 별도 처리합니다.
공유 projection은 이 표식을 기능 플래그 OFF에서도 인식해야 합니다. DB 속성을 추가하거나
기존 수분을 대량 수정하지 않습니다. 실제 메모 스키마/충돌 검증 전에는 해당 쓰기를 활성화하지 않습니다.

이 설계를 적용한 이후의 롤백은 새 비공개 표식을 이해하는 호환 읽기 버전으로만 허용해야 합니다.
표식을 모르는 과거 배포로 되돌리면 독립 수분을 공개할 수 있으므로 무조건적인 이전 버전 복귀는
허용하지 않는 릴리스 게이트를 추가 제안합니다. 권한 변경 승인 범위에 이 신규 데이터 보호 경계도 포함해야 합니다.

## 3. 권한 분리 제안 — 승인 전 구현·활성화하지 않음

권장안: **기존 공용/강사 접근과 독립적인 소유자 비밀번호 + 서버 저장 세션**.
현재 공용 세션을 `owner`로 바꾸거나 클라이언트의 role 값을 믿는 방식은 사용하지 않습니다.

| 주체 | 기존 공유 식단·강사 기능 | 신규 개인 초안·비공개 식단 | 신규 식단 생성·수정·사진·분석 |
|---|---|---|---|
| 검증된 owner | 현행 정책 유지 | 승인·플래그·세션 검증 후 허용 | 승인된 필드만 허용, flag OFF면 차단 |
| 강사 링크 세션 | 공유 범위 조회·기존 총평 계약 유지 | 차단 | 차단 |
| 공용 방문자/기존 공용 비밀번호 | 현재 코드가 허용하는 기존 범위만 유지 | 차단 | 차단 |
| owner 만료/폐기/비인증 | 기존 공개 정책과 별개 | 차단 | 차단 |

제안 계약:

1. 서버 전용 `MEAL_RECORD_OWNER_PASSWORD_HASH`는 scrypt 검증값으로 보관. 공용 비밀번호와 동일 비밀번호 사용을 검증 단계에서 거부합니다. Nutrition/Wellness의 기존 세션은 자동 권한 승격 근거로 쓰지 않습니다.
2. 로그인 성공 시 별도 `meal_note_owner_session` 쿠키 발급. `HttpOnly; Secure; SameSite=Strict`, 서버 TTL 30분. Redis에는 토큰 원문 대신 SHA-256 digest 키와 `{subject, role:owner, capability:quick_record, verifierVersion, expiresAt}` 저장. verifier 변경·폐기·로그아웃·세션 만료 시 다음 요청부터 거부합니다.
3. 제안 `MEAL_QUICK_RECORD_ENABLED` 기본 OFF. 미설정/잘못된 값/세션 저장소 장애/스키마 불일치 시 닫힌 상태를 유지합니다. 환경변수는 이번에 만들거나 설정하지 않았습니다.
4. `/api/owner/*` 분기는 기존 공개 호스트 인증 생략 경로보다 먼저 처리하고, GET·POST·PATCH·사진·보완·분석·작업 조회 모두 독립 `requireMealOwner`를 통과해야 합니다. owner 쿠키를 일반 `/api/meals`·`/api/media`의 공유 조건 완화에 쓰지 않습니다.
5. 쓰기에는 고정된 허용 origin, CSRF 토큰, Fetch Metadata 검증, rate limit, 크기/타입 제한. `role`, `ownerId`, client의 `shared` 값은 권한 증명으로 수용하지 않습니다.
6. owner 조회는 서버 고정 subject 범위. Notion 부모 data source, 기존 page ID/관계/공유 projection 검증을 거칩니다. 비공개 미디어는 전용 owner 프록시로 제공하고 원본 signed URL을 응답·로그에 넣지 않습니다.
7. 새 웹 초안은 비공개 기본값. 기존 ChatGPT/Notion 기록의 공유 설정은 유지. 신규 공유 전환은 명시 동작으로 별도 검토하며 자동 공유하지 않습니다.
8. 로그아웃/역할 전환 시 메모·사진 캐시·작업 화면을 정리. 미완료 요청의 개인 데이터는 다른 사용자 브라우저 상태에 섞지 않습니다.

이 설계는 권한을 추가하는 변경이므로 먼저 사용자 승인이 필요합니다. 현재 시안의 역할 선택기는 화면 검토 도구이며 실제 권한 검증을 구현한 것이 아닙니다.

## 4. 승인받을 정확한 정책 변경안

아래 문구는 **제안**이며 원본 정책 파일에는 적용하지 않았습니다.

`AGENTS.md`의 기존 “Food entries are CREATED/EDITED/DELETED in Notion ONLY. No meal-write endpoints or client meal-entry form.”에 대한 한정 예외:

> 기본 식단 관리는 Notion-only를 유지한다. 사용자가 승인한 Quick Record 기능에 한해, 독립적으로 검증된 owner 세션과 서버 기능 플래그가 모두 유효할 때 소유자 전용 웹 폼/API로 Meal Log 생성·수정 및 그 식단의 Food Intake·Meal & Feeling·Water Log·원본 사진 연결을 허용한다. 강사·공용·비인증 세션에는 이 예외를 적용하지 않는다. 신규 식단 삭제 API, 대량 수정/재키잉, DB 스키마 변경, 강사 평가/확정 분석 변경 및 운영 배포는 별도 승인 없이는 금지한다.

AC-19 변경 제안:

- **AC-19a:** 강사/공용/비인증/만료 세션 또는 flag OFF → 신규 식단 폼·API 쓰기 차단, 원격 변경 0건.
- **AC-19b:** 승인된 owner + flag ON → 허용된 식단 필드/자식만 생성·부분 수정, read-back 검증. 공유·강사 원문·확정 보고서·미요청 필드 보존.
- **AC-19c:** 삭제·부모 DB 불일치·다른 subject·오래된 revision → 차단. 불명확한 생성 결과를 새 생성으로 재시도하지 않음.

디자인 문서의 “Meal cards are read-only”는 강사/공유 카드에 유지하고, owner 전용 편집 화면 예외만 명시하는 변경을 제안합니다.

**승인 요청 단위:** 위의 정책 예외, 별도 owner 비밀번호/세션, 신규 초안 비공개 기본값으로 **로컬·가상 어댑터 기반 구현**을 진행하는 것. 실제 운영 기능 ON, 환경변수 등록, 운영 데이터 쓰기, 스키마 변경, 새 인프라 구매 및 배포 승인은 포함하지 않습니다.

## 5. 저장·분석·사진 계약 설계

### 저장 및 기존 데이터 보호

- 같은 draftId/requestId/payload → 같은 작업 재개. 같은 requestId에 다른 payload → 409. 메뉴/음료 배열 순서 변경으로 ID를 새로 만들지 않습니다.
- 입력에 없는 필드는 미변경, 명시 null은 지원 필드의 사용자 해제 의사로만 처리. 기존 사용자 평가·메모·강사 의견·사진 배열을 전체 치환하지 않습니다.
- 부모 식사 확보/검증 → intake → feeling → water → photo attach → 각 read-back → 필요한 기존 동기화. DB별 결과를 `{not_started, writing, verified, failed, unknown_outcome}`로 보관합니다.
- 생성 응답 유실 시 성공 여부를 조회·운영 확인하기 전 생성 반복 금지. 단계별 page ID, 요청 hash, 예상 값, revision을 기록. 실패 항목만 재시도하고 성공한 관계를 삭제하지 않습니다.
- `Meal Log.식사 메모`의 사용자 원문을 유지한 버전형 메타 구역 제안. 실제 스키마 확인 후 정해진 경계만 patch. 손상·중복 경계는 원문 보존 및 충돌. 공유 projection에서 관리 메타를 제거하되 기존 공유 메모 공개 정책은 유지합니다.
- 활성 초안/unknown_outcome/create marker에는 임의 TTL을 부여하지 않습니다. 기존 Redis의 영속성·eviction·용량·복구 한도가 이를 보장하는지 확인해야 합니다. 보장이 없으면 서버 영속 초안을 활성화하지 않고 로컬 임시 상태로 명시합니다. 추가 저장소는 별도 승인 사항입니다.
- 날짜 미확인 후보에 현재 시각을 넣어 Notion에 생성하지 않습니다. 현지 시각+offset+출처를 보존하고 기존 리포트 KST 귀속·14/15분 경계·익일 처리를 그대로 검증합니다.
- 제공/주문량은 실제 개인 섭취량으로 확정하지 않습니다. 조금/개수/비율은 g/mL 근거가 있을 때만 환산. 모든 미산정은 null, 명시 미섭취만 실제 0. 기존 영양 분석의 partial coverage 및 snapshot revision 검사를 재사용합니다.

### 제안 API 경계

| 경계 | 역할·계약 |
|---|---|
| `/api/owner/session` | 독립 owner 인증 발급·폐기. 공유 링크 교환과 분리 |
| `/api/owner/meals`, `/drafts`, `/:id` | owner만 목록/진행·초안·시작·종료·필드 patch. 삭제 미지원 |
| `/api/owner/meal-pending`, `/operations/:id` | owner 범위의 보완·부분 성공·unknown_outcome 조회 |
| `/api/owner/meal-photos`, `/media/...` | 업로드와 연결 작업 분리, 원본 bytes/hash와 첨부 read-back 확인 |
| `/api/owner/meals/:id/analyze` | owner 범위와 최신 revision 확인 후 서버 내부 분석. 브라우저에 자동화 bearer 전달 금지 |
| 기존 `/api/water` 및 공유 API | 계약 유지. 공통 코어를 추출하더라도 공개/owner relation 정책은 분리 검증 |

실제 라우트 추가는 승인 후에만 수행합니다.

### 사진·인프라 확인 필요사항

- Notion은 file upload 생성→multipart 전송→files 속성 첨부를 지원합니다. 현재 JSON 전용 `notion()`에 multipart body를 억지로 넣지 않고 별도 서버 어댑터로 확장할 계획입니다. [Notion 파일 업로드 문서](https://developers.notion.com/guides/data-apis/working-with-files-and-media).
- 기본 Vercel 요청 한도 4.5MB와 제안된 장당 10MB는 충돌합니다. 2026-11-20 발표된 20MiB opt-in은 Performance 메모리 설정을 요구하므로 현재 배포에 활성화돼 있다고 가정하지 않습니다. [Vercel 공식 변경 안내](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib).
- 기존 인프라만 사용하는 1차 제안은 요청별 원본 3MiB 이하 순차 전송입니다. 초과 원본은 보존·보류하고 전체 완료를 표시하지 않습니다. 장당 10MB를 지원하려면 배포 설정/요금 영향 확인 및 별도 승인 후 더 큰 요청 경로를 검증해야 합니다. 임의 리사이즈로 원본을 대체하거나 공개 외부 버킷을 만들지 않습니다.
- 실제 MIME/매직바이트/손상/개수·크기 검증, HEIC 처리, 원본 해시, 만료 URL 재조회, 공유 해제 후 접근 차단은 아직 구현·실검증 전입니다.
- 원본 사진/영수증을 외부 AI에 보내는 범위는 별도 소유자 동의를 확인합니다. 이번 시안은 외부 모델·GPS·EXIF 추출·원격 업로드를 사용하지 않습니다.

## 6. 가상 시안과 디자인 적용

- 공통 `DiaryShell`, `ReviewHeader`, `DiaryNav`의 네 메뉴, `DiaryIcon`, `Disclosure`, `FeedbackMessage`를 그대로 import합니다. Next Link만 로컬 화면 전환으로 대체했습니다.
- `app/styles.css` → `diary.css` → `phase2.css` 순서로 기존 CSS를 읽고 `.qr-*` 범위 스타일만 추가합니다. 실제 `editorial-app`의 배경 `#faf7f2`, 표면 `#fffdf9`, 텍스트 `#342d27`, 로즈 헤더 `#b64c68/#943951`, 기존 폰트를 사용합니다.
- S01~09의 정보 위계·입력·오류/부분 저장 상황을 가상 데이터로 검토합니다. 복사 시 메뉴만 재사용, 식후 평가 기본값 없음, 용량 미확인과 0 구분, 텍스트 입력 이스케이프, 역할 전환 시 로컬 사진·입력 정리를 확인합니다.
- 원본 사진 없음은 중립 플레이스홀더로 표시. 생성 음식 사진/운영 사진·평가를 fixture로 사용하지 않습니다.
- 저장은 **현재 탭의 임시 입력 상태**입니다. 새로고침/탭 종료 복구, Notion 저장, AI 파싱·분석, 그룹 자동화, 원격 재시도·권한은 구현하지 않았습니다. 시안에서 Notion 저장 완료로 표시하지 않습니다.
- 개발 검토 도구의 role/feature 선택은 실제 인증·환경 플래그가 아닙니다. 운영 앱·네비게이션에는 연결하지 않았습니다.

실행: 저장소 루트에서 `node design/quick-record/preview-server.mjs`, `http://127.0.0.1:8788`.
기존 설치의 `esbuild`를 사용하며 의존성을 추가하지 않았습니다. 서버는 localhost에만 바인딩하고 HTML/JS/CSS/기존 로컬 폰트만 GET으로 제공합니다. API·파일 쓰기 요청은 제공하지 않으며 CSP `connect-src 'none'`입니다.

## 7. 검증·추적표 및 다음 단계

- 기능 MN-F01~17, 화면 MN-S01~09, 예외 EX-01~24, QA QR-QA-01~60 전체 추적표: `qa/quick-record-r0-matrix.md`.
- 실행 결과와 증적은 `qa/quick-record-r0-validation.md` 및 `qa/quick-record-r0-evidence/`에 별도로 기록합니다. 가상 UI 검증은 서버 권한/저장 인수 통과로 계산하지 않습니다.
- R0 승인 전 운영 기능 인수 기준의 완료 수는 **0/60**입니다. F16 일부 화면 검토 및 S01~09 시안 증적만 제공합니다.

승인 후 최소 구현 순서:

1. 승인된 정책 문구 반영 → owner 인증/분기/flag OFF → 모의 권한·CSRF·폐기 테스트(QA01~03/29/51/58/60).
2. 순수 검증/상태 모델·stable ID·지속 저널과 모의 Notion/Redis 어댑터 → 생성 응답 유실·부분 성공·충돌·복구 테스트.
3. 사진 원본 처리 및 read-back, S01~06 실제 owner 전용 UI 연결. 전역 공유 카드/강사 기능 회귀.
4. 기존 수분·영양 계산 코어 재사용, 파싱 프리뷰/보완·사후·반복 구현. 새 API가 비공개 자료를 공유 응답에 섞지 않는지 확인.
5. 60개 인수·기존 회귀·모바일/PC/키보드 및 가능한 실기기 검증. 실기기 미실행은 별도 미해결로 기록.
6. 실제 스키마·인프라 및 운영 쓰기 테스트는 별도 승인 범위에서 수행. 모든 활성 P0 통과 후에도 운영 활성화·배포는 다시 별도 승인 필요.

롤백 설계: 신규 플래그 OFF, 신규 진입·쓰기 차단. 기존 식단/사진/사용자 평가/강사 총평/확정 분석/성공 작업 ID를 유지하고 Redis·Notion 일괄 삭제는 하지 않습니다.
