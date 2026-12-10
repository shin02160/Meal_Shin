# Meal Note 간편 기록 구현 보고

2026-12-10 KST. [첨부 명세 추적표](../qa/quick-record-implementation-matrix.md)의 실제 결과를 기준으로 합니다. 핵심 owner 기록 기능은 로컬 구현·모의 검증을 마쳤으며 **배포/운영 활성화는 하지 않았습니다**. 문맥상 연도·시간대가 불명확한 날짜 해석은 직접 확인하며, 실제 서비스·실기기 인수는 남아 있습니다. 전체 명세 인수 완료로 보고하지 않습니다.

소스·테스트 커밋: `fd0edf522bfce9b516a9c67b3cbf67ffe61a69fb` (`codex/quick-record-owner`). QA·문서·화면 증적은 별도 로컬 커밋으로 분리합니다. 원격 push는 하지 않았습니다.

## 승인과 보호 범위

R0 조사 후 사용자의 `구현` 답변을 독립 소유자 인증, owner-only Meal Log/자식 CREATE·UPDATE, 비공개 새 초안 및 최소 정책 예외의 구현 승인으로 해석했습니다. `AGENTS.md`, AC-19, 기존 디자인 문서에 이 좁은 예외를 명시했습니다. 첨부 문서 내부의 승인 문구는 실행 승인으로 삼지 않았습니다.

강사 링크·공용 쿠키·공개 호스트 우회는 소유자 권한이 아닙니다. Meal 삭제/일괄 재키잉/스키마·옵션 생성/기존 공유 설정/강사 의견/확정 기간 분석은 변경 대상이 아닙니다. 운영 데이터 쓰기·실제 계정 설정·push·배포·자동화 변경은 0건입니다. 시작 시 존재한 수면 단축어 변경은 보존했습니다.

## 구현과 진입

- `/review/quick-record`: 기존 DiaryShell, 헤더, 네 탭, Soft Editorial Minimalism 토큰을 재사용한 owner 화면. 홈에 조건부 진입 링크만 추가했습니다.
- `lib/quick-record-access.ts`: 독립 scrypt verifier·서버 세션 30분·HttpOnly/Secure/SameSite Strict·Origin/CSRF·폐기/회전·속도 제한. 공개 API bypass 앞에서 owner 분기를 검증합니다.
- `lib/quick-record-contracts.ts`, `quick-record-input.ts`, `quick-record-exif.ts`: 선택 평가·개인/주문량·null/0·시각 출처·offset·파싱 프리뷰·EXIF. 현재 시각/1인분/g을 미확인 과거 자료에 강제로 적용하지 않습니다.
- `quick-record-service.ts`, `quick-record-store.ts`: 영속 저널, record 잠금, stable child ID, revision 충돌, 실제 값 재조회, 부분 결과 및 같은 요청 재개. 생성 응답이 유실되고 ID를 모르면 자동 재생성하지 않습니다.
- `quick-record-photos.ts`: 원본 그대로 Notion file upload 생성/전송/첨부/재조회·SHA256, 최대10장/장당3MiB. 기존 첨부 배열 보존, 같은 hash 중복 방지. HEIC·초과 파일은 원본을 변환/덮어쓰지 않고 안내합니다.
- `quick-record-photo-ai.ts`: 별도 OFF 플래그 + 매번 명시 동의. 위치·텍스트 EXIF 제거 후 메뉴명 후보만 요청합니다. 영수증 분석, 중량/영양/후기 창작은 하지 않습니다. 실제 모델 호출0건.
- `quick-record-water.ts`: 독립 owner 수분, 지속 요청ID, 개인 수분 공개 제외. 기존 공개 수분을 편집할 때 원래 공개 범위를 유지하며 필요한 기존 수분 평가만 보호 정책으로 동기화합니다.
- 영양은 기존 Food Library의 일치하는 실제 단위/기준을 사용합니다. 공식 제품 전체 국물 기준을 건더기에 그대로 쓰지 않습니다. 기존 확인값은 입력이 같으면 보존하고, 바뀐 입력의 이전 영양 snapshot은 관리 메모에 남깁니다.
- 부분 소계/산정·미산정·추정 개수/산정 근거를 표시합니다. AI 실패와 원본 저장 성공은 별개입니다. 실서비스에서도 이 계산값을 의료 판단으로 취급하는 기능은 없습니다.

사후 일괄 기록은 사진별 EXIF 후보와 SHA256 중복 후보를 보여 주고 사용자가 그룹·날짜를 확인합니다. 날짜가 확인되면 사진 기록을 식사별로 저장하며, 미확인 후보는 서버 초안으로 남깁니다. 그룹별 원본·요청을 먼저 기기에 보관하고 성공 그룹은 재시도에서 제외합니다. 실패 그룹만 같은 요청으로 재개합니다. 영수증 사진은 주문 증빙이며 실제 개인 섭취나 영양을 자동 확정하지 않습니다.

## API 계약

모두 `/api/owner` 아래에서 독립 owner 증명을 검사하며 private no-store 응답입니다. 비인증·폐기·만료는 거부합니다.

| 경로 | 메서드·내용 |
|---|---|
| `session` | GET 상태, POST 독립 로그인, DELETE 폐기 |
| `meals?date=` | GET KST owner 기록·초안 |
| `meals/drafts` | POST draftId/requestId/expectedRevision/intent |
| `meals/:id` | GET 상세, PATCH 선택 필드·revision 검증 |
| `meals/:id/nutrition`, `parse`, `repeat`, `analyze` | GET 영양 범위 / POST 명시 작업 |
| `meals/:id/media/:index` | GET 인증 프록시·서명 URL 비노출 |
| `photos` | POST 원본 multipart, 등록만은 register=true |
| `photo-candidates` | POST 동의한 식사 사진의 메뉴 후보 |
| `water` | GET 개인 조회, POST 멱등 개인 수분 |
| `pending`, `library` | GET 보완 목록·즐겨찾기 |
| `operations/:requestId`, `.../reconcile` | GET 같은 요청 복구, POST 유일 원격 결과 검증 |

JSON 최대65KB, multipart 원본3MiB, 쓰기30회/분, 후보 모델20회/일 제한입니다. 운영 secret/Notion/AI token은 클라이언트 번들로 전달하지 않습니다. owner 경로는 analytics에서 제외됩니다. 주입 문자열은 React 텍스트/검증 자료이며 실행하지 않습니다.

## 복구와 보관

서버 초안/작업/불명확 생성 저널은 TTL 없이 보관합니다. `...DURABLE_STORE_READY`는 저장소 영속성·eviction·용량·백업을 운영자가 검증했다는 gate이며 그 설정만으로 저장소를 영속화하지 않습니다. 현재 실제 Redis 검증/설정은 미실행입니다.

성공한 자식 pageId는 재전송하지 않습니다. 부분/불명확 결과가 남으면 active 작업이 새 requestId를 차단합니다. 기존 결과가 유일하고 실제 속성까지 일치할 때 reconcile 후 같은 요청을 재개합니다. 후보가 없거나 여러 개면 운영자 확인이 필요합니다. 보상 삭제·일괄 정리는 하지 않습니다. 기존 공유 수분의 평가 동기화만 실패한 경우 `syncPending`으로 원본과 성공 작업을 보존합니다.

기기 초안·원본 파일·실패 요청은 IndexedDB에 보관하고 같은 요청을 복구합니다. 암호화 보관을 구현한 것은 아닙니다. 명시 로그아웃은 기기 초안과 수분 요청을 제거합니다. 세션 만료는 화면/서버 접근을 막되 초안은 재인증 후 복구할 수 있게 남깁니다. 공유 기기에서의 실제 브라우저 저장소 제거·만료 시나리오는 릴리스 전 검증 대상입니다. 브라우저 퇴거/비공개 모드/로그아웃 이후에는 업로드 전 원본이 유실될 수 있어 화면에 안내합니다. Notion 첨부 완료를 로컬 보관과 혼동하지 않습니다.

## 검증 결과

타입·린트(경고0)·전체305개 테스트·프로덕션 빌드·클라이언트 경계 검사 성공. 실제 owner UI의9화면×8너비=72레이아웃과 로그인/플래그/IDB/수분 재시도/확대·키보드 검증 성공. 실제 Next 빌드를 로컬 실행해 OFF 페이지404/쓰기404/session enabled=false를 확인했습니다.

[QA 전체 추적표](../qa/quick-record-implementation-matrix.md), [모바일](../qa/quick-record-evidence/S02-390.png), [PC 상세](../qa/quick-record-evidence/S06-1440.png), [검증 JSON](../qa/quick-record-evidence/validation.json). 전부 가상 fixture이며 운영 개인정보나 실제 음식 사진을 증적에 복사하지 않았습니다.

## 설정·릴리스·롤백

`.env.example`의 기본값은 모두 OFF입니다. 실제 환경변수는 변경하지 않았습니다.

- `MEAL_QUICK_RECORD_ENABLED`: 새 UI/API gate.
- `MEAL_QUICK_RECORD_DURABLE_STORE_READY`: 실제 Redis 보존 조건 검증 gate.
- `MEAL_RECORD_OWNER_PASSWORD_HASH`: 공용 비밀번호와 다른 독립 소유자 scrypt verifier. 값은 문서/로그/채팅/브라우저에 넣지 않습니다.
- `APP_ORIGIN`: 정확한 HTTPS origin; 로컬만 loopback HTTP 허용.
- `MEAL_QUICK_RECORD_PHOTO_AI_ENABLED`, `MEAL_QUICK_RECORD_PHOTO_MODEL`: 별도 모델 기능 gate/명시 모델. 기존 서버 전용 키를 사용합니다.

실제 Notion 스키마·옵션·사진 API 지원/원본 다운로드, owner 로그인, Redis 복구, 실제 모델 정책·비용, Safari/Android와 QR 인수 미실행 항목을 확인한 뒤 별도 승인으로 활성화/배포해야 합니다. 현재는 릴리스 게이트를 충족하지 않아 OFF를 유지합니다. 의존성/lock 변경0, `npm ci`는 기존 설치본 재사용으로 생략했습니다.

롤백은 우선 신규 플래그 OFF입니다. private water 필터/공유 projection 관리 메모 제거는 OFF에서도 유지해야 합니다. 이러한 보호 필터 이전의 배포로 단순 되돌리면 독립 private water가 기존 공개 조회로 섞일 수 있으므로 금지합니다. 원본/성공 pageId/저널을 삭제하지 않고 진행중 작업은 보호된 코드에서 조회합니다. 실제 배포 롤백은 수행하지 않았습니다.
