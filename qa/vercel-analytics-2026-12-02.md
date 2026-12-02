# Vercel Web Analytics 설정 — 2026-12-02

- @vercel/analytics 2.0.1 설치, Next.js용 Analytics를 공통 layout에 1회 연결.
- client wrapper의 beforeSend로 pageview URL query와 hash 제거. 날짜·식사/식품 ID·토큰을 Analytics URL에 전달하지 않음. 사용자 정의 이벤트는 전송하지 않음.
- 기존 UI, API, Notion DB 및 데이터 정책 변경 없음.
- 타입 검사·린트·170개 테스트·production build 통과. 새 테스트 2개는 URL 정리 및 custom event/잘못된 URL 차단 검증.
- npm audit --omit=dev: 취약점 0건. 전체 감사에는 기존 개발 의존성 8건(중간 7/치명 1)이 남음. cross-spawn 버전은 설치 전후 7.0.6으로 동일하며 이번 범위에서 수정하지 않음.
- 공식 설정 근거: https://vercel.com/docs/analytics/package 및 https://vercel.com/docs/analytics/redacting-sensitive-data
- 운영 배포 후 스크립트/수집 요청을 확인. 대시보드 실제 집계 반영은 지연될 수 있음.
