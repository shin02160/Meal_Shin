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

전체 코드는 `docs/shortcuts/meal-sleep-v11.cherri`이다. 실토큰을 넣지 않았으며 실행 시 직접 입력한다. 자동화 등록은 하지 않는다. RequestID는 현재 밀리초 시각과 두 난수로 실행마다 생성한다. 실패 재시도는 새 수집을 시작하지 말고 같은 요청 본문을 유지해야 한다. 이 수동 검증 단축어에는 영속 재시도 큐가 없다.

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
2. 토큰을 입력하고 측정 당시 시간대를 확인한다. Watch Source 필터를 추가하지 않는다.
3. 결과가 `validated / pending / false`인지 확인한다. 이는 검증 대기이며 DB 저장 성공이 아니다.
4. 알 수 없는 단계는 원문을 기기 내에서 확인한 뒤 명시적 매핑을 추가한다. 수면 시간을 `inBed`로 추정하지 않는다.
5. 서버 JSON 오류는 코드·메시지만 표시한다. iOS 네트워크/건강 권한 오류는 단축어 자체 오류로 중단될 수 있으며 Cherri의 catch로 복구하는 구현은 아니다.
6. API 단계에서 422가 사라지더라도 Source 미확인 문제는 해결된 것으로 간주하지 않는다. 운영 저장은 수행하지 않는다.

## 환경변수와 배포

새 환경변수·DB 속성은 필요 없다. 기존 `SLEEP_SYNC_TOKEN`으로 dry-run을 인증한다. `SLEEP_SYNC_ENABLED`는 일반 쓰기 API만 제어하므로 검증을 위해 true로 바꿀 필요가 없다. 기존 Redis/Notion 설정을 유지한다. 배포가 완료되면 같은 운영 URL을 사용한다.
