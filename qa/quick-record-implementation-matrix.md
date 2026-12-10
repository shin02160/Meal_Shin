# 간편 식사 기록 구현·QA 추적표

2026-12-10 KST. `구현` 답변에 따른 소유자 예외 구현입니다. 운영 인수 완료표가 아닙니다. **실제 서비스·운영 데이터·실기기 미검증 항목은 통과로 계산하지 않습니다.**

## 기능 MN-F01~17

| ID | 기능 | 결과 | 실제 코드·범위 |
|---|---|---|---|
| MN-F01 | 소유자 전용 쓰기/플래그 | 구현·모의 검증 | quick-record-access/api; 독립 세션, Origin/CSRF, 플래그 OFF, 폐기 |
| MN-F02 | 사진/텍스트 우선 | 구현·모의 검증 | 서버 초안/IndexedDB와 실제 Notion 첨부 상태 분리 |
| MN-F03 | 시작·종료·재개 | 구현·모의 검증 | 같은 mealId, 후보 시각, 종료 중복 보호 |
| MN-F04 | 실제 섭취 | 구현·모의 검증 | 개인/공동 주문, 전량/비율/조금/미섭취·국물 |
| MN-F05 | 식후 느낌·활동 | 구현·모의 검증 | 선택 입력·부분 patch·기존 평가/강사 필드 보호 |
| MN-F06 | 복수 음료·수분 | 구현·모의 검증 | 소수 preset/null, 비공개 독립 수분, 요청 재사용 |
| MN-F07 | 저장 요약·재시도 | 구현·모의 검증 | 단계 저널·read-back·unknown 차단·reconcile |
| MN-F08 | 보완·편집 | 구현·모의 검증 | 동일 자식 ID, 유예/추정 유지, 사진 오류는 해소 처리 금지 |
| MN-F09 | 사진 원본 | 구현·모의 검증 / 실제 API 미검증 | 생성→전송→첨부→원본 SHA256; 3MiB/10장; HEIC 거부 |
| MN-F10 | 짧은 입력 | 구현·모의 검증 | 평가·활동·메뉴 비율·음료·명시 시작/종료 후보 프리뷰. 날짜의 연도/시간대 문맥은 직접 확인 |
| MN-F11 | 영양/부분 합계 | 구현·모의 검증 / 모델 실연동 미검증 | 동일 단위 Food Library 환산·null/0·범위·근거·기존 확인값 보존; opt-in 사진 메뉴 후보만 AI |
| MN-F12 | 사후 일괄 | 구현·부분 검증 | EXIF·중복 hash 후보/수동 그룹/선택 식사별 저장, 날짜 미확인은 서버 초안. 실패 그룹 재개 구현; 실제 파일/장애 조합은 미검증 |
| MN-F13 | 반복 식단 | 구현·모의 검증 | 최근 날짜 기록·즐겨찾기 메뉴만 새 초안에 복사 |
| MN-F14 | 날짜·시간대 | 구현·모의 검증 | offset·현지/KST 병기·EXIF offset 없음 보류. 기존 KST 집계 유지 |
| MN-F15 | 기존 데이터/분석 호환 | 구현·회귀 / 운영 전후 미검증 | 공유/강사/확정 보고서 보호. 기존 공유 수분 변경 시 보호 정책을 따르는 syncPending 재시도 |
| MN-F16 | 반응형·접근성 | 부분 검증 | 9화면×8너비, 키보드/200% 확대. 실기기·스크린리더·전체 대비 감사 미실행 |
| MN-F17 | 여행 연계 | 보류·승인 범위 제외 | 외부 여행/장소/일정/지출 연계 미구현·수정 없음 |

## 화면 MN-S01~09

`app/review/quick-record/quick-record-screen.tsx` 실제 컴포넌트 + 격리된 모의 HTTP입니다. R0 시안 서버와 별개입니다. 모든 화면에 가상 자료 표식이 있습니다.

| ID | 화면 | 결과 | 모바일/PC 증적 |
|---|---|---|---|
| MN-S01 | 홈 | 8너비 확인 | [모바일](quick-record-evidence/S01-390.png) / [PC](quick-record-evidence/S01-1440.png) |
| MN-S02 | 사진 우선 기록 | 8너비 확인 | [모바일](quick-record-evidence/S02-390.png) / [PC](quick-record-evidence/S02-1440.png) |
| MN-S03 | 식사 마무리 | 8너비 확인 | [모바일](quick-record-evidence/S03-390.png) / [PC](quick-record-evidence/S03-1440.png) |
| MN-S04 | 저장 결과 | 8너비 확인 | [모바일](quick-record-evidence/S04-390.png) / [PC](quick-record-evidence/S04-1440.png) |
| MN-S05 | 보완할 기록 | 8너비 확인 | [모바일](quick-record-evidence/S05-390.png) / [PC](quick-record-evidence/S05-1440.png) |
| MN-S06 | 기록 상세 | 8너비 확인 | [모바일](quick-record-evidence/S06-390.png) / [PC](quick-record-evidence/S06-1440.png) |
| MN-S07 | 수분 빠른 추가 | 8너비 확인 | [모바일](quick-record-evidence/S07-390.png) / [PC](quick-record-evidence/S07-1440.png) |
| MN-S08 | 사후 모아 기록 | 8너비 확인·식사별 저장/미확인 서버 초안 | [모바일](quick-record-evidence/S08-390.png) / [PC](quick-record-evidence/S08-1440.png) |
| MN-S09 | 반복 식단 | 8너비 확인 | [모바일](quick-record-evidence/S09-390.png) / [PC](quick-record-evidence/S09-1440.png) |

## 예외 EX-01~24

| ID | 조건 | 처리 및 검증 범위 |
|---|---|---|
| EX-01 | 사진 없음/메뉴 없음 | 텍스트 또는 빈 메타 초안 허용 범위 검증, 완전히 빈 저장은 차단/취소 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-02 | EXIF 없음, 과거 사진 | 날짜 미확인 보류, 현재 날짜 자동 확정 금지 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-03 | 시각/시간대 충돌 | 원문 보존, 수정 가능한 후보, 자정 넘김 확인 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-04 | 종료 미기록/시작 누락 | 시간 미산정 및 속도 분모 제외, 종료 정보만 보완 가능 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-05 | 동일 식사 복수 후보 | 날짜·메뉴·시간·사진 후보 선택, 자동 병합 금지 / 수동 대상 선택 구현·복수 후보 전용 검증 부분 |
| EX-06 | 공동 주문/영수증만 있음 | 주문량과 개인 섭취 구분, 영양은 잠정/미산정 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-07 | 모호한 비율/소량/개수 | 원문 보존, 중량 임의 확정 금지, 추정 근거 기록 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-08 | 음료 용량 미확인 | 수분 기록은 가능, 합계 제외 및 보완 표시 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-09 | 국물 안 먹음/해당 없음 | 명시 0과 미기록 분리, 재료 영양은 별도 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-10 | 입력 검증 실패 | 해당 필드 오류, 나머지 입력 유지. 음수/mL 단위 혼용/비율>1/만족도 범위 초과 차단 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-11 | 더블탭/네트워크 재전송 | 동일 requestId, 중복 자식 0, 버튼 진행 표시 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-12 | 원격 생성 응답 유실 | 검증 대기, 저널로 중복 차단, 운영 확인 경로 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-13 | 자식 DB 일부 실패 | 성공 pageId 유지, 실패 단계만 재시도 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-14 | AI 인식/분석 실패 | 식사·사진 보존, 분석 실패 표시, 직접 입력/재분석 가능 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-15 | 사진 업로드 실패/형식 미지원 | 첨부 실패 표시, 원본 보존 가능한 범위 안내, 재시도/변환 / PNG/구조검사·클라이언트 decode; HEIC 거부·완전 서버 JPEG decoder 미구현 |
| EX-16 | 동시 수정/Notion 직접 수정 | 409, 최신 값과 내 입력 비교, 무단 덮어쓰기 금지 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-17 | 세션 만료/공유 해제 | 접근 차단, 재인증 유도, 비공개 캐시 제거 / 서버 세션 차단/명시 로그아웃 IDB 제거. 만료 시 화면 차단, 기기 초안은 재인증 후 복구; 공유기기 실검증 필요 |
| EX-18 | API 조회 실패/페이지네이션 중단 | 빈 기록으로 표시하지 않음, 부분 조회 구분, 합계 확정 보류 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-19 | 기존 스키마/선택값 변경 감지 | 기능 차단/진단, 자동 속성 생성·변경 금지 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-20 | 목표 동기화 실패 | 원본 저장 상태 유지, syncPending·재시도, 확정 평가 보호 / 기존 공유 수분에만 syncPending, 확정 보호. 실제 통합 미검증 |
| EX-21 | 휴대폰 새로고침/탭 종료/오프라인 | 초안 및 작업 ID 복구, 로컬 vs Notion 상태 명시 / IndexedDB/요청 복구 모의검증; 실제 종료·오프라인 부분 |
| EX-22 | AI 결과 늦게 도착 | 최신 revision 불일치 시 적용하지 않음 / 서버 revision·클라이언트 input key로 이전 결과 적용 차단; 지연 E2E 부분 |
| EX-23 | 레거시 메모/키 파싱 실패 | 원문 유지, 진단 및 읽기 호환, 자동 마이그레이션 금지 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |
| EX-24 | 삭제 요청 | 이번 범위는 신규 식단 삭제 기능 제외. 기존 수분 삭제 계약 보존; 원본 식단/자식 일괄 삭제 금지 / 모의 테스트/기존 회귀로 확인; 실제 운영 미실행 |

## QR-QA-01~60

각 번호는 단일 수동 TC 전체 통과와 자동 테스트의 일부 조건 검증을 구분합니다. 자동 테스트 이름의 QR 번호는 추적 태그이며 그 번호의 실기기 인수를 뜻하지 않습니다.

| ID | 실제 결과 | 근거·남은 검증 |
|---|---|---|
| QR-QA-01 | 모의 통과 | 실제 catch-all API에서 강사/비소유자 거부, Notion 호출 0 |
| QR-QA-02 | 모의 통과 | 공용 쿠키·만료·폐기·verifier 회전 거부 |
| QR-QA-03 | 통과·로컬 빌드/모의 | 실제 Next OFF 페이지404/API404/session false |
| QR-QA-04 | 부분 검증 | 사진 등록·첨부·초안 각각 테스트; 사진만 저장 E2E 조합 미실행 |
| QR-QA-05 | 모의 통과 | 텍스트만 초안/저장, 강제 사진 없음 |
| QR-QA-06 | 부분 검증 | API 동일 ID 시작/종료·IDB 재열기 각각 검증; 실제 기기 종료 재개 미실행 |
| QR-QA-07 | 모의 통과 | 이미 종료된 식사의 다른 종료 시각409 |
| QR-QA-08 | 부분 검증 | 개별 카드 종료 대상 지정 구현; 진행중2건 시나리오 별도 미실행 |
| QR-QA-09 | 모의 통과 | 전량 이후 항목별 소량/미섭취 및 ID 보호 |
| QR-QA-10 | 모의 통과 | 국물 선택 의미 분리·명시 미섭취0/미확인null |
| QR-QA-11 | 부분 검증 | 주문/개인 분리 및 비율 검증; 각 반접시 복합 문장 전체 미실행 |
| QR-QA-12 | 모의 통과 | 정수1~5·선택값·복수 컨디션·관계 |
| QR-QA-13 | 모의 통과 | 평가 없이 저장·기본값 없음 |
| QR-QA-14 | 모의 통과 | 실제 어댑터 포만감만 변경, 만족도·키·관계·원문 유지 |
| QR-QA-15 | 모의 통과 | 산책/계단·이동 모호성·활동안함/미기록 검증 |
| QR-QA-16 | 부분 검증 | 복수 stable drink 및 기존 수분 합계 회귀; 4잔780/500 fixture 전체 미실행 |
| QR-QA-17 | 모의 통과 | 180/473/236.5 preset·소수 유지 |
| QR-QA-18 | 모의 통과 | null 용량·미확인·합계 제외 |
| QR-QA-19 | 모의 통과 | 기존 수분 평가 회귀·비공개 별도 집계 |
| QR-QA-20 | 모의 통과 | 동일/동시 요청 및 IDB 수분 재실행 같은 payload |
| QR-QA-21 | 모의 통과 | 원격 생성 후 응답 유실·새ID 차단·유일 후보 reconcile |
| QR-QA-22 | 모의 통과 | 자식429·Retry-After·성공 단계 유지·동일 요청 재시도 |
| QR-QA-23 | 모의 통과 | pageId 영속화 이후 read-back 실패·재검증 |
| QR-QA-24 | 모의 통과 | 동일 메뉴/음료 ID·직접 수정 재조회·보완 |
| QR-QA-25 | 모의 통과 | 유예/섭취 추정 유지, 확인값 승격 없음 |
| QR-QA-26 | 모의 통과 | keptEstimated로 사진/저장 오류 해결 처리 불가 |
| QR-QA-27 | 부분 검증 | 원본 업로드·중복 hash·첨부·해시 확인; 3장중1장 실패 E2E 미실행 |
| QR-QA-28 | 부분 검증 | 형식/크기/PNG CRC/구조 검증·브라우저 decode; JPEG/WebP 서버 완전 디코더 없음 |
| QR-QA-29 | 모의 통과 | 공개 media private meal404·owner 세션·private water OFF 보호 |
| QR-QA-30 | 모의 통과 | 메뉴/평가/물 및 명시 시작·종료 후보 프리뷰 검증 |
| QR-QA-31 | 모의 통과 | 모호한 소량/개수/단독 숫자 보존·중량 미추정 |
| QR-QA-32 | 모의 통과 | 실제 어댑터 100g200kcal/75g→150kcal |
| QR-QA-33 | 모의 통과 | 0/null 기준량·단위·부분 합계 기존 회귀와 validator |
| QR-QA-34 | 모의 통과 | 공동 주문/사진 후보만으로 실제 중량·영양 확정 금지 |
| QR-QA-35 | 부분 검증 | 입력 key/revision guard·known nutrient 보존; 지연 AI 전체 E2E 미실행 |
| QR-QA-36 | 모의 통과 | 기존 null/0 회귀·신규 합계 known/missing/estimated |
| QR-QA-37 | 모의 통과 | AI429/timeout/JSON 실패는 원본 변경0·분석 실패 별도 |
| QR-QA-38 | 부분 검증 | 수동 선택/그룹·hash 중복 후보·식사별 저장 구현; Chromium에서 서버 초안 저장 확인. 실제 6장/영수증 조합 미실행 |
| QR-QA-39 | 부분 검증 | 식사별 원격/서버 초안·로컬 원본/요청 유지·성공 제외 재시도 구현. 그룹1실패 주입 조합 미실행 |
| QR-QA-40 | 모의 통과 | 메뉴만 복사, 시각·사진·평가·음료·개인 섭취 초기화 |
| QR-QA-41 | 모의 통과 | +08 offset/UTC 변환·70분, KST 병기 구현 |
| QR-QA-42 | 부분 검증 | +08 100분 구간과 기존 분모 정책 회귀. 해당 조합 전체 E2E 미실행 |
| QR-QA-43 | 모의 통과 | EXIF offset 없음/날짜만/미확인 현재시각 대입 없음 |
| QR-QA-44 | 모의 통과 | 기존14/15분 경계 회귀·역전/누락 validator |
| QR-QA-45 | 부분 검증 | 기존 KST·주월 경계 회귀. 새 owner 날짜 변경 전체 동기화 모의 조합 미실행 |
| QR-QA-46 | 회귀 통과 | 기존 B단계/분석/강사·확정 보고서 포함 전체305통과 |
| QR-QA-47 | 부분 검증 | 모의 DB ID/관계/공유/원문 보존. 운영 전후 스냅샷 미실행 |
| QR-QA-48 | 모의 통과 | 레거시 키 유지·중복 child409·메타 손상 보호 |
| QR-QA-49 | 모의 통과 | 직접 Notion 수정→revision409, 쓰기0 |
| QR-QA-50 | 부분 검증 | 서비스 syncPending 재시도와 기존 hydration 보호 회귀. 실제 연결 통합 미실행 |
| QR-QA-51 | 부분 검증 | Origin/CSRF·서버 경계·analytics 제외·프록시 no-store. 실기기 저장소 검사 미실행 |
| QR-QA-52 | 브라우저 통과 | S01~09×320/375/390/430/768/1024/1280/1440=72개 |
| QR-QA-53 | 부분 검증 | 키보드·200% 확대 증적; 스크린리더/전체 대비 수동 검증 미실행 |
| QR-QA-54 | 미실행 | iPhone Safari 실기기/키보드/safe area 미검증 |
| QR-QA-55 | 부분 검증 | Chromium 파일 입력·기기 초안 복구. Android 실기기 미검증 |
| QR-QA-56 | 부분 검증 | IDB 새로고침/로그인·수분 동일 요청. 브라우저 강제 종료/오프라인 전체 미실행 |
| QR-QA-57 | 부분 검증 | 실제 어댑터105+건·기존 API실패 회귀. 중간 page실패 owner전체 조합 미실행 |
| QR-QA-58 | 모의 통과 | 입력 HTML React text·validator·동의/영수증 분석 거부·메타 제거 |
| QR-QA-59 | 보류 | MN-F17 별도 승인 연계 범위 제외 |
| QR-QA-60 | 부분 검증 | 플래그OFF 실제Next·private reader회귀. 운영 배포 롤백 미실행 |

## 실행 증거

- 전체 Node 테스트: **305/305 통과**, 실패/건너뜀0. [실행 로그](quick-record-evidence/tests.txt).
- 타입·린트(경고0)·프로덕션 빌드·서버/클라이언트 경계 검사 성공. [검증 요약](quick-record-evidence/validation.json), [빌드 로그](quick-record-evidence/build.txt).
- [실제 컴포넌트 브라우저 결과](quick-record-evidence/browser.json): 72레이아웃·6추가 확인·runtime error0·운영 쓰기0.
- [실제 Next 플래그OFF 확인](quick-record-evidence/production-off.json).
- [200% 확대/키보드](quick-record-evidence/keyboard-zoom-200.png), [모바일 저장 영역](quick-record-evidence/S02-bottom-390.png).
- 미실행: 실제 Notion 스키마/파일, 실제 Redis 지속성·eviction/용량·backup, 실제 모델 호출, iOS/Android 실기기, 운영 데이터 전후/배포/롤백. `npm ci`는 기존 설치본 재사용으로 생략; 의존성/lock 변경0.

## 구현 위치와 커밋

소스·테스트 커밋 `fd0edf522bfce9b516a9c67b3cbf67ffe61a69fb`.

| 요구사항 | 주요 파일·함수 |
|---|---|
| F01 | `lib/quick-record-access.ts`: quickLogin/requireQuickOwner/quickLogout; `lib/quick-record-api.ts`: quickRecordApi |
| F02~03 | `lib/quick-record-service.ts`: saveQuickRecord; `app/review/quick-record/quick-record-screen.tsx`: persist/openRecord |
| F04~05 | `lib/quick-record-contracts.ts`: validateQuickPatch; `lib/quick-record-store.ts`: quickRepository.prepare |
| F06 | `lib/quick-record-water.ts`: saveQuickWater/readQuickWater; quickRepository.prepare의 drink 계획 |
| F07 | saveQuickRecord/reconcileQuickJob; `local-draft.ts`: saveLocalDraft/readLocalWater |
| F08 | quickPending/quickLoad, QuickRecordScreen 보완·편집 |
| F09 | `lib/quick-record-photos.ts`: inspectQuickPhoto/uploadQuickPhoto; quickRepository.verify |
| F10 | `lib/quick-record-input.ts`: parseQuickText; 입력 key 일치 프리뷰만 적용 |
| F11 | quickNutrition/quickRepository; `quick-record-photo-ai.ts`: quickPhotoCandidates |
| F12 | QuickRecordScreen 사후 그룹 처리: hash 중복 후보/날짜 확인/개별 저널·재시도 |
| F13 | repeatQuickRecord; quickRecordApi repeat/library |
| F14 | validateQuickTime/quickCaptureTime; QuickRecordScreen localInput/formatTime |
| F15 | `lib/notion.ts`: projectMeals; `food-store.ts`: projectIntakes; `water-store.ts`: readWaterRange; `wellness-phase2.ts`: projectCaffeine; 기존 syncHydrationProgress |
| F16 | QuickRecordScreen/quick-record.css; scripts/quick-record-browser.mjs |
| F17 | 별도 연계 승인 전 구현 제외 |
