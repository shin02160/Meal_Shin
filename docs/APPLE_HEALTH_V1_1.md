# Apple 건강 수면 연동 V1.1

## 적용 범위와 저장 정책

기존 POST 경로·Bearer 인증·Sleep Log 스키마를 유지한다. 단축어는 Apple 건강이라는 **수집 경로**를 사용한다. 이 사실만으로 Apple Watch라는 **측정 기기**를 확인할 수는 없다.

- `collectionPath: appleHealth`: 수집 경로. 생략한 V1.0 요청도 호환된다.
- `samples[].sourceKind: unknown`: 기기 출처 미확인. 정상적인 검증 입력으로 수신한다.
- `measurement.deviceVerification: unverified`: 기기 미확인. `syncState: partial`, `VALIDATION_PENDING`으로 구분한다.
- 측정 기기를 확인하지 못한 데이터는 현재 운영 저장 정책상 **저장하지 않는다**. API 응답의 부분 측정 계산 결과는 검토용이다. `validation_pending`은 저장 성공이 아니다.
- 기존 Apple 건강 부분 기록도 기기를 입증할 정보가 없으므로 조회 시 기기 미확인으로 표시한다. 기존 DB 값을 수정하는 마이그레이션은 없다.
- 미확인 자료의 운영 저장은 출처·원본 구간의 실기기 검증 및 저장 정책 승인 후 별도 작업이다. 승인을 흉내 내는 클라이언트 플래그는 제공하지 않는다.
- 수동 실제 수면·취침·기상·만족도·메모·원본 키는 기존대로 보존한다. 검증 대기 자료는 기존 완료 측정값을 덮어쓸 수 없다.

## API 계약

```text
POST https://mealshin-nine.vercel.app/api/sleep/apple-health/sync?dryRun=true
Authorization: Bearer <개인 SLEEP_SYNC_TOKEN>
Content-Type: application/json
```

본문은 기존 `schemaVersion: 1` 계약이다. `requestId`, 현지 기상일인 `targetSleepDate`, `windowStart`, `windowEnd`, `collectedAt`, `samples`를 포함한다. `timeZone`은 측정 당시 확인한 IANA 시간대를 권장한다. 모든 시각은 초와 offset을 포함하는 ISO 8601이다. 서버의 기존 512KiB/2,000샘플/최대 72시간 조회 창 제한을 유지한다.

```json
{
  "schemaVersion": 1,
  "collectionPath": "appleHealth",
  "requestId": "<매 수집 시 생성한 ID; 재시도는 동일 ID>",
  "targetSleepDate": "<현지 기상일 YYYY-MM-DD>",
  "timeZone": "<측정 당시 IANA 시간대>",
  "windowStart": "<48시간 전 ISO 8601>",
  "windowEnd": "<조회 종료 ISO 8601>",
  "collectedAt": "<수집 완료 ISO 8601>",
  "samples": [{"start":"<원본 시작 ISO 8601>","end":"<원본 종료 ISO 8601>","stage":"core","sourceKind":"unknown"}]
}
```

위 값은 자리표시자이며 운영에 그대로 전송할 수 없다. 샘플 시간·단계가 실기기에서 확인된 값을 전송한다. 배열 전체를 JSON 문자열로 감싸지 않는다.

### dry-run

- `?dryRun=true`일 때만 사용한다. 본문 `dryRun`은 오류로 거부하여 우발적 저장을 방지한다. 잘못된 쿼리 값도 422이다.
- `SLEEP_SYNC_ENABLED=false`여도 유효한 Bearer 인증 후 사용할 수 있다.
- Redis 및 Notion 호출 **0회**: 잠금·속도 제한 키·요청 지문·DB 어디에도 쓰지 않는다. 따라서 Notion 연결/기존 행 충돌/실제 쓰기 권한까지 검증하는 모드는 아니다.
- `status: validated`, `persisted: false`, `validationState: pending`, `measurement.deviceVerification: unverified`, `measurement.syncState: partial`은 형식·구간 계산 통과이나 기기 출처 미확인이라는 뜻이다.
- 빈 샘플/대상 날짜에 대표 수면 없음: `status: no_data`, `validationState: no_data`, `measurement: null`. 0분 행을 만들지 않는다.
- 알려진 기기로 보고된 샘플은 `validationState: validated`를 반환할 수 있으나 기기 원격 증명 기능은 아니다.
- 응답은 `Cache-Control: private, no-store`. 원본 샘플 ID나 토큰은 반환하지 않는다.

### 일반 요청

쿼리 생략 또는 `dryRun=false`는 기존 활성화 플래그·Redis 정책을 따른다. 기기 미확인 대표 수면은 `status: validation_pending`, `persisted: false`로 응답하며 Notion을 호출하지 않는다. 알려진 Watch 요청은 기존 upsert/중복 보호/읽기 검증을 유지한다.

401은 인증 실패, 422는 형식·시각·단계 오류, 409는 출처·구간 충돌, 503은 활성화·서비스 오류다. 한글 단계가 그대로 들어오면 `samples[n].stage`와 허용 enum 안내를 반환한다. 오류에 원본 값·비밀값은 반영하지 않는다.

## 대표 수면 및 분석

동일 구간 중복 제거, 동일 단계 합집합, 서로 다른 상세 단계 겹침 409, 각성-수면 겹침 409, 현지 기상일·야간 범위·최장 대표 수면 선택을 유지한다. 알려진 Watch → 알려진 Apple 건강 → unknown 순으로 독립 출처를 선택하며 다른 출처를 합산하지 않는다. 동률·복수 기기 충돌은 자동 병합하지 않는다.

기기 미확인 자료는 완료 처리하지 않으며 주간·월간에 미확인 일수를 별도로 표시한다. 부분 측정은 실제 수면 평균·목표 달성률·Watch 단계 비율의 근거에 포함하지 않는다. 같은 날짜에 보존된 유효한 수동 실제 수면이 있으면 그 수동값은 기존 정책에 따라 사용할 수 있다.

## Cherri 전체 코드 및 빌드

전체 코드는 `docs/shortcuts/meal-sleep-v11.cherri`이다. 실토큰은 공유 소스에 넣지 않았으며 설치 질문으로 한 번 설정한다. 반복 실행 시 토큰·시간대 입력창을 띄우지 않는다. 자동화 등록은 하지 않는다. RequestID는 현재 밀리초 시각과 두 난수로 실행마다 생성한다. 실패 재시도는 새 수집을 시작하지 말고 같은 요청 본문을 유지해야 한다. 이 수동 검증 단축어에는 영속 재시도 큐가 없다.

최근 48시간 수면을 소스 필터 없이 조회한다. 확인된 한글·영문 단계만 enum으로 변환한다. 출처가 비어 있는 기기의 상황을 기준으로 모든 샘플을 `unknown`으로 전송하며 Watch라고 추정하지 않는다. 알려지지 않은 단계는 전송 전에 중단한다. 빈 결과도 요청하지 않는다. 날짜는 최신 수면 샘플 종료일로 만들고 서버가 대표 수면을 재검증한다. 여행 중 시간대가 바뀐 샘플은 현재 기기 시간대만으로 보정하지 말고 해당 원본 시간대를 먼저 확인한다.

Cherri v2.4.0으로 unsigned 컴파일을 검증했다. 이 버전의 사용자 정의 액션은 중첩 필터를 일반 사전 형식으로 직렬화하므로 아래 후처리가 **필수**다. 단순 컴파일 성공만으로 설치 가능한 건강 필터를 보장하지 않는다. 최종 unsigned 파일에는 네이티브 Type=Sleep 및 시작 날짜 필터가 들어가는 것을 plist 구조 검사로 확인했다.

```sh
cherri docs/shortcuts/meal-sleep-v11.cherri --skip-sign
python3 scripts/finalize-sleep-shortcut.py
shortcuts sign --mode anyone --input "docs/shortcuts/Meal Note Sleep V1.1 Dry Run_unsigned.shortcut" --output "Meal Note Sleep V1.1 Dry Run.shortcut"
```

서명 명령은 macOS에서 실행한다. 이 작업에서는 외부 서명 서비스에 파일을 업로드하지 않았다. 최종 unsigned 산출물을 재컴파일하면 후처리를 다시 실행해야 한다.

### 기기에서 확인할 항목

1. 설치 후 건강 읽기 권한을 허용한다. 원본 수면 샘플의 시작·종료·Value 추출을 확인한다.
2. 설치 시 개인 토큰을 한 번 입력한다. 시간대는 저장된 Asia/Seoul을 사용하며 해외 측정 기록은 당시 시간대로 설정을 수정한다. Watch Source 필터를 추가하지 않는다.
3. 결과가 `validated / pending / false`인지 확인한다. 이는 검증 대기이며 DB 저장 성공이 아니다.
4. 알 수 없는 단계는 원문을 기기 내에서 확인한 뒤 명시적 매핑을 추가한다. 수면 시간을 `inBed`로 추정하지 않는다.
5. 서버 JSON 오류는 코드·메시지만 표시한다. iOS 네트워크/건강 권한 오류는 단축어 자체 오류로 중단될 수 있으며 Cherri의 catch로 복구하는 구현은 아니다.
6. API 단계에서 422가 사라지더라도 Source 미확인 문제는 해결된 것으로 간주하지 않는다. 운영 저장은 수행하지 않는다.

## 환경변수와 배포

새 환경변수·DB 속성은 필요 없다. 기존 `SLEEP_SYNC_TOKEN`으로 dry-run을 인증한다. `SLEEP_SYNC_ENABLED`는 일반 쓰기 API만 제어하므로 검증을 위해 true로 바꿀 필요가 없다. 기존 Redis/Notion 설정을 유지한다. 배포가 완료되면 같은 운영 URL을 사용한다.


## iPhone 편집기 중복 선언 대응 — 선언 없는 전체 교체본

이름을 mnSleep으로 변경해도 iPhone 편집기의 첫 선언에서 같은 오류가 발생했다. 원인을 단순 이름 충돌이라고 단정할 수 없다. 로컬 CLI는 원본과 이름 변경본 모두 새 프로세스에서 통과했으나, 같은 프로세스를 재사용하는 컴파일 호스트의 초기화 상태는 미확인이다.

현재 `docs/shortcuts/meal-sleep-v11.cherri`는 사용자 정의 action 선언을 **0개**로 변경한 전체 교체본이다. 건강 조회·상세 추출은 내장 rawAction으로 표현하며 기존 48시간 조회, 한글 단계 변환, unknown, Bearer 입력, dry-run 요청 및 오류 표시를 유지한다. 기존 코드 전체를 삭제하고 새 문서에서 교체본만 사용한다.

중요: 공식 Cherri 2.4.0은 결과를 변수에 받는 rawAction의 식별자를 잘못 생성한다. 로컬 테스트에서 이를 확인했으므로 컴파일 성공한 파일을 그대로 실행 가능한 것으로 간주하지 않는다. 후처리 스크립트가 네 건강 읽기 액션의 네이티브 식별자 및 중첩 건강 필터를 보정한다. 예상하지 못한 rawAction은 추정하지 않고 중단한다. 기존 UUID 연결 및 dry-run URL은 유지한다.

```sh
cherri docs/shortcuts/meal-sleep-v11.cherri --skip-sign
python3 scripts/finalize-sleep-shortcut.py
shortcuts sign --mode anyone --input "docs/shortcuts/Meal Note Sleep V1.1 Dry Run_unsigned.shortcut" --output "Meal Note Sleep V1.1 Dry Run.shortcut"
```

마지막 서명 단계는 macOS가 필요하다. 함께 제공한 unsigned 산출물은 후처리가 끝난 상태라 로컬 서명만 하면 된다. 이 단계(2026-12-04 오전)에서는 외부 서명 서버를 사용하거나 실제 iPhone에서 실행하지 않았다. 이후의 외부 서명 시도 기록은 아래 「외부 서명 시도 기록」을 참고한다. iPhone 편집기의 Compile/Export만으로 후처리를 대체할 수 있는지는 확인되지 않았으며 이 경로의 실행 성공을 보장하지 않는다.

검사: `python3 scripts/check-sleep-cherri.py /path/to/cherri`. 선언 0개, 새 프로세스 3회 컴파일·후처리, 1개 조회·3개 상세 읽기 및 단일 dry-run POST 구조를 검증한다. 실제 네트워크 요청·DB 저장은 없다.


## 반복 입력 제거

현재 전체 교체본은 `#question mnSleepToken`을 통해 설치 시 한 번 토큰을 설정한다. 단축어에 입력값이 보관되며 이후 실행은 저장된 값을 읽는다. 공유 소스 및 unsigned 파일의 기본값은 비어 있고 실제 토큰은 없다. 개인 토큰을 설정한 뒤의 단축어는 공유용 원본으로 배포하지 않는다. 기기 보안 저장소/Keychain에 별도 저장하는 방식은 아니다.

시간대는 `@zone = "Asia/Seoul"`로 보관되어 실행 중 확인창을 띄우지 않는다. 한국에서 측정한 수면을 기본 대상으로 하며 여행 중 측정 데이터는 저장된 시간대를 당시 IANA 시간대로 수정한 뒤 사용한다. 현재 위치만으로 과거 측정 시간대를 추정하지 않는다.

설치 화면에서 질문을 건너뛰었거나 import question이 표시되지 않으면 단축어 편집 화면의 첫 번째 빈 텍스트 액션에 개인 토큰을 한 번 입력한다. 비어 있으면 안내 후 중단하며 토큰을 매번 다시 묻지 않는다. 토큰 변경 시 이 텍스트만 갱신한다. iOS의 최초 건강 읽기·네트워크 권한 요청은 별개다.

컴파일 산출물 구조 검사: 설치 질문 1개(첫 텍스트 연결, 빈 공유 기본값), 실행 중 Ask for Input 액션 0개, 단일 dry-run POST 유지. 실제 iPhone 설치 시 질문 표시와 반복 실행은 미검증이다. 기존 후처리·서명 절차는 유지한다.


## iOS 날짜 비교 매개변수 오류 대응

실기기 화면에서 startDate >= 비교의 우측 값이 비어 있는 오류가 확인되었다. Cherri 2.4 산출물은 날짜 값은 WFDate에 넣으면서 >=/<= 연산자는 숫자 비교 코드(3/1)로 생성했다. 실제 기기에서는 이 조합이 유효한 비교 입력으로 인식되지 않을 수 있다.

현재 교체본은 한국 현지 시각의 yyyyMMddHHmmss 숫자 키를 명시적으로 만들어 비교한다. 네 크기 비교 조건 모두 WFNumberValue가 연결되고 WFDate가 남지 않는 것을 검사한다. ISO 전송 시각과 원본 구간의 최종 검증은 기존대로 서버가 수행한다. 같은 한국 시각 기준에서만 사용하며 DST 전환·여행 중 시간대 변경 지원을 이 변경으로 검증한 것은 아니다.

화면의 '동작 없음'도 미후처리 rawAction 산출물과 일치한다. iPhone Cherri에서 소스를 컴파일·Export한 파일은 데스크톱 후처리를 거친 파일과 다르다. 제공한 unsigned 파일은 후처리 완료 상태이나 서명 전이므로 바로 설치할 수 없다. macOS의 로컬 서명 또는 별도로 검증한 서명/변환 경로가 필요하다. 이 날짜 조건 변경 작업에서 실기기 실행과 운영 DB 저장은 하지 않았다.


## 외부 서명 시도 기록

2026-12-04 12:34–12:35에 외부 서명 엔드포인트 요청 시도 2건이 기록되어 있다(`qa/apple-health-v11-signing-result.json`, `qa/apple-health-v11-signing-current-result.json`). 첫 요청은 HTTP 200이지만 HTML 응답이었고, 두 번째 요청은 401(API 키 무효)이었다. 두 시도 모두 서명된 단축어를 받지 못했다. 기록에는 무엇이 전송되었는지가 남아 있지 않다. 공유용 unsigned 산출물에는 실토큰이 없으며(설치 질문 기본값 빈 값) 이를 2026-12-10에 다시 확인했다. 서명은 계속 macOS 로컬 `shortcuts sign`을 기준 경로로 둔다.
