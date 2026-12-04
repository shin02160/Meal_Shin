# Apple Health V1.1 QA — 2026-12-04 KST

## 원인 및 구현

V1.0 검증기는 stage 영문 enum만 허용하고 unknown은 정규화에서 제외했다. 실기기 Source 빈값을 Watch로 바꾸는 것은 근거 없는 분류다. 코어 수면 문자열을 그대로 전송하면 stage 검증에서 422가 날 수 있다. 실제 요청 원문을 수집하지 않아 과거 422의 단일 원인을 단정하지 않았다.

V1.1은 수집 경로·기기 확인 상태를 분리하고 unknown 대표 수면을 부분 측정/검증 대기로 계산한다. dry-run은 쓰기 비활성 상태에서도 인증 후 사용 가능하며 외부 서비스 호출이 없다. 미확인 자료의 일반 요청도 운영 저장을 보류한다. 기존 DB 스키마/수동 데이터 변경 없음.

## 수행 결과

- 전체 테스트: 207 PASS / 0 FAIL (`apple-health-v11-tests.txt`). 식단·수분·분석 기존 회귀 포함.
- TypeScript, ESLint, Next production build PASS.
- unknown 자정 통과, 중복 합산 방지, 충돌 409, 잘못된 날짜/한글 단계 422, 빈 샘플 no_data PASS.
- dry-run: 유효 토큰 검증, 비활성 모드 사용, 인증 실패 401, Redis/Notion 호출 0회 PASS (격리 모의 서비스).
- 동일 unknown 반복 요청: 기존 완료 측정·수동 9개 속성 그대로, 추가 생성/수정 0회 PASS.
- 기존 Notion 장애·동시성·읽기 검증·보호 마커·429 테스트 유지 PASS.
- PC/모바일 공통 UI SSR 및 Chromium 320/390/1440 실제 렌더링: 기기 미확인·검증 대기 및 기간 분리 표시 PASS, 가로 넘침 없음. 아코디언 열기/닫기 PASS.
- 캡처는 격리 QA 샘플이고 운영 수면 데이터가 아님. 실제 iOS/Android 기기 검증 아님. 하이드레이션 및 기존 단계 선택 이벤트를 이번 정적 렌더링 검증으로 대체하지 않음.
- Cherri v2.4.0 unsigned 컴파일 PASS. plist 네이티브 건강 액션·날짜/타입 필터·dry-run URL·동적 Bearer 연결 구조 확인. 기본값 동일 경고 1개는 기능 오류가 아님. 중첩 필터 후처리 필수.

## 미완료 및 제한

- 새 Cherri의 macOS 서명, iPhone 설치·21개 실측 샘플 재실행은 미검증.
- 실제 토큰의 운영 dry-run 성공 응답은 비밀값을 읽지 않아 미검증. 운영 인증 실패 및 조회 검증은 배포 후 별도 기록.
- 실측 Source 검증 및 Notion 저장 시험은 운영 미검증 데이터 저장 금지 조건에 따라 수행하지 않음. 부분 측정 운영 저장 정책 승인 전에는 저장 보류.
- 서버가 클라이언트의 Watch 선언을 원격 증명하지는 않는다. 건강 원본·출처 대조는 실기기 검증 필요.
- Notion 앱 직접 생성은 Redis 잠금에 참여하지 못하는 기존 제한 유지. 중복 발견 시 삭제·병합하지 않음.

## 변경 파일

- lib/sleep-health-{contracts,normalize,sync,properties,summary}.ts: 계약·출처 검증·dry-run·저장 차단·조회 메타데이터·기간 분리.
- app/review/sleep-health.tsx: 수집 경로/기기 미확인 표시 및 기간 미확인 일수.
- tests/sleep-health{,-api,-ui}.test.ts: 날짜·중복·충돌·무쓰기·기존 데이터 보호·상태 표시.
- docs/APPLE_HEALTH_SETUP.md, APPLE_HEALTH_V1_1.md: 배포 상태 수정 및 API/기기 가이드.
- docs/shortcuts/meal-sleep-v11.cherri 및 unsigned 산출물: 전체 검증 전용 단축어.
- scripts/finalize-sleep-shortcut.py: Cherri 2.4 필터 후처리 및 구조 검사.
- scripts/verify-sleep-v11.ts: 운영 데이터 없는 PC·모바일 샘플 렌더링.
- .gitattributes: Cherri LF 보존 및 unsigned 바이너리 구분.
