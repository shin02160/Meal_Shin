# Meal Note UI v1.1 — 구현 및 QA 결과

구현 커밋 `64607d3` · 기준 코드 `aeeb9a4` · 작업 브랜치 `codex/ui-summary-v11` · 운영 배포 미실행.

## 적용 명세와 차이

- `docs/handoff/Meal_Note_UI_Revision_v1.1.md`, 같은 폴더 PNG 시안, `Meal_Note_Nutrition_Data_Integrity_Codex_Spec.md`를 함께 확인했다.
- UI MD/PNG는 main이 아닌 `docs/nutrition-data-integrity-20261211`의 `b41a3bd`에서 확인해 가져왔다. 이전에 배포한 데이터 정합성 코드는 main `aeeb9a4`를 그대로 기반으로 한다.
- 기존 문제: 오늘 화면에서 Food Intake 품목을 식사별로 다시 나열하고, 기록 상세에서도 메뉴 원문 뒤에 품목·자료·빈 정량 카드가 반복됐다. 출처는 긴 URL 원문으로 표시되었다.
- 변경: **식품군 통합 → 기록에 근거한 짧은 문장/식후 경험 → 기본 접힘 자료 상세**로 분리했다. 메뉴 원문이나 원본 레코드를 병합·삭제하지 않았다.
- 시안의 ‘곡류’로 모든 탄수화물 항목을 재분류하지 않고 기존 속성의 의미를 유지해 ‘탄수화물 식품’으로 표시했다. 실제 사용 중인 폰트·색상 토큰을 우선했다.

## 요구사항별 처리

| ID | 결과 | 구현 내용 |
|---|---|---|
| UI-01 | 완료 | 실제 포함된 식품군만 묶어 표시. 동일 이름은 NFC/공백/대소문자 정리 후 화면의 대표 이름에서만 중복 제거. 원본 ID/관계/전체 행은 상세에 보존. |
| UI-02 | 완료 | 전부 미확인인 정량 자료는 한 줄 안내. 저장된 숫자만 상세에 표시하고 실제 0과 null 구분. 영양 수치 없이 저장된 중량도 상세에서 유지. |
| UI-03 | 완료 | 품목·원문·식품 관계·정확도·산정 근거·처리 상태를 ‘자료 및 확인 상태’에 배치. 기본 접힘이며 열고 닫아도 값과 원본을 유지. |
| UI-04 | 완료 | 출처는 식품명/도메인 제목의 링크. http/https 및 사용자정보 없는 URL만 허용. 새 탭에 noopener/noreferrer 적용, 주소 복사와 실패 안내 제공. 출처 없음은 미확인. |
| UI-05 | 완료 | AI 호출 없이 기존 구조화 자료의 템플릿 문장 생성. 오늘/기간은 기존 응답에 있는 사용자 경험을 함께 요약하고 해당 식사 ID만 사용. 기록 상세의 원래 컨디션·활동·메모 위치와 원본은 유지. 없는 경험 생성 없음. |
| UI-06 | 완료 | 제공 메뉴와 실제 섭취 확인 구분. 미확인 섭취를 단정하지 않음. 명시적 미섭취는 개별 기록에서 별도 표시하고 기간 구성 범위에서 제외. |
| UI-07 | 완료 | 오늘: 일별 식품군 카드/돌아보기. 기록: 개별 식사의 그룹 칩/문장. 주간·월간: 기존 요약 대상 범위 안에서 식품군이 기록된 식사 수로 경향 표시. 기간별 메뉴 재나열은 접힌 상세에서만 제공. |
| UI-08 | 완료 | 기존 Editorial 스타일, 색상/폰트, Disclosure, DiaryShell, 4개 메뉴 유지. 원래 인증/공유/저장 로직과 API 의미 변경 없음. |

## 변경 파일과 주요 로직

| 파일 | 내용 |
|---|---|
| `app/review/composition-summary-model.ts` (신규) | 표시용 그룹 통합/이름 중복 제거, 서버 요약 범위 유지, 식후 경험 ID 범위 필터, 제공/섭취 문구, 자료 상태, 안전한 URL 검증 |
| `app/review/composition-summary.tsx` (신규) | 일별 그룹 카드, 개별 식사 칩, 기간별 구성 경향, 짧은 문장과 직접 남긴 경험. 미확인 시 그룹/상태 fallback |
| `app/review/nutrition-data-details.tsx` (신규) | 기본 접힘 자료 상세, 원본 품목·근거·기존 정량 값/중량/처리 상태 유지. null 카드 제거, 읽기 전용 재조회 |
| `app/review/source-reference.tsx` (신규) | 출처 제목 링크/주소 복사/실패 안내, 안전하지 않은 스킴과 URL 사용자정보 차단 |
| `app/review/nutrition-overview.tsx` | 오늘·기간 요약의 품목 리스트를 통합 요약으로 교체. 빈 상태·조회 오류·미섭취 제외 구분 |
| `app/review/nutrition-panel.tsx` | 기록의 개별 구성 요약과 자료 상세 분리. 기존 GET/owner capability 조회 유지. 날짜/실패 상태 구분, 명시적 재조회 |
| `app/review/home-wellness.tsx`, `period-wellness.tsx` | 이미 조회한 식후 경험을 전달. 추가 API/AI 요청 없이 요약. 오늘 로딩/오류의 안정적 영역 제공 |
| `app/review/meal-composition.tsx` | 원래 품목별 행을 상세에서 재사용. 산정 근거와 정확도 보존, 긴 출처 URL을 제목 링크로 표시 |
| `app/review/meal-summary-card.tsx` | 식사 리듬 유지, 빈 정량 카드 제거, 실제 저장값/0 유지 |
| `app/review/meal-diary.tsx` | 메모 영역 제목을 ‘메모와 식사 구성’으로 정리. 사진/시간/메뉴/메모/컨디션 원문과 위치 유지 |
| `app/review/diary.css` | 2열/최대 4열 그룹 카드, 칩, 여백/줄바꿈/접힘 자료/출처 스타일. 기존 전역 토큰 값 변경 없음 |
| `tests/fixtures/ui-summary-v11.ts`, `tests/ui-summary-v11.test.ts` (신규) | 제공된 합성 3식/사용자 경험 fixture 및 UI-QA-01~18 |
| `scripts/ui-summary-v11-browser.mjs` (신규) | 실제 React 컴포넌트와 모의 API로 전후/폭/키보드/복사/오류/사진/메모/대비 검증 |
| 기존 UI 테스트 3개 | 품목 재나열·빈 차트/대시를 요구하던 UI 기대값만 새 명세로 변경. 데이터·권한·저장 회귀 테스트는 유지 |

**변경하지 않은 영역:** `lib/`, `app/api/`, Notion 스키마/속성 매핑, 수치 계산·지문·저널·중복 방지, 인증/공유 필터, 환경 플래그, 자동화, 배포 설정, 의존성/lockfile.

## 디자인 토큰

- 배경 `--bg` (#fff8f5), 표면 `--surface`, 본문 `--ink` (#392d30)/`--body`, 보조 `--muted`, 구분선 `--border` 유지.
- 로즈 `--accent` (#b64c68)/`--accent-hover`, 블러시 `--soft`, 아이보리 `--goal`, 피치 `--alt` 사용. 채소 색은 기존 `--success`와 표면의 연한 혼합색으로만 구분하며 텍스트 라벨을 함께 제공.
- `--radius-panel`, `--radius-control`, 실제 `--font-body` (MealPretendard / MealSuit fallback) 유지. 신규 폰트/라이브러리 없음.
- 모바일 2열/12px 간격/16px 내부 패딩, PC 최대 4열. 대표 이름은 최대 2줄, 원문 전체는 상세에 보존.
- 출처 링크/복사 버튼은 44px 터치 영역, 기본 Disclosure의 focus/aria-expanded/aria-controls 재사용.

## UI-QA-01~18

PASS는 **합성 fixture와 격리 브라우저** 기준이다. 운영 배포/실기기 검증을 의미하지 않는다. U = `tests/ui-summary-v11.test.ts`, B = 브라우저 JSON/화면, R = 기존 회귀 테스트.

| QA | 결과 | 확인 내용 |
|---|---|---|
| 01 | PASS | U: 같은 그룹/이름을 통합 표시하되 9개 원본 행·ID·관계 및 입력 JSON 동일 |
| 02 | PASS | U/B: 개별 요약은 그룹 칩/문장, 같은 메뉴 전체 목록을 기본 화면에 재출력하지 않음 |
| 03 | PASS | U/B: 모든 정량 값 null일 때 한 줄, 빈 카드/임의 0 없음 |
| 04 | PASS | U: 기존 83.7·실제 0 유지, 미확인과 분리. 영양 자료 없는 기존 37.5g도 상세 접근 가능 |
| 05 | PASS | U/B: 관계만 연결된 경우 ‘식품 연결 완료 · 영양성분 자료 미확인’. 참고 자료를 검증 완료로 승격하지 않음 |
| 06 | PASS | U/B: 최초 상세 접힘, 그룹 요약 정상 표시 |
| 07 | PASS | U/B: Enter로 열기·닫기·다시 열기, 해당 식사의 원래 4개 행/근거/출처 유지 |
| 08 | PASS | U/B: 긴 URL/특수문자, 제목 링크·주소 복사, 위험 스킴/사용자정보 URL 거부, overflow 없음 |
| 09 | PASS | U/B: 제공 메뉴 기준과 실제 섭취 미확인 명시, 먹었다고 단정 없음 |
| 10 | PASS | U/B: 경험 없는 경우 미기록. 실제 직접 기록된 편안함/활동만 사용자에게 귀속해 요약 |
| 11 | PASS | U: 일부 그룹 미등록 시 알려진 그룹 유지 및 미확인 안내 |
| 12 | PASS | U/B: 오늘은 3식 통합 4그룹, 개별 아침은 해당 3그룹만 표시 |
| 13 | PASS | U/R: private Relation allowlist 및 관련 식사 ID 기반 경험 범위 필터. 기존 서버 공유 규칙 변경 없음 |
| 14 | PASS | U/B: 개별/오늘 API 실패, 재시도 성공, 로딩/빈 상태 구분. 오류를 데이터 없음으로 표시하지 않음 |
| 15 | PASS | B: 320/390/430/768/1024/1440, 가로 넘침/하단 메뉴 겹침 없음. 200% 확대·모바일 큰 글씨·짧은 viewport·키보드 확인. 측정 요약 텍스트 최소 대비 5.44:1 |
| 16 | PASS | U/B/R: 주간·월간 경향과 원래 확인 범위 유지. 명시적 미섭취는 기간 범위에서 제외하며 개별 원문 접근 유지. null을 0으로 바꾸지 않음 |
| 17 | PASS | U/B/R: 사진 모달·메모 열기, 원문/기존 수분/평가/인증/저장 회귀. 이 작업에서 운영 Notion 접근/쓰기 없음 |
| 18 | PASS | U/B: 기본 위계는 그룹→문장→사용자 경험→접힘 상세. 실제 컴포넌트 전후 캡처 첨부 |

## 실행 결과

- 기준 `npm test`: 336/336 통과.
- 최종 `npm test`: **354/354 통과**, 실패/건너뜀 0.
- `npm run typecheck`, `npm run lint`, `npm run build`: 통과.
- 브라우저: 4개 화면(오늘/기록/주간/월간) × 6개 폭 × 전후 = **48개 렌더링**. runtime error 0, 모든 요청 GET, 운영 쓰기 0.
- 추가 상호작용: 기본 접힘, 상세 보존, 긴 URL 복사, 개별/오늘 오류 재시도, 로딩 구분, 경험 미기록, 키보드/확대, 사진 모달, 메모 원문, 대비 측정.

```bash
npm test
npm run typecheck
npm run lint
npm run build
PLAYWRIGHT_PACKAGE=/path/to/playwright node --import tsx scripts/ui-summary-v11-browser.mjs
```

환경에 설치된 Playwright/Chromium을 사용했다. 앱 의존성에 브라우저 패키지를 추가하지 않았다.

## 모바일·PC 전후 화면

모든 그림은 **제공된 합성 데이터 / 실제 React 컴포넌트 / 모의 API**이다. 실제 운영 데이터나 새 디자인 목업으로 대체한 화면이 아니다. 기본 접힘/요약 위치를 보기 위해 동일 영역을 스크롤해 비교한다. PC는 원래 콘텐츠 최대 너비/상단 메뉴, 모바일은 기존 하단 메뉴를 유지한다.

| 화면 | 변경 전 | 변경 후 |
|---|---|---|
| 오늘 · 모바일 390 | [전](ui-summary-v11-evidence/before-home-390.png) | [후](ui-summary-v11-evidence/after-home-390.png) |
| 기록 · 모바일 390 | [전](ui-summary-v11-evidence/before-record-390.png) | [후](ui-summary-v11-evidence/after-record-390.png) |
| 오늘 · PC 1440 | [전](ui-summary-v11-evidence/before-home-1440.png) | [후](ui-summary-v11-evidence/after-home-1440.png) |
| 기록 · PC 1440 | [전](ui-summary-v11-evidence/before-record-1440.png) | [후](ui-summary-v11-evidence/after-record-1440.png) |

[상세 펼침](ui-summary-v11-evidence/details-open-390.png) · [모바일 큰 글씨](ui-summary-v11-evidence/text-200-mobile.png) · [브라우저 검증 JSON](ui-summary-v11-evidence/browser.json)

저장소에는 대표 비교/상호작용 캡처와 검증 JSON을 보관한다. 스크립트는 주간/월간 및 원래 사진/타임라인 상단 화면도 재생성한다.

## 데이터 보호·미실행·잔여 사항

- 이번 변경은 프런트엔드 표현과 합성 테스트만 수정. 저장/검증/매핑/권한 서버 코드 변경 0, 신규 API 경로/AI 호출 0. 기존 읽기 전용 API만 사용한다.
- 원본 객체 전후 동일성 검증, 기존 Relation/페이지 ID 보존, private projector 회귀 통과. 표시 중복 제거를 DB 병합으로 사용하지 않는다.
- 실제 Notion 읽기/쓰기·보정·스키마 변경·운영 배포·환경/권한 변경을 수행하지 않았다. 앞선 승인으로 수행한 배포/데이터 보정과 별개인 후속 UI 작업이다.
- 운영 전체 원본의 새 전후 스냅샷 비교를 했다고 주장하지 않는다. 보호 근거는 서버 변경 없음/운영 접근 없음/격리 GET-only 및 기존 회귀 결과이다.
- iOS Safari 실기기·실제 소프트 키보드/노치 환경은 미실행. Linux Chromium의 반응형/확대/짧은 viewport 결과와 구분한다.
- 요약은 확인된 구성 기록의 설명이다. 영양 충분성·실제 섭취량·건강 점수·식이 목표 판정을 추가하지 않았다. 자료 및 경험 미확인 상태는 그대로 남는다.
- 운영 반영은 별도 승인 후 진행한다. `git revert 64607d3`로 코드만 되돌릴 수 있으며 DB 복원/삭제는 필요하지 않다.
