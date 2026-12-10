# Sleep Read Check 연결 수정 · 2026-12-09

## 아이폰에 적용

기존 **Meal Note Sleep Read Check**의 건강 샘플 찾기 동작은 유지합니다.
조건: 유형 수면 / 시작일 지난 2일 / 시작일 최신 항목 순 / 제한 끔.

건강 조회 아래 동작을 다음 두 개로 정리합니다.

1. 변수 설정: 이름 **samples**, 값 **건강 샘플 찾기의 결과**(현재 RawAction).
2. **Meal Note Sleep Auto Sync 실행**의 화살표를 펼쳐 **입력 = samples**로 지정합니다.

잘못 연결된 `항목을 입력으로 계산`과 `sample count` 변수 설정은 삭제합니다.
샘플 수는 Auto Sync 안에서 계산하므로 별도 계산이 필요 없습니다.
위쪽 now/from 계산은 건강 조회 조건에 연결되지 않아 삭제해도 됩니다.
`sample`을 `samples`로 바꾼 뒤 실행 동작의 입력도 다시 선택해야 합니다.

아이폰 개인용 자동화의 실행 대상은 **Meal Note Sleep Read Check**로 둡니다.
수면 자료는 자동화가 실행될 때 건강 앱에서 조회합니다. Auto Sync를 단독 실행하지 않습니다.
토큰은 기존 Auto Sync에 설정된 값을 사용하며 Read Check에 추가하지 않습니다.

## 기대하는 흐름

건강 샘플 찾기 → samples 설정 → Auto Sync(입력: samples).
건강 샘플을 텍스트나 항목 수로 바꾸지 않고 그대로 전달합니다.
저장 결과 알림은 기존 Auto Sync가 표시합니다.
기존 건강 기록과 서버 기록을 삭제할 필요가 없습니다.

## 소스와 빌드

`meal-note-iphone-sleep-read-check.cherri`는 위의 세 동작만 포함합니다.
Cherri 2.3은 중첩된 건강 필터를 일반 사전으로 직렬화하고 할당된 rawAction 식별자를
바꾸므로, 소스를 Cherri로 직접 다시 가져와 전체 단축어를 덮어쓰지 마세요.
기존 아이폰 단축어에는 위의 연결 두 곳을 수정하는 방법을 사용하세요.

개발용 빌드 명령(저장소 루트):

```powershell
python scripts/build-sleep-read-check.py <cherri.exe> --source docs/shortcuts/meal-note-iphone-sleep-read-check.cherri --output "Meal Note Sleep Read Check_unsigned.shortcut"
```

빌더는 소스에 보존한 실기기 확인 필터를 복원하고, 건강 출력 UUID → samples →
Auto Sync 입력 연결을 검사합니다. Windows 산출물은 **서명되지 않은 개발용 파일**입니다.
아이폰 설치나 자동화 실행을 이 컴퓨터에서 완료한 것은 아닙니다.
검증 범위는 실제 컴파일, 네이티브 필터 일치, 입력 연결 및 plist 왕복 직렬화입니다.
서버 배포가 필요한 변경은 없습니다.

## 추가 확인: MN_SLEEP_STAGE_CHECK / 수면 시간

Read Check의 숫자 입력 문제가 해결된 다음 실기기에서 `수면 시간`이라는 Value가 관측됐습니다.
Auto Sync의 기존 한국어 단계 변환에 다음 조건을 추가했습니다.

```cherri
if @rawStage == "수면 시간" { @stage = "asleepUnspecified" }
```

기존 `수면` 조건 바로 아래, `if @stage == "UNMAPPED"` 중단 조건보다 앞에 둡니다.
소스: `docs/shortcuts/meal-note-sleep-auto-sync.cherri`.
이 파일은 토큰 기본값이 없는 설치 질문을 사용합니다. 재설치 시에는 본인 토큰을 다시 설정해야 합니다.
기존 아이폰 Auto Sync의 조건만 추가하는 경우 토큰 설정은 그대로 유지합니다.

Apple HealthKit은 세부 단계를 알 수 없는 수면을 asleepUnspecified로 구분합니다.
한국어 별칭의 대응은 이번 실기기 문구를 바탕으로 한 해석이며, Apple 문서가 Shortcuts의
한국어 별칭을 직접 열거하는 것은 아닙니다.
참고: https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis

컴파일된 수면 시간 조건과 stage 할당을 확인했고, 알 수 없는 다른 단계의 중단 동작은 유지했습니다.
이번 변경 후 아이폰 재실행과 실제 저장 결과는 아직 확인하지 않았습니다.
웹앱 코드는 바꾸지 않았으며 기존 테스트 245개와 빌드 통과 이후 추가 웹앱 변경은 없습니다.
