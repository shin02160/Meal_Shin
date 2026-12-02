# AI 하루 총평 — 승인 요청용 연결 계획

대상: Meal Note 전용. 현재 생성·스키마 변경·자동화·배포 없음.

## 제안 변경

Meal Note 루트 아래 `Meal Note | Daily AI Review` 데이터베이스 1개를 신규 생성한다. 기존 Daily Review는 강사 의견, Period Review는 기존 기간 분석 용도로 그대로 유지한다. 기존 원본·목표·사용자/강사 평가는 수정하지 않는다.

| 속성 | 타입 |
|---|---|
| 기록명 | title |
| 분석 날짜 | date (KST 날짜-only) |
| 종합 분석, 긍정적 변화, 개선 필요사항, 실천 제안 | rich_text 각 1개 |
| 관련 식단 | relation → Meal Log |
| 관련 수분·카페인 | relation → Water Log |
| 관련 식후 컨디션 | relation → Meal & Feeling |
| 관련 수면 | relation → Sleep Log |
| 개선 목표 평가 | relation → Goal Progress |
| 분석 상태 | select: 중간 분석 / 완료 / 재분석 필요 |
| 분석 일시 | date datetime |
| 분석 버전, 데이터 지문 | rich_text 각 1개 |

생성 시 실제 data source ID 및 속성 ID를 확인하고 `NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID` 환경변수로 연결할 계획이다. 이 변수는 현재 런타임에 연결하지 않았다. 기존 Notion integration에 해당 신규 DB의 읽기·쓰기 연결만 부여하며 기존 DB 권한을 확대하거나 공개하지 않는다.

## 생성·조회 권한

최근 요청으로 공개된 식사 컨디션·활동·수면·카페인 조회는 유지한다. 새 AI 하루 총평 본문과 생성은 기존 Wellness 본인 확인을 거친 접속에만 허용하는 제안이다. `NUTRITION_OWNER_PASSWORD_HASH` fallback 또는 `WELLNESS_OWNER_PASSWORD_HASH`를 재사용하고 공용 접속 비밀번호와 분리한다. 요청의 역할 헤더/클라이언트 배지로 권한을 판단하지 않는다.

## 운영 연결 전 필수 구현

- 날짜+요청 ID의 Redis 멱등 키, 날짜별 생성 lock, 기준 revision 경쟁 검사.
- 실제 Notion/강사 의견/목표 원본의 접근 허용 projection과 canonical fingerprint 입력 구성. 식사 메모는 AI 입력에서 제외.
- 서버 전용 모델 연결, Structured Output 검증, 텍스트 속 숫자·근거 문장의 추가 검증. 현재 계약 검증은 metric 객체와 source ID만 검증하며 자유 문장의 사실성을 보장하지 않는다.
- 기존 성공본 보존, 실패·작업 상태의 별도 관리, Notion rich_text 길이 분할, 저장 후 재조회 및 지문 검증.
- 모델 응답 후 원본 변경 재검증, 관련 날짜만 stale 처리, 부분 조회 실패 시 완료 저장 금지.
- 레코드 없는 날 생성 거부, 수동 생성/재분석만 연결. 하루 종료 기준은 미확정이며 날짜 경과만으로 완료로 바꾸지 않는다.

## 승인 범위

1. 위 신규 DB 1개 생성 및 해당 연결 권한/환경변수 준비.
2. 그 후 수동 AI 생성·저장 서비스 구현 및 검증.

자동 실행 시간과 scheduler 등록, 운영 배포는 이번 승인 범위에 포함하지 않는다. 별도 승인 전 임의 예약을 등록하지 않는다.

## 롤백

신규 UI/API 연결과 환경변수만 비활성화한다. 기존 Daily Review와 Period Review, 새로 저장된 AI 성공본도 삭제하지 않는다.
