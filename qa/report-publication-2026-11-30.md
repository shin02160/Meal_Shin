# 확정 보고서 공개 기준 적용

사용자가 승인한 후속 기준: **분석 상태가 확정이고 유효한 확정 일시가 존재하면 보고서 내용을 앱 로그인 사용자에게 공개한다.** 원본 식단·사진·메모·평가의 기존 접근 제한은 유지한다. B-09의 존재/접근/지문 검증 분리는 그대로 유지한다.

## 구현

- `lib/report-publication.ts:isReportPublished`: 상태와 유효 날짜의 AND 조건. 날짜 전용 값 및 시간대가 명시된 timestamp를 허용하고 누락·잘못된 날짜는 승인으로 간주하지 않는다.
- `lib/period-reviews.ts:readPeriod/reportHistory`: 보고서 본문과 확정 이력 읽기에 공개 승인 조건을 추가한다. 기존 source 검사는 데이터 검증과 원본 연결 제한에 계속 사용한다. 초안은 기존 공유 기준을 따른다.
- `publishedReportView`: 원본 공유가 확인되지 않는 경우 보고서의 승인된 텍스트는 보존하되, 공개 확인된 원본만 sources/evidence에 남기고 자동 주간 참조 링크는 제거한다. 원본 근거가 불완전한 지문은 unavailable로 유지하여 거짓 변경 경고를 만들지 않는다.
- `analysis-status.tsx`: 확정 승인 공개와 원본 접근권한 유지 안내.
- `period-screen.tsx`: 사용자 확정 버튼의 확인 문구에 보고서 내용 공개 의미를 명시한다.
- 원본 식단·미디어·평가·목표 API와 공유 검증, AI 입력·목표 연결용 source 검사에는 예외를 추가하지 않았다. 인증은 계속 필수다.

공개 정책 변경은 읽기 로직 변경이며 기존 데이터의 상태/일자/내용을 갱신하는 작업이 아니다. 날짜만 있거나 상태만 확정인 경우는 새 공개 승인이 성립하지 않는다. 인터넷 무인증 공개도 아니다.

## 운영 읽기 확인

작업 시작 조회에서 W48은 이미 `확정`, `확정 일시 = 2026-11-30`, 버전 1이었다. 이 작업에서는 해당 상태·일자를 변경하지 않았다. 현재 스냅샷을 서버 함수에 재생한 결과:

- reportExists=true, access=visible, publicationApproved=true
- AI 초안과 페이지 본문 모두 존재
- 빈 지문은 validation=unverified, needsReview=false
- Notion 쓰기 0건

운영 연결 도구의 보고서 3건을 작업 전후 URL별 전체 반환 속성으로 비교하여 변경·추가·삭제 0건을 확인했다. W48 페이지 본문 표현도 동일했다. 원본 JSON은 건강 기록이므로 `/workspace/scratch/publication-*`에만 보관한다. 비교는 연결 도구의 정규화 표현 기준이다.

## 검증

- `npm test`: **81개 통과**, 실패 0. 기존 77개와 새 공개 경계 4개.
- AND 조건/잘못된 날짜, 날짜 제거 시 재보호, 미인증 401, 비공개 원본 사진 404, 공개 본문·이력에서 비공개 source/evidence 링크 제거, 읽기 중 Notion 수정 없음 검증.
- 기존 주간 통합 테스트에서 확정·일자 있는 보고서는 원본 공유 해제 이후에도 승인된 본문을 유지하도록 기대값을 변경했다. 비공개 목표 평가·원본 보호 검증은 계속 통과한다.
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: 통과.
- 네트워크 차단 가상 샘플 브라우저: 7개 상태 × 390/1440px = 14개 화면 통과. 원본 데이터·인증정보·QA 서버를 사용하지 않았다. `/workspace/scratch/b09-evidence/published-private-390.png`, `published-private-1440.png`.
- 서버 재생에서 실제 Notion 본문은 연결 도구가 제공한 Markdown을 paragraph로 주입했다. native block 렌더링은 기존 중첩/표/페이지네이션 fixture로 검증하며, 이 재생을 운영 REST 블록 전체 E2E와 동일하게 취급하지 않는다.

운영 로그인 세션을 통한 본문 E2E는 별도 미실행이다. 배포 결과는 이번 작업의 최종 응답을 참조한다. 롤백은 이 공개 기준 코드 커밋을 revert하는 방식이며 Notion 일괄 복원/삭제는 필요하지 않다.
