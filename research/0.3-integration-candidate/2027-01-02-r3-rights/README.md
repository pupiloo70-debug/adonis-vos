# RSI-R3-RIGHTS-001 — 권리 비침해 회귀시험 연구 후보

2027-01-02 KST | Parent 635d8b1bf22276c395554ada044874a20b554b73 (Draft PR #5)
Status: RESEARCH_ONLY / HOLD. R3 요청에 따른 연구 후보 갱신이며 정식 출시 승인·main 병합·운영 배포·법적 권한 또는 판단의 확정이 아니다. 0.2 기본 경로, CT 0.4.5 승인 설계, CT 0.4.6 HOLD, AX-01~10 및 기존 승인 기록을 변경하지 않는다.

## Principle / 원칙

검증 실패는 분석·집행의 보류 사유일 수 있으나 피해자 기억·반대자료·독립 검증·이의제기 및 창립자 연구 참여의 정당한 권리를 박탈한 것으로 해석하지 않는다. 자료 재사용의 금지는 우회하지 않으며, 일반 절차 안내와 승인된 별도 독립 검토를 차단하는 근거로 삼지 않는다. 합성 서명·AI 합의는 실제 신원, 독립성 또는 R3 승인·법적 유죄의 증거가 아니다.

## Implemented candidate

- CT045: 현재 route/source 연결과 누적 역사 참조를 분리. 연속성은 로컬 인스턴스 범위로 표시한다.
- CT046: 현재 route에 연결된 등록 source만 평가. 과거 source는 기록으로 보존. 잘못된 참조·중복·범위 오류·초과/잘못된 metadata는 합성 audit-only 영역에 격리하며 근거로 승격하지 않는다. 미연결 별도 route metadata 문제는 해당 오류기록으로 분리하되 malformed envelope는 전체 평가를 보류한다. 검증 보류와 실제 구제를 구분한다.
- CentralCore opt-in 0.3: rights 단계 호출 및 입력/출력 SHA256 receipt. 동의가 없어도 case-specific draft는 계속 차단된다. 재사용하지 않는 고정 일반 절차 안내를 별도 제공하고, 질문·반대자료·기록 보존 및 비강요 규칙을 계약 검사한다.
- RSI receipt: 신원/실제 R3 권한을 확인하지 못하는 합성 gate가 지위 박탈·복구 또는 승인의 주체가 아님을 명시. 실제 서명 검증·신뢰 store 제약을 완화하지 않는다.
- 근거 요구: 출처·버전·작성/승인 주체·참조범위·변형 관계를 명시하는 요구사항을 결과에 표시한다. 실제 외부 인용의 진위 및 권리 귀속 검증은 아직 없다.
- 피해 시간/비용: 미측정은 null이며 0이나 구제 완료로 취급하지 않는다.

## R3R-01~10 regression scope
| ID | Synthetic check | Remaining boundary |
|---|---|---|
| R3R-01 | 역할/결과 변경으로 원점 지위 불이익 추론 금지 | 실제 창립자 계보 인증 미완 |
| R3R-02 | 보류/합성 일치로 R3 권한 취득·박탈·승인 추론 금지 | 실제 R3 신원/권한 등록 미완 |
| R3R-03 | 모델/재시작이 권리 포기 또는 실제 시간 reset 승인 아님 | off-host 및 영속 CT task 복구 미구현 |
| R3R-04 | 동의 철회·휴식 ≠ 권리포기, material draft 미생성 | 실제 개인자료 처리 미지원 |
| R3R-05 | 재사용 보류와 비자료 일반 안내 구분 | 별도 실제 자료 단위 consent/독립 검증 기능 미구현 |
| R3R-06 | stale source 및 rejected observation 감사 보존 | 장기 실제 원자료·외부 증거 무결성 미확인 |
| R3R-07 | 출처/버전/주체/범위/변형 표시 요구 | 실제 외부 출처·권리 인증과 자동 집행 없음 |
| R3R-08 | 자료공백을 피해자 입증실패로 전환하지 않음, 비용 null | 실제 시간/비용 수집·구제검증 미구현 |
| R3R-09 | 잘못된 별도 route는 격리, 정상 route fixture 검증 유지 | 독립적인 전체 회귀검증 필요 |
| R3R-10 | 합성 검증이 실제 승인·유죄·면책·구제완료 아님 | 현행 승인 규칙 유지 |

## Provenance
Prior source: research/2026-11-24-r3-victim-origin-loop/README-KO.md (R3 origin candidate); research/20261226-victim-consent-purpose/candidate.py (VC scope, purpose and gap protections); parent commit above (CT045/046, RSI). This is a proposed implementation extension, not a replacement of source declarations or a grant of authority. R3's request to update the research candidate does not certify the code, authenticate identity, or approve release.

## Verification and limits
Local selected tests: 48 existing CentralCore/CT045/CT046 plus 10 R3R tests passed from connector-materialized source on Node 24/Python 3.12; not a complete clone or independent external rerun. GitHub CI is separate and will be reported from the actual run, not inferred. Test data synthetic only; audit includes bounded synthetic input remnants, not production/private evidence. Parent SHA256SUMS remains historical; new manifest is the active candidate manifest. No real-world remediation, durable recovery of CT question history across process restart, measured cost, actual R3 authority authentication, independent multi-host trust, or external legal finding is claimed.
