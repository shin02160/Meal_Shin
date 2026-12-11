# 오늘 날짜 진입 수정 검증

## 범위와 원인

- `/` 및 PWA의 기본 시작 URL은 이미 날짜 없는 `/review/home`이고 서버 기본값도 KST 오늘이었다. 이 동작은 유지했다.
- 공통 메뉴의 ‘오늘’ 링크가 현재 선택된 과거 날짜를 전달했다.
- `ReviewScreen`이 서버의 최초 날짜만 `useState`로 보관하여, 같은 화면으로 재진입할 때 URL/서버 기본값과 화면 날짜가 달라질 수 있었다.

## 변경

- `lib/review-entry.ts`: `reviewEntryDate`로 유효한 명시 날짜와 KST 오늘 기본값을 구분한다. 서버가 계산한 날짜를 클라이언트의 기본값으로 전달하여 시계 차이와 hydration 불일치를 방지한다.
- `app/review/page.tsx`, `app/review/[view]/page.tsx`: 기존 중복 날짜 검증을 공통 함수로 대체한다. 기존 권한 및 진입 화면 분기는 유지한다.
- `app/review/review-screen.tsx`: 날짜를 URL에서 읽고, 날짜가 없으면 서버 기본값을 따른다. 날짜별 총평 초안 상태는 유지한다. 날짜 선택은 Next.js의 native history 연동을 사용한다. 기존 `history.state`의 내부 `__NA` 표시를 그대로 전달하면 Next.js가 내부 호출로 판단하여 `useSearchParams` 갱신을 생략하므로, `null`을 전달하여 Next.js가 내부 상태를 복사하고 구독자에게 알리도록 한다.
- `app/review/diary-ui.tsx`, `app/review/review-header.tsx`: 오늘/로고 링크로 날짜 없는 홈에 진입한다. 해당 링크의 사전 로딩을 끄고 진입 시 동적 서버 날짜를 조회한다. 기록 메뉴와 상세 화면의 명시적 날짜 링크는 유지한다.
- `tests/review-entry.test.ts`, `tests/phase2-ui.test.ts`: KST 경계, 날짜 유효성, 메뉴 정책을 검증한다.
- `scripts/common-tabs-regression.mjs`: 격리 화면 harness에 새 Next.js hook stub을 추가한다.
- `scripts/entry-browser.mjs`: 실제 Next.js 라우터와 합성 읽기 응답으로 진입·날짜 이동을 검증한다.

## 결과

| 검증 | 결과 |
| --- | --- |
| `npm test` | 357/357 통과, 실패·미실행 0 |
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npm run build` | 통과 |
| Chromium 390px / 1440px | 각 7/7 통과, 실행 오류 0 |
| 운영 데이터 쓰기 | 0건; 브라우저 API는 합성 응답으로 차단 |

실제 라우터 시나리오: 기본 진입은 KST 오늘, 과거 날짜 선택 후 오늘 메뉴, 로고 재진입, 명시적 과거 홈 링크, 기록 메뉴 날짜 유지, 뒤로가기 날짜 복원, 잘못된 날짜의 오늘 기본값. 변경 전에는 오늘 메뉴와 로고 재진입 2개 시나리오에서 과거 날짜가 남는 문제를 재현했다. 수정 후 모바일·PC 모두 통과했다. 단위 테스트에는 UTC 14:59:59/15:00:00의 KST 날짜 변경, 월말·연말, 윤일 및 잘못된 날짜가 포함된다.

## 재현 명령과 증적

프로덕션 빌드 후 로컬 서버를 3100 포트에서 실행하고 다음을 수행한다. `PLAYWRIGHT_PACKAGE`는 실행 환경의 설치 위치를 사용한다.

```sh
npm run start -- --port 3100
PLAYWRIGHT_PACKAGE=/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright node --import tsx scripts/entry-browser.mjs
ENTRY_WIDTH=1440 ENTRY_EVIDENCE_DIR=/tmp/meal-entry-evidence-pc PLAYWRIGHT_PACKAGE=/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright node --import tsx scripts/entry-browser.mjs
```

합성 빈 기록 화면 증적(운영 데이터 아님): `/tmp/meal-entry-evidence/before.json`, `before-today.png`, `after.json`, `after-today.png`; PC는 `/tmp/meal-entry-evidence-pc/after.json`, `after-today.png`. 실행 로그는 `/tmp/meal-entry-{tests,lint,typecheck,build,after,pc}.log`에 저장했다. 임시 증적은 실행 환경 종료 시 사라질 수 있다.

## 보호 및 제한

Notion 어댑터, 평가·총평 저장, 권한, 공유 여부, 스키마 및 디자인은 변경하지 않았다. 운영 데이터의 신규 생성·보정·삭제 및 운영 배포는 수행하지 않았다. 운영 화면 검증은 배포 후 남아 있다. 기존 웹앱이 복원한 탭을 자정마다 강제로 이동시키는 정책은 추가하지 않았으며, 명시적 과거 날짜 링크는 계속 보존한다. 롤백은 이번 코드 커밋을 되돌리면 되며 데이터 복원이 필요하지 않다.
