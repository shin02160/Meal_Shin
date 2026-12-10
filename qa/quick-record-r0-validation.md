# Quick Record R0 검증 결과 · 2026-12-09

범위: 정책 조사, 권한 설계, **운영 앱에 연결되지 않은 가상 데이터 시안**.
신규 식단 쓰기 기능/서버 owner 인증을 구현·활성화한 결과가 아닙니다.

| 검사 | 결과 | 범위·제약 |
|---|---|---|
| `npm run typecheck` | 통과 | 기존 코드와 design 아래 TSX 포함 |
| `npm run lint` | 통과 | 최종 결과 확인 후 기록 |
| `npm test` | 245/245 통과 | 기존 테스트 회귀. 신규 QR-QA 60개 통과를 뜻하지 않음 |
| `npm run build` | 통과 | Next.js 16.4.6. 기존 `/`, `/api/[...path]`, `/review`, `/review/[view]`, manifest 라우트 유지. owner 라우트 추가 없음 |
| 가상 UI 브라우저 | 72개 layout 통과 | S01~09 × 320/375/390/430/768/1024/1280/1440 CSS px |
| 가상 UI 상호작용 | 12개 통과 | 아래 상세. 실제 Notion·Redis 통합 아님 |
| 화면 증적 | 22장 | 9화면 × 모바일390/PC1440 + 부분 저장·강사·공용·200% zoom |
| 시안 런타임 오류 | 0건 | 로컬 Chromium |
| 시안의 원격/비GET 요청 | 0건 | `browser.json`. 문서·JS·CSS·로컬 폰트 GET만 허용 |
| `npm ci` | 미실행 | 설치된 의존성 재사용, package/lock 변경 없음 |
| `npm run notion:check` | 미실행 | 이번 작업은 실제 운영 Notion/환경에 접근하지 않음 |
| 신규 QR-QA 서버·데이터 인수 | 미실행 | 승인 전 0/60 완료 |
| iPhone Safari/Android 실기기 | 미실행 | Chromium의 모바일 크기는 실기기 증적이 아님 |

## 시안 상호작용 확인 12개

1. 반복 식단은 메뉴만 복사, 만족도·컨디션·음료·시작 시각은 복사하지 않음.
2. 종료<시작 입력 차단 및 입력 유지.
3. 사진·텍스트가 모두 없는 저장 차단.
4. 텍스트만으로 현재 탭의 임시 상태 생성, HTML/스크립트 문자열 실행 없음, Notion 완료로 표시하지 않음.
5. 부분 저장 시 성공 식사 ID 유지·실패 항목만 재시도하는 안내.
6. 네이티브 dialog Escape 닫기.
7. 음료 용량 미확인과 실제 0 구분.
8. 로컬 중립 PNG 선택·미리보기.
9. 강사/공용 역할로 바꾸면 owner 액션·개인 입력·선택 사진 제거. 실제 서버 인가 테스트는 아님.
10. 가상 기능 OFF에서 owner 진입 숨김. 실제 환경 플래그 테스트는 아님.
11. CSS zoom 200%에서 가로 넘침 없음. 실제 브라우저 확대/스크린리더 전체 검증은 아님.
12. 런타임 오류·원격/쓰기 네트워크 요청 없음.

Layout 검사에는 가로 넘침, 네 메뉴 유지, 버튼/select 최소 높이 44px, 모바일 해당 화면의 마지막 CTA와 하단 메뉴 비겹침을 포함합니다. 개발용 role/화면 선택 toolbar 때문에 시안은 모바일에서 문서 스크롤을 사용하며, 운영 DiaryShell의 스크롤 정책을 변경하지 않았습니다.

## 증적

- [브라우저 원시 결과](quick-record-r0-evidence/browser.json)
- 모바일: [홈](quick-record-r0-evidence/S01-390.png), [사진 우선](quick-record-r0-evidence/S02-390.png), [마무리](quick-record-r0-evidence/S03-390.png), [결과](quick-record-r0-evidence/S04-390.png), [보완](quick-record-r0-evidence/S05-390.png), [상세](quick-record-r0-evidence/S06-390.png), [수분](quick-record-r0-evidence/S07-390.png), [사후](quick-record-r0-evidence/S08-390.png), [반복](quick-record-r0-evidence/S09-390.png)
- PC: 위와 동일한 `S01-1440.png`~`S09-1440.png` 9개 파일.
- 상태: `partial-390.png`, `instructor-390.png`, `public-390.png`, `zoom200-390.png`.
- 모든 내용은 가상 데이터입니다. 원본 운영 사진·사용자 평가·실제 강사 의견을 복사하지 않았습니다.

## 재현

```powershell
node design/quick-record/preview-server.mjs
# 다른 터미널: 기존 설치된 Playwright 모듈/브라우저 경로 지정. 추가 설치는 하지 않음.
$env:QUICK_RECORD_PLAYWRIGHT_PACKAGE='<설치된 playwright 모듈 경로>'
$env:QUICK_RECORD_BROWSER_EXECUTABLE='<설치된 Chromium 실행 파일>'
node design/quick-record/verify-preview.mjs
```

기본 예상 Chromium revision이 이 PC에 없던 초기 실행은 실패했습니다. 신규 설치 없이 이미 설치된 Chromium을 명시해 해결했습니다. 초기 E2E의 label 선택자 오류도 실제 접근성 이름 기반 선택자로 수정한 뒤 통과했습니다. 최종 실행은 `browser.json`을 기준으로 합니다.

## 아직 통과로 보고할 수 없는 항목

독립 owner 서버 인증/CSRF·폐기, Notion 스키마·파일 업로드 권한, 원격 쓰기 멱등성/응답 유실/부분 성공, 장기 초안·원본 복구, 독립 수분 공유 경계와 호환 롤백, 실제 AI 파싱·영양 revision, 실기기 카메라·키보드·스크린리더. 운영 자료/스키마/공유/확정 평가를 수정하지 않았습니다.
