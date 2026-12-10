# iOS 날짜 비교 오류 수정

- 실기기 증상: startDate >= 조건의 우측 매개변수 선택 오류 및 동작 없음 표시.
- 산출물 원인: 날짜 객체에 WFDate를 넣지만 >=/<=는 숫자 연산 코드로 생성됨. 컴파일 통과만으로 iOS 동작을 보장하지 못했음.
- 수정: 한국 현지 yyyyMMddHHmmss 숫자 키로 범위·정렬 비교. 14자리 키는 IEEE 754 안전 정수 범위 내임. ISO API 시각과 날짜·구간 검증 정책은 유지.
- 새 프로세스 3회 컴파일+후처리 PASS. 네 관계 비교 모두 WFNumberValue 존재, WFDate 없음 PASS.
- 건강 읽기 4개 네이티브 식별자, rawaction 잔여 0, 단일 Dry Run POST, 실행 Ask 0, 설치 토큰 질문 1 유지 PASS.
- iPhone의 Compile/Export 직접 산출물은 후처리 완료 파일이 아님. 제공 unsigned 파일을 서명 후 설치해야 함.
- macOS 서명·실기기 실행·DST/여행 시간대 전환 미검증. 실토큰/외부 서명 업로드/운영 저장/배포 변경 없음.
