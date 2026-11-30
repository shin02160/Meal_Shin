# B-09 저장된 분석 본문 표시 및 검증 상태 분리

대상 기준 커밋: `ad6ece2` (이전 B단계 배포). 기존 [B단계 보고서](phase-b-2026-11-30.md)에 TC-23~30을 추가했다. 이번 작업은 코드 및 격리 검증이며 운영 배포, Notion 상태 확정, 기존 분석·원본·Relation 수정은 수행하지 않았다.

## 정확한 원인과 권한 경로

1. `app/api/[...path]/route.ts`는 `authenticate(request)` 성공 이후에만 `periodApi`의 reports 조회를 허용한다. 운영 도메인은 비밀번호로 발급한 Redis 세션을 검증한다. 비인증·만료 세션은 401이다. 이 세션에는 소유자/강사 역할이나 비공개 원본 전체 열람 권한이 없다. 호스트 판별 함수 이름의 `public`은 공개된 무인증 데이터 접근을 뜻하지 않는다.
2. `lib/report-storage.ts:decodeReport`는 W48의 일반 텍스트 AI 초안을 imported 보고서로 읽는다. 레거시 보고서에는 명시적인 source ID 메타데이터가 없어 `sources=[]`다. 최종 종합 총평 공란과 AI 초안 상태는 조회 차단 조건이 아니다.
3. `lib/period-reviews.ts:makeSourceCheck`는 imported 보고서의 `importedReportScope` 내에 공유 식단이 있는지 확인하고, 해당 범위의 `공유 여부=false` 기록이 하나라도 있으면 본문을 보호한다. 일반 앱 생성 보고서는 저장된 source ID를 공개 원본과 대조한다. 이 두 검증 정책은 바꾸지 않았다.
4. 실제 W48에는 `2026-11-28` 날짜 전용 미섭취 기록 1건이 공유 꺼짐 상태다. 해당 기간 전체를 근거로 하는 imported W48은 이 검사에서 false가 된다. 따라서 `readPeriod`의 current/analysis가 null이 되고 `readReportBody` 호출 전 차단된다. 페이지 본문 저장 오류나 총평 공란이 원인이 아니다.
5. 기존 `period-screen.tsx`는 `draft`가 없으면 보고서 존재 여부와 관계없이 “저장된 AI 분석이 없습니다.”를 두 곳에서 표시했다. 본문 보호를 보고서 부재로 오인했다.
6. 기존 `readPeriod`는 공유 검사 실패를 `needsReview`에 OR로 합쳤다. 저장 지문이 없어도 보호 상태만으로 실제 원본 변경 경고를 표시했다.
7. imported decoder는 실제 `데이터 지문` 속성 대신 항상 `fingerprint:''`를 반환했다. 레거시 보고서에 추후 지문이 있더라도 올바른 비교가 불가능했다.

**현재 W48의 정당한 공개 조건은 충족되지 않는다.** 사이트 로그인이나 에이전트의 Notion 접근 성공만으로 웹 사용자에게 비공개 근거 열람 권한을 부여하지 않았다. 비공개 원본을 유지하면서 W48 전체를 소유자에게 공개하려면 별도 소유자 인증/권한 정책이 필요하며 이번 범위에서 신설하지 않았다. “본문 보호 해제”를 완료했다고 보고하지 않는다.

## 변경 파일·함수

| 파일 | 변경 |
|---|---|
| `lib/report-contracts.ts` | ReportView에 reportExists, savedAnalysis(버전·상태·접근·검증), validation을 추가. 보호된 본문 자체는 전달하지 않음 |
| `lib/period-reviews.ts:readPeriod` | 레코드 존재·공개 가능 여부·지문 비교를 분리. 빈 지문은 unverified, 공유 확인 불가로 전체 입력을 비교할 수 없으면 unavailable. 공개 검증을 통과한 입력과 nonempty 지문 불일치일 때만 changed/needsReview. 본문 읽기는 공개 확인 이후 |
| `lib/report-storage.ts:decodeReport` | imported 보고서의 저장 지문을 그대로 읽음. AI 초안 공란이어도 일반 텍스트/본문 전용 레거시 보고서 읽기 지원. 총평·상태·지문 쓰기 없음 |
| `app/review/[view]/analysis-status.tsx` | “미등록”, “본문 보호”, “데이터 검증 미수행/보류”, “검증된 지문 불일치” 안내 분리. 보호 상태에서 분석 없음 문구 없음 |
| `app/review/[view]/period-screen.tsx` | 중복된 분석 없음 문구 제거. 초안이 있으면 표시, 초안이 없어도 허용된 imported 페이지 본문 표시. 보호된 레코드에서 신규 총평 폼을 제시하지 않음. 사용자 저장 뒤 권한/검증 메타데이터 재조회 |
| `tests/report-visibility.test.ts` | TC-23~30 및 upstream 실패 1개, 총 9개 신규 테스트 |
| `tests/period-review.test.ts` | 공유 차단을 원본 변경으로 간주하던 기존 기대값을 보호+검증 보류로 수정. 기존 본문 유출 금지 검증은 유지 |
| `scripts/report-visibility-browser.mjs` | 서버/자격 증명/네트워크 없이 6개 상태를 390/1440px 실제 React 화면에서 검증 |
| `scripts/phase-b-browser.mjs` | 기존 B단계 샘플 응답을 새 API 타입에 맞춤 |

## 상태 정의

| 상태 | 조건 | 화면 |
|---|---|---|
| 보고서 미등록 | 기간/분석 단위에 해당하는 레코드 0건 | 저장된 AI 분석이 없습니다 |
| 보고서 등록·본문 보호 | 레코드는 존재하나 공유 범위 검증 미통과 | 저장된 보고서 vN · 상태, 본문 보호 안내 |
| unverified | 지문 없음 또는 공백 | 데이터 검증 미수행, 변경 여부 판단하지 않음 |
| unavailable | 지문은 있으나 공유 원본을 모두 확인할 수 없음 | 데이터 검증 보류, 원본 변경 경고 없음 |
| matched | 공개 가능한 전체 입력 지문과 저장 지문 동일 | 재검토 경고 없음 |
| changed | 공개 가능한 전체 입력 지문과 저장 지문 불일치 | 재검토 필요 |

지문 부재는 공유 제한의 원인이 아니다. 공유 제한은 원본 변경의 증거가 아니다. 확정 상태로 승격하거나 새 지문을 생성·저장하지 않는다.

## 운영 읽기 재확인 및 데이터 보호

연결된 Notion 도구로 W48 페이지·Period Review·Meal Log 스키마와 전체 view를 읽었다. Period Review 3건, Meal Log 71건, 두 조회 모두 has_more=false. W48은 AI 초안 v1, 최종 종합 총평 공란, 지문 공란이다. 기존 W47 v3와 월간 v1의 지문도 공란이다. W48 기간의 공유 꺼짐 기록 1건도 재확인했다.

작업 전후 URL별 전체 반환 속성 비교:

| 대상 | 전/후 | 변경 | 추가 | 삭제 |
|---|---:|---:|---:|---:|
| Period Review | 3/3 | 0 | 0 | 0 |
| Meal Log | 71/71 | 0 | 0 | 0 |

두 DB 스키마 동일. W48 페이지의 연결 도구 반환 본문도 동일(조회 응답의 자동 생성 시각 헤더를 제외한 page 표현 비교). 운영 평가/목표는 수정 경로를 호출하지 않았다. 위 비교는 연결 도구의 정규화된 속성·본문 표현 기준이며, raw REST annotation 바이트 비교를 대체하지 않는다.

실제 원본 스냅샷을 서버 함수에 주입한 W48 읽기 결과:

```json
{
  "reportExists": true,
  "savedAnalysis": {"version":1,"state":"AI 초안","access":"protected","validation":"unverified"},
  "validation":"unverified",
  "currentStale":false,
  "needsReview":false,
  "analysis":null,
  "writes":0
}
```

새 조회로 확인한 보고서/식단 속성은 스냅샷 재생 입력과 동일했다. 재생은 실제 서버 함수 검증이며 운영 로그인 세션을 이용한 end-to-end 검증은 아니다. 민감한 스냅샷은 `/workspace/scratch/b09-*`에만 보관하고 Git에 포함하지 않았다.

## TC-23~30

| TC | 자동 검증 | 운영 확인·제한 |
|---|---|---|
| TC-23 W48 레코드 | PASS: API 200, reportExists=true, AI 초안 v1 메타데이터, 본문과 독립 | 원본·재생에서 확인 |
| TC-24 허용 사용자 본문 | PASS: 인증+공유 검증 통과 시 AI 초안 및 페이지 본문 반환/렌더 | 실제 W48은 공유 검증 미통과이므로 본문 공개는 보류. 로그인 후 공개 성공으로 오인하지 않음 |
| TC-25 총평 공란 | PASS: 빈 총평에서도 초안·본문 표시, 본문 전용 레거시도 표시 | 원본 공란 확인. 실제 W48 공개 제한과 별개 |
| TC-26 지문 공란 | PASS: 빈 값/공백, 공유 허용/차단 모두 변경 경고 없음 | 실제 W48 재생 unverified, needsReview=false |
| TC-27 실제 불일치 | PASS: 레거시 지문 보존, 일치→식단 변경 시 changed. 공개 입력 불완전하면 unavailable | 운영 원본을 바꾸는 실험은 하지 않음 |
| TC-28 무권한 보호 | PASS: 미인증 API 401, 공유 미통과 응답에 초안/본문 없음, 본문 조회 호출도 0 | 기존 인증·공유 정책 유지 |
| TC-29 미등록 기간 | PASS: 레코드 0건에만 기존 분석 없음 문구 표시 | API 오류는 미등록으로 바꾸지 않고 502 |
| TC-30 W47/월간 | PASS: 상태·버전·본문·총평 공란 호환, 쓰기 없음. 기존 imported-report-scope 회귀 포함 | 기존 레코드 속성·상태 보존 |

## 실행 명령과 화면 증적

- `npm test`: **77개 통과**, 실패 0 (기존 68 + 신규 9).
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: 통과.
- `node scripts/report-visibility-browser.mjs`: 6개 상태 × 2개 크기 = 12개 화면 검증 통과. 브라우저 pageerror=0, 가로 넘침=0. 공유 허용이면 초안/본문 표시, 보호 상태면 둘 다 미표시·미등록 오표시 없음·총평 편집 폼 없음. 월간 및 본문 전용 상태도 통과.
- `/workspace/scratch/b09-evidence/legacy-protected-390.png`: 보호된 레거시 모바일 화면.
- `/workspace/scratch/b09-evidence/legacy-shared-1440.png`: 공유 허용 분석·본문 PC 화면.
- `/workspace/scratch/b09-evidence/browser.json`: 12개 결과.
- `/workspace/scratch/b09-reports-comparison.json`, `b09-meals-comparison.json`: 전후 비교 결과.
- `/workspace/scratch/b09-replay-result.json`: 서버 재생 결과.

스크린샷은 직접 열어 확인한 **가상 샘플 화면**이다. 운영 데이터/토큰/서버를 사용하지 않았고 모든 브라우저 네트워크를 차단했다. 운영 로그인 검증·Safari 검증·새 코드 운영 배포는 미실행이다.

## 릴리스·롤백

B-09의 오표시·검증 상태 수정은 기존 데이터 보완 없이 적용할 수 있다. 실제 W48 본문 전체 공개는 현행 공유 정책상 허용되지 않으므로 기존 B단계 QA-11의 운영 공개 제한은 유지된다. 원본 공유 설정을 임의 변경하거나 레거시 보고서를 재생성하는 우회는 하지 않았다.

이번 B-09 코드 커밋만 revert하면 이전 `ad6ece2` 동작으로 되돌릴 수 있다. Notion 데이터 복구나 일괄 삭제는 필요하지 않다.

## 후속 승인: 확정·확정일시 기반 보고서 공개

이 문서의 최초 B-09 결과 이후 사용자가 확정 보고서 공개 기준 변경을 승인했다. [확정 보고서 공개 적용 보고서](report-publication-2026-11-30.md)의 AND 조건을 본문·확정 이력 읽기에 적용했다. 위의 이전 정책상 W48 본문 보호는 당시 결과이며, 새 작업 시작 시 W48은 이미 확정·2026-11-30 일자가 있어 새 기준으로 본문 표시 대상이다. 원본의 비공개 권한은 계속 유지한다.
