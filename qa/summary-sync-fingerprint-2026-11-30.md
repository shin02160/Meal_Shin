# B-05/B-06 구현 및 v2.0 배포 검증

사용자의 “배포 · 평가 자동 동기화 정책, 기간 지문 확장 구현” 요청을 반영했다. 기존 v2.0 코드와 함께 `d96f780`을 main에 fast-forward 반영했고 Vercel 배포 성공을 확인했다. [배포 서비스](https://mealshin-nine.vercel.app), [Vercel 빌드](https://vercel.com/nf-fromm-ac/meal_shin/FDMUBqTTvHF1bLBAJKe7iuZhsWD1).

## 요구사항과 원인

| 요구 | 결과 | 원인 및 구현 |
|---|---|---|
| B-05 | 구현·격리 검증 완료 | 기존 기간 해시는 공유 식단/총평에 한정되어 수분·사진·평가 기준 변경을 충분히 감지하지 못했다. 새 저장에 버전 있는 `period-v2:` 해시를 적용하고 레거시 SHA-256 읽기를 유지했다. 빈 지문은 검증 미수행이며 일괄 보완하지 않는다. |
| B-06 | 정책 결정·구현·격리 검증 완료 | Goal Progress의 확인 정보가 Tracker의 요약/평가일로 전달되는 경로가 없었다. 기존 최근 평가는 plain text와 이력 JSON이 혼재하므로 원문을 대체하지 않고 출처 있는 자동 이벤트만 추가한다. |
| B-01~04, B-07~10 | 기존 구현 유지·회귀 통과·배포 | 이번 요청 이전에 완료한 Editorial 개선과 보호 로직도 함께 배포했다. 요구별 상세 및 QA-01~40 기준은 [기존 v2.0 보고](phase-b-v2-2026-11-30.md) 참조. 당시 보류했던 B-05/B-06 및 배포 상태는 이 문서가 갱신한다. |

정책 상세는 [평가 동기화와 기간 지문 결정 문서](../docs/EVALUATION_SYNC_AND_PERIOD_FINGERPRINT.md)에 기록했다.

- 사용자 확인 저장 직후 동기화하며 Notion에서 직접 강사 확정한 기록은 명시적 동기화 버튼으로 반영한다. GET/배포/배치에서 기존 평가를 일괄 반영하지 않는다.
- 최신 평가일을 사용하고 사용자 확인과 강사 확정의 의미를 구분한다. 미확인 AI·의견만 있는 기록은 대상이 아니다. 강사 확정 속성을 설정하지 않는다.
- 기존 수동/레거시 요약 5개를 보호한다. 빈 요약과 자동 요약만 갱신한다. 최신 평가일을 뒤로 이동하거나 강사 확정을 사용자 확인으로 낮추지 않는다.
- 동기화는 최근 평가 이력과 최종 평가일만 수정하도록 속성을 제한했다. 기존 Goal Progress와 그 이력, 목표 Relation/상태/강사 확정은 수정하지 않는다.
- 잠금·직전 재조회·리비전 멱등성·독립 재조회 검증을 적용했다. 요약 실패는 이미 저장된 평가를 유지하고 pending 상태와 재시도 버튼을 제공한다.
- 파생 요약 조회에서도 근거 공유 범위·현재 리비전·확인 상태·저장된 입력/기준을 검증한다. 공유 해제/재평가 후에도 예전 상태를 노출하지 않는다.
- 새 지문은 식단·총평·사진 식별자·Water Log·기존 수분 목표/용량 기준·진행중/유지 목표 기준·실제 참고 보고서 내용을 포함한다. 정렬/UTC 표현/NFC/개행을 정규화하고 실행/수정 시각과 사진 URL 서명은 제외한다. 식사 메모와 수분 개인 메모는 지문·AI 분석 입력에서 제외한다.
- 기준의 변경도 실제 입력 변경으로 감지하므로 새 목표 활성화 뒤 기존 확정 보고서는 재검토 대상이 될 수 있다. 확정본을 자동 수정하거나 월간 분석 근거로 자동 재사용하지 않는다. 목표 요약 자체의 갱신은 해시에 영향을 주지 않는다.

## 변경 파일과 주요 함수

| 파일 | 주요 로직 |
|---|---|
| `lib/goal-evaluation-policy.ts` | `evaluationApproval`, `selectConfirmedEvaluation`, `protectsGoalSummary`, `validGoalSync` |
| `lib/goal-progress.ts` | `syncGoalEvaluation`, `eligibleSummary`, `makeSyncedEvaluationVisibility`, `saveProgress`의 confirm/sync 경로 |
| `lib/report-storage.ts` | `appendSyncedGoalEvaluation`: 허용 속성만 PATCH 후 재조회. `reportContent`/`decodeReport`: 지문 메타데이터 왕복 보존. `verifyReportWrite`: 본문과 메타데이터까지 비교 |
| `lib/period-fingerprint.ts` | `expandedFingerprint`, `collectExpandedFingerprint`, `validFingerprintScope`: 결정적 버전 해시와 비교 범위 |
| `lib/report-fingerprint.ts` | 비교 가능한 레거시 및 v2 알고리즘 구분 |
| `lib/analysis-input.ts`, `lib/notion.ts` | 기존 해시를 바꾸지 않는 별도 사진 식별자 입력. AI에는 기존 allowlist만 전달 |
| `lib/period-reviews.ts` | 조회/생성/수정/주간 참조에서 버전에 맞는 해시 비교. 새 저장 전 입력 재검증. 파생 평가의 읽기 보호 |
| `lib/report-publication.ts` | 공개 승인된 보고서라도 공유 해제된 원본의 지문 범위 ID는 응답에서 제거 |
| `lib/report-contracts.ts` | 선택적 `fingerprintScope`, `GoalEvent.sync` 추가. 기존 Notion 속성 내부 JSON 확장이며 DB 스키마 변경 없음 |
| `app/review/[view]/progress-screen.tsx` | 확인된 평가의 요약 동기화 버튼 및 pending/보호 결과 표시. Editorial 디자인 유지 |
| `tests/summary-fingerprint.test.ts` | 신규 안전/호환/변경 감지 사례 14개 |
| `tests/period-review.test.ts` | 수분 입력 fixture 추가 및 변경된 기준의 확정 주간 분석을 월간 근거로 재사용하지 않는 기대값 |
| `scripts/summary-sync-browser.mjs` | 운영 네트워크가 차단된 샘플 확인·재시도·수동 보호·강사 확정 UI 검사 |
| `scripts/compare-notion-snapshots.mjs` | 스키마/행을 함께 담은 스냅샷 래퍼 읽기 지원. Notion 접속/쓰기 없음 |

## 검증 결과

| 검증 | 결과 |
|---|---|
| `npm test` | **107 PASS, 실패/skip 0**. 기존 93개와 신규 14개 |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS, Next.js 프로덕션 번들 생성 |
| `git diff --check` | PASS |
| `node --import tsx scripts/summary-sync-browser.mjs` | 320/390/1440px × 3 시나리오 = 9개 흐름 PASS, 가로 넘침/JS 오류 0. 실패 후 재시도는 sync만 호출하며 확인을 반복하지 않음 |
| `QA_EVIDENCE_DIR=/workspace/scratch/sync-editorial-evidence node --import tsx scripts/editorial-v2-browser.mjs` | W47/W48/월간/권한보호/실제변경/미등록/본문 전용 21개 화면 PASS. 기존 디자인·메뉴·표 스크롤·상세 정보 회귀 |
| 운영 읽기 비교 | 아래 6개 DB 페이지별 속성/Relation 및 전체 스키마 동일. 추가/삭제 0 |
| 운영 비로그인 스모크 | `/review` 200, 보호 페이지는 로그인으로 이동, reports/goals/water API는 401 및 private no-store |
| 운영 로그인 상태의 실제 API/화면 | **미실행**: 운영 세션/비밀번호 없음. 격리 API/Chromium 검증 및 Notion 읽기 비교와 구분 |
| 실기기 Safari | 미실행. Chromium의 세 viewport 검사로 대체 |

새 테스트는 사용자 확인/강사 확정/미확인 AI/강사 의견, 수동/손상 이력, 관계 중복, 적용일·미래일, append-only·알 수 없는 이력 속성 보존, 동시 요청, 실패 후 재시도, 재조회 실패, 비공개 근거와 재평가 후 파생 요약 차단을 검증한다. 새 지문은 입력 순서·수정 시각·사진 서명 URL 변경에 안정적이며 식단·사진·총평·수분·기준·참고 보고서의 실제 변경을 감지한다. 빈/무접두 지문 호환 및 보고서 수정·확정 후 지문 범위 보존도 확인했다.

QA-01~40은 기존 보고의 범위 구분을 유지한다. 이번 작업에서 QA-15의 기간 지문 확장과 QA-16의 확인 근거 있는 자동 동기화가 추가로 통과했다. QA-22/40은 이번 요청의 새 스냅샷으로 아래와 같이 재검증했다. 운영 데이터로 테스트 레코드나 AI 초안을 생성하지 않았다.

## 화면 증적

모두 격리 샘플이며 운영 사용자의 건강 자료가 아니다. 기존 Editorial 색상/서체/DiaryShell을 사용했다.

- 이전 운영 코드 대비 v2 개선: `/workspace/scratch/v2-before-evidence/w48-390.png` → `/workspace/scratch/sync-editorial-evidence/w48-390.png`.
- 동기화 전/실패 후/재시도 완료: `/workspace/scratch/summary-sync-evidence/before-390.png`, `pending-390.png`, `pending-after-390.png`.
- 수동 보호 및 강사 확정: 같은 폴더의 `protected-after-390.png`, `instructor-after-1440.png`.
- 결과 JSON: 각 evidence 폴더의 `browser.json`. 선택한 PC/모바일 이미지를 직접 열어 확인했다.

## 운영 데이터 보호

이번 요청 시작 시점의 전체 페이지를 읽기 전용으로 확보하고 배포 후 재조회했다. 모든 DB의 has_more=false를 확인했다. URL별 반환 속성을 키 정렬하여 비교했으며 이력 JSON/Relation 문자열도 그대로 비교했다. 단순 건수 일치를 합격 근거로 사용하지 않았다.

| DB | 전/후 | 속성 변경 | 추가/삭제 | 스키마 |
|---|---:|---:|---:|---|
| Goal Progress | 77/77 | 0 | 0/0 | 동일 |
| Improvement Tracker | 6/6 | 0 | 0/0 | 동일 |
| Period Review | 3/3 | 0 | 0/0 | 동일 |
| Meal Log | 72/72 | 0 | 0/0 | 동일 |
| Daily Review | 12/12 | 0 | 0/0 | 동일 |
| Water Log | 8/8 | 0 | 0/0 | 동일 |

평가 77개 전체 정규화 SHA-256 전/후: `6adee438c7f5ec34865c2f5eb63d0a6c22f889ddd34b7b393f49d9ddb83444ff`. 기존 평가 삭제/Relation 손실/승인되지 않은 속성 변경 0이다. W47/월간/W48 본문은 배포 직전·직후 fetch의 text가 모두 동일하다. 앞선 v2 작업에서 관찰된 W48 외부 본문 변경 이력은 기존 보고에 남겨두었다. 이번 데이터 수를 앞선 단계의 Meal Log 73/Water Log 6으로 되돌리지 않았다.

원본 스냅샷은 `/workspace/scratch/sync-*-{before,after}.json`에만 보관하며 Git에 포함하지 않는다. 집계 비교 결과는 `sync-data-protection.json`, `sync-progress-comparison.json`, 운영 HTTP 결과는 `sync-production-smoke.json`이다. 재검증 예:

```sh
node scripts/compare-notion-snapshots.mjs /workspace/scratch/sync-progress-before.json /workspace/scratch/sync-progress-after.json
```

## 잔여 사항과 롤백

운영 계정의 확인/동기화 쓰기 E2E는 기존 평가를 변경하지 않기 위해 수행하지 않았다. 실제 사용 시 명시적 사용자 확인 또는 동기화 버튼으로만 허용 속성이 갱신된다. 기존 수동 요약 및 빈 지문을 새 형식으로 바꾸는 일괄 마이그레이션은 포함하지 않는다. 같은 URL의 파일 바이트 변경과 Notion 직접 편집의 원자적 충돌 방지는 API 한계가 있으며 세부 범위는 정책 문서에 기록했다.

코드 롤백은 `d96f780`(새 동기화/지문), `8f4d7d5`(Editorial) 단위로 역변경 후 재배포할 수 있다. 기존 `6e39f9a` 통합 명세는 유지한다. 운영 데이터 일괄 복원·삭제는 수행하지 않는다.
