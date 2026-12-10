# Cherri iPhone 중복 선언 대응 검증

## 현상과 원인 범위

- iPhone 편집기에서 healthStart와 이름 변경 후 mnSleepStart의 첫 선언 모두 Duplicate declaration 오류가 발생함.
- 원본 사용자 정의 4개는 각 1회 선언이며 공식 v2.4 표준 액션 이름과 충돌하지 않음. 로컬 새 CLI에서는 원본 2회 및 이름 변경본 3회 통과.
- 같은 프로세스 재사용 시 actions 레지스트리 초기화가 initParse에 없는 점은 확인했으나 실제 iPhone 호스트의 상태·버전은 미확인. 사용자의 근본 오류를 캐시 문제로 단정하지 않음.

## 현재 전체 교체본

- docs/shortcuts/meal-sleep-v11.cherri: 사용자 정의 action 선언 0개. 건강 읽기 4개는 내장 rawAction 호출로 표현.
- 공식 Cherri v2.4.0 새 프로세스 3회 컴파일 및 후처리 PASS.
- 결과 변수에 할당한 rawAction의 식별자가 rawaction으로 잘못 생성되는 2.4 문제를 산출물 검사로 확인함.
- scripts/finalize-sleep-shortcut.py가 네 알려진 건강 읽기 식별자와 네이티브 건강 필터를 보정. 예상하지 못한 액션은 오류로 중단.
- 최종 산출물: 건강 조회 1개, Start Date/End Date/Value 추출 3개, rawaction 잔여 0개. 단일 POST ?dryRun=true, 토큰 변수 참조 유지.
- 기존 healthStart 공존 양성 대조군 PASS, 같은 선언 두 번의 음성 대조군은 명확한 중복 오류 PASS.
- 실제 토큰 없음. 단축어 실행·네트워크 요청·Notion 쓰기 0회. 서버/DB/배포 설정 변경 없음.

## 미검증

- iPhone 편집기의 Compile/Export만으로 완성 단축어를 생성하는 경로는 미검증. 로컬 컴파일 성공을 iPhone 실행 성공으로 보고하지 않음.
- 제공 unsigned 파일은 후처리 완료 상태이나 macOS 로컬 서명 필요. 외부 서명 서비스 업로드·iPhone 설치/실행하지 않음.
