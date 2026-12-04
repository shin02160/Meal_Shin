# 자동 영양분석 V1

2026-12-04. 기존 Meal Log, Food Library, Food Intake를 재사용합니다. Notion 속성·옵션 변경은 없습니다. 식사 원본, 공유 여부, 사용자 평가, 강사 의견, 기존 목표를 쓰지 않습니다.

## 읽기와 화면

- 기존 `GET /api/nutrition/summary?date=YYYY-MM-DD`와 `?type=weekly|monthly&key=...`를 유지합니다. `?from=YYYY-MM-DD&to=YYYY-MM-DD`는 최대 1년 범위를 지원합니다.
- `GET /api/nutrition/meals/{mealId}`는 공유 Meal Log 원본을 검증한 뒤 섭취 항목, 부분 소계와 작업 상태를 반환합니다. 다른 DB·비공유·보관된 식단은 404입니다.
- 홈 식사 요약과 주간·월간에서 같은 영양 집계 함수를 사용합니다. 식사 상세에는 영양 요약을 바로 표시하고 메뉴별 근거를 펼쳐 볼 수 있습니다.
- 각 영양소에 knownSum, knownItemCount, unknownItemCount, estimatedItemCount, confirmedItemCount, confirmedSum, estimatedSum, isPartial을 반환합니다. 기록일 평균에는 validDays를 함께 표시합니다.
- 기존 자유 서술만으로 전체 재료·분량을 확정하지 않습니다. 미기록은 null이며 부분 합계를 전체 섭취량·영양 목표 달성으로 표시하지 않습니다. 식이섬유는 Food Intake 스냅샷이 없어 합산하지 않습니다. Water Log의 열량이나 카페인을 중복 합산하지 않습니다.

## 관리자 분석 계약

운영 화면의 공개 읽기 권한과 분리한 서버 간 Bearer 인증입니다. 수면 토큰·Notion 토큰·브라우저 쿠키를 재사용하지 않습니다.

- `NUTRITION_AUTOMATION_TOKEN`: 별도 32자 이상 비밀 토큰. NEXT_PUBLIC 사용 금지.
- `NUTRITION_AUTO_ENABLED=true`: 저장 활성화. 기본은 비활성입니다.
- `POST /api/nutrition/meals/{mealId}/analyze`: `mode=dryRun|apply`. dryRun은 Notion과 Redis에 쓰지 않습니다.
- dryRun 응답의 `plan.expectedMealVersion`, `plan.fingerprint`를 apply의 `expectedMealVersion`, `planFingerprint`로 전달하며 `requestId`는 16~100자의 고유 문자열입니다.
- 종료시각이 없지만 실제 섭취가 확인된 경우 관리자 요청에서 `consumptionConfirmed=true`를 명시할 수 있습니다. 일반 GET은 분석·저장을 시작하지 않습니다.
- `POST /api/nutrition/events`: 인증된 외부 자동화 어댑터용입니다. `event=consumption_confirmed|meal_changed`, `mealId`, 고유 `requestId`를 받습니다. 현재 Notion 원본을 다시 읽어 계산합니다. Notion의 서명 웹훅을 직접 수신하는 엔드포인트가 아닙니다.
- 웹훅·기존 예약 분석에 이 이벤트 호출을 실제로 연결하는 설정은 별도로 검증해야 합니다. 예약을 자동 생성하거나 기존 주간·월간 분석 비서를 변경하지 않습니다.

## 산정과 저장

정확한 식품명·별칭과 단일 g/mL 분량이 있는 항목만 계산합니다. 같은 이름의 기준이 여럿이거나 출처·확인일·기준량이 없으면 보류합니다. 검증된 밀도 없이 g와 mL를 바꾸지 않습니다. 국물·소스·남김 같은 복합 서술은 자동 전량 환산하지 않습니다. 명시된 `180g 3인 균등 가정`은 60g의 추정으로 보관하고 개인 실제 분량 미확인을 표시합니다. 공식 자료 기반 일반 식품의 Intake 정확도는 `추정`이며 제품 표시로 승격하지 않습니다.

기존 키 `mealUUID:foodUUID:occurrenceIndex`와 기존 항목의 ID를 유지합니다. 같은 분량의 과거 스냅샷은 식품 기준이 바뀌어도 재작성하지 않습니다. 기존 pending 항목과의 식품 연결 변경, 원본 키 없는 항목, 중복은 자동 병합하지 않습니다. 삭제된 메뉴의 원본 섭취 행을 자동 삭제하지 않으며 검토 대상으로 남깁니다. 사진만으로 분량을 판정하거나 외부 검색에 개인 식사 이력을 보내지 않습니다.

기존 importer와 같은 항목 잠금·생성 표식을 사용하며 식단 단위 영속 잠금도 적용합니다. 계획·writing/done 단계와 오류를 Redis에 기록합니다. Notion 응답 유실 시 같은 requestId로 재조회하여 관계·키·값·정확도·근거·ID가 일치할 때만 복구합니다. 결과가 불확실하면 POST/PATCH를 반복하지 않습니다. 429는 Retry-After와 재시도 가능 상태를 제공합니다. 식사·기준·섭취 스냅샷이 바뀌면 409입니다.

`산정 근거`에는 출처·확인일·기준량·실제 분량·계산 버전 및 기준 스냅샷을 함께 저장합니다. 새 Notion 속성을 만들지 않습니다.

## 백필

`POST /api/nutrition/backfill`의 dryRun은 start/end, limit(1~10), cursor를 받습니다. 반환된 계획은 새로 만들 항목·기존 항목·갱신·보류와 이유를 포함합니다. apply는 같은 범위에서 검토한 계획과 requestId를 최대 3개씩 받습니다. 적용 전 배치 전체의 지문을 확인하며, 오류 시 이후 식단은 처리하지 않습니다. 일부만 적용되었을 수 있으므로 동일 식단별 requestId로 결과를 확인합니다.

권한 설정 전에도 `node --import tsx scripts/plan-nutrition-backfill.ts <start> <end> <output.json>`으로 기존 공개 읽기 API에 대한 무쓰기 감사를 실행할 수 있습니다. 실제 식사 자료가 담긴 결과는 로컬 검토용이며 디자인 샘플이나 소스 저장소에 커밋하지 않습니다.

## 확인 결과와 활성화 제한

2026-11-01~2026-12-04의 읽기 시점 기준 공유 식단 84건을 감사했습니다. 29건은 섭취 확정 대기, 55건은 자동 추가 산정 보류입니다. 이 엄격한 파서가 새로 생성·갱신할 수 있다고 확정한 항목은 0건이며 운영 Notion 쓰기는 0건입니다. 기존 연결 영양 스냅샷은 계속 표시합니다. 원본의 자연어·분량이 충분하지 않아 전 식단 자동 보완 완료라고 보고하지 않습니다.

운영용 민감 인증키 생성·등록은 자동 승인 심사에서 명시적 환경변수 변경 승인이 필요하다는 이유로 거부되었습니다. 새 토큰과 저장 플래그는 등록·활성화하지 않았습니다. 화면·집계와 비활성 상태의 관리자 경로를 배포한 뒤, 해당 설정 및 이벤트 연결은 별도 승인·검증이 필요합니다.
