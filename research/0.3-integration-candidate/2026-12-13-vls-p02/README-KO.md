# VLS-P02-20261213-01 — 소송 지원 질문 행 격리 연구

공개 main `777ab4e191f9d33a78f1cb33fc457d1edaabc169`의 `research/2026-12-05-caselaw-registry-isolation/candidate/` 6개 파일을 Git blob 및 공개 SHA256 값으로 대조했다. DNS 제한으로 clone은 하지 못했다. 합성 자료만 실행했다.

기존 VLS가 질문 하나의 누락·중복을 만나면 `INVALID_ISSUE` 예외를 내어 독립적인 통제자 설명 요청, 반대자료, 판례 검토까지 반환하지 못한다. 후보는 중복 ID의 모든 행 및 잘못된 행만 격리하며 기존 유효 행, 판례 결과, 반대자료를 유지한다. 부분 격리와 전부 격리를 구분한다. 프로젝트 수준의 규칙 변경/집행 요구는 기존처럼 거절한다. 해당 요구와 독립 유효 작업을 분리하는 전체 상위 라우터는 이번 범위 밖이다.

- 기존 회귀 41/41, 새 시험 1/6(5 실패) → 6/6, 기존 회귀 41/41.
- 명령: `node --test issue-isolation.test.mjs`; `node --test litigation-support.test.mjs registry-isolation.test.mjs validator.test.mjs` (original 및 candidate 각각).
- P02 유사 결함의 VLS 국소 보완이다. CAG-P02 12/11 통합 후보와 별개이며, 새 규칙 채택·운영 통합·법률 또는 의학 판단은 없다.
- 새 `held_issues`와 `issue_review_status` 필드는 소비자 계약 검증 대상이다. 현재 VLS에는 행간 의존성을 명시하는 스키마가 없으므로 독립행에 대한 결과로 제한한다. 실제 판례의 진위·현행성·의미는 인증하지 않는다.
- 기존 correction.3/guard/통합 33·감사35·guard68 및 레거시 재실행은 이번에 수행하지 않았다. 전체 G1~G9 대조도 미완료이며 매핑을 추정하지 않는다.
- 직전 공개 12/11 manifest의 공표 SHA256을 참조했으나 그 원본 바이트를 로컬에 확보해 대조하지 못했다. 체인 연결 완료로 표시하지 않는다. 이번 로컬 영수증과 파일 해시의 내부 일치는 검증했다.
- 이전 실행 결과 재사용 없음. 공개 저장소 수정·배포·승인·외부 전송 없음. AX-01~10 및 CIVIC-TRACE 0.4.5 유지/0.4.6 보류, total_score=null. R3 권한 유지.
