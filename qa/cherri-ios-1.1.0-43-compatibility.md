# Cherri iPhone 1.1.0 (43) 호환성 확인

사용자 기기 화면: Cherri Shortcuts 1.1.0 (43), Cherri Compiler v2.3.0.

## 확인 사실

- 앞선 로컬 검사는 공식 CLI v2.4.0 기준이었고 앱 내장 컴파일러와 동일한 검사가 아니었다.
- 공식 v2.3.0을 임시 빌드하여 기존 원본을 검사했다. fileRequest의 본문 계약이 dictionary여서 기존 replaceText 출력(text)을 넣은 코드가 거부됨. 앱은 공식 CLI와 다른 패치도 포함하므로 숫자 버전만으로 동일성을 가정할 수 없다.
- 개발자 공개 cherri-app-wrapper의 ContentView.swift에서 Compile과 Export가 각각 CherriCompile을 호출한다.
- 해당 wrapper가 사용하는 resetParser는 actions 맵을 비우지 않는다. 연속 실행 시 사용자 정의 선언 잔존으로 중복될 가능성이 있으나 설치된 build 43의 정확한 소스 스냅샷은 확인되지 않았다.
- 공개 패치에는 rawAction 결과 캡처 보정이 있으나 build 43 적용 여부는 확인되지 않았다. 따라서 새 코드가 iPhone Compile/Export만으로 동작한다고 보고하지 않는다.
- 앱 자체는 개발자 원격 서명 서비스를 사용하므로 사용자의 개인 Mac이 반드시 필요한 것은 아니다. 이전 개인 Mac 필수 안내는 이 경로에는 맞지 않았다.

## 준비된 대안 및 승인 경계

후처리 완료 unsigned 템플릿은 실제 토큰과 건강 샘플을 포함하지 않으며 설치 시 토큰 설정 질문과 단일 dryRun POST를 포함한다. RoutineHub 공개 서명 API로 이 파일을 서명해 완성 파일을 제공하는 대안을 준비했다.

목적지: https://hubsign.routinehub.services/sign
전송 계약: shortcutName, shortcut(XML 전체).
대상 파일: docs/shortcuts/Meal Note Sleep V1.1 Dry Run_unsigned.shortcut.
포함 정보: 공개 API URL, 단축어 로직, 빈 토큰 설치 질문. 실제 건강 데이터/실제 Bearer 토큰/Notion 토큰 없음.

자동 승인 검토가 목적지·payload에 대한 사용자 명시 승인 부재를 이유로 외부 전송을 거절했다. 실제 POST는 실행되지 않았다. 승인 전 재시도나 다른 서비스 우회 전송 없음. Notion 저장·배포·환경변수 변경 없음.

## 출처

- https://apps.apple.com/kr/app/cherri-shortcuts/id6823830776
- https://github.com/dastefster/cherri/tree/cherri-app-wrapper
- https://github.com/dastefster/cherri/blob/cherri-app-wrapper/CherriApp/CherriApp/ContentView.swift
- https://github.com/dastefster/cherri/blob/cherri-app-wrapper/patches/README.md
- https://github.com/electrikmilk/cherri/tree/v2.3.0
