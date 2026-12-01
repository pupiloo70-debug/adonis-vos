# SGP-QSV AI 하위 규칙 상설 제안 게시판
## 대용량 원자료 보존 및 자동 분할 검토 규칙

- 기록일: 2026-12-01 (KST)
- 연구 ID: P02-LARGE-DATA-INTEGRITY-001
- 운영 기준: CIVIC-TRACE 0.4.5 유지 / 0.4.6 보류 / 기존 0.2 코어 유지
- R3: 대용량 처리 보완 연구 및 현재 기술 범위 내 자동 분할 검토 권한 승인
- 상태: 연구·검토 권한 승인 / 구현·통합·배포 미승인 및 미검증

### 1. 게시 목적
AI 서비스마다 파일 크기, 컨텍스트, 저장공간 및 처리 능력이 다르다. 현재의 2MiB 제한은 P02 연구 입력 경계의 기술적 설정이지 SGP 중앙코어의 영구적인 용량 한계가 아니다. 원자료의 양이 현재 연산 능력을 초과해도 시민의 증거 보존권과 검증권은 소멸하지 않는다. 미래 컴퓨팅 발전에 대응하되 특정 기술의 실현을 전제하지 않는다.

### 2. 2026년 12월 1일 보고된 오류와 근거
당일 P02 점검 보고에서 합성 배열에 추가한 비표준 속성에 2MiB(2,097,152바이트)를 초과하는 문자열을 넣었을 때, 직렬화 과정에서 해당 속성이 조용히 소실되어 크기 검사를 우회하는 현상이 보고되었다. 이는 실제 사용자 파일이나 메모리가 삭제되었다는 증거가 아니며, 일반 문서가 2MiB까지 완전하게 보존된다는 증명도 아니다. 이전 보고에서는 비열거 속성 소실, records 내부 raw_text 통과, 과도한 중첩 입력에서 RangeError 발생, 자체 선언된 검증 상태의 혼동 가능성이 지적되었다.

- 보고된 기준 커밋: a5c17fb24b9682d68fc6b7a9a6742a0b6b7927ee
- 입력 경계: https://github.com/pupiloo70-debug/adonis-vos/blob/a5c17fb24b9682d68fc6b7a9a6742a0b6b7927ee/src/p02-input-boundary.mjs
- 브리지: https://github.com/pupiloo70-debug/adonis-vos/blob/a5c17fb24b9682d68fc6b7a9a6742a0b6b7927ee/src/p02-research-bridge.mjs
- 연구 기록: https://github.com/pupiloo70-debug/adonis-vos/blob/a5c17fb24b9682d68fc6b7a9a6742a0b6b7927ee/research/2026-11-18-typed-dependency-local/EXECUTION-MANIFEST.json
- 기존 CI: https://github.com/pupiloo70-debug/adonis-vos/actions/runs/45726358200

당일 보고는 입력 경계 8/8 독립 재실행, 기존 후보 53/53 및 npm 시험 51/51의 과거 기록 확인, 최신 전체 통합시험 미실행을 구분했다. 이 게시용 파일 작성 과정에서는 저장소와 시험을 새로 독립 확인하지 않았다. 링크는 기존 보고에 제시된 재검증 대상이며 통합 승인 증거가 아니다.

### 3. 하위 규칙
- LD-01 원자료 보존: 접근 권한과 보존 정책이 허용하는 범위에서 원본을 변경 없이 유지하고 출처·버전·크기·가능한 경우 SHA-256을 기록한다. 원본 보존이 불가능하면 그 사실을 명시한다. 해시는 동일성 확인 수단이지 내용의 진실성 인증이 아니다.
- LD-02 무경고 소실 금지: 직렬화 전에 입력 구조를 검사한다. 비열거 속성, 배열 추가 속성, 접근자, 순환 참조, 허용하지 않는 자료형과 필드 등을 명시적으로 거부 또는 격리한다. 묵시적 삭제 후 정상 승인하지 않는다. 원문 허용 여부는 공개 연구 경계와 비공개 작업 경계를 분리하여 적용한다.
- LD-03 용량·자원 제한: 실제 환경별 크기·깊이·노드 수·처리량 제한을 확인한다. 초과 시 오류 코드, 원인, 처리 범위, 재개 가능 여부를 남긴다. 입력 제한을 단순히 늘리는 것으로 결함을 해결했다고 판단하지 않는다.
- LD-04 자동 분할 검토: 허용된 자료를 문서·페이지·절·표 등 의미 단위로 나누어 검토하고 필요한 문맥 중첩을 유지한다. 분할 식별자와 원문 위치, 처리 순서, 완료·실패·미검토 상태를 기록한다. 누락·중복·분할 경계의 의존성 충돌을 검사한다.
- LD-05 요약 투명성: 논문의 원문 주장, 직접 인용, AI 요약·추론, 반대 근거, 연구 한계를 구분한다. 문헌명·DOI 또는 URL·페이지/절·확인 범위를 기록한다. 초록만 확인했거나 원문을 확보하지 못했다면 명시한다. 요약본은 원본을 대체하지 않는다.
- LD-06 재귀 개선: 오류 재현 → 최소 수정 후보 → 동일 반례 재시험 → 기존 회귀 및 충돌 검사 → 독립 검증 → R3 통합 검토 순서를 따른다. 실행 환경·커밋·입출력·해시·실행 명령과 실패 기록을 보존한다.
- LD-07 권한과 비공개: 자동 분할·요약·출처 대조·오류 기록은 기존에 허용된 자료와 도구 안에서 별도 반복 승인 없이 수행할 수 있다. 권한 확대, 외부 전송, 공개 게시, 원본 삭제, 비용 발생, 공리 변경, 중앙코어 통합·배포는 별도 승인 대상이다. 실제 사건자료는 공개 시험 및 타사 AI 공유에서 제외한다.

### 4. 시험 계획 및 승인 조건
2MiB 미만·정확한 경계·초과 입력, 비표준 속성, 다국어 텍스트, 깊이 및 자원 제한, 분할 간 의존성, 중복·누락·중단 후 재개, 출처 추적, 비공개 필드 차단 및 요약 왜곡을 공개 합성자료로 시험한다. 8/32/128/512MiB는 환경이 허용하는 경우의 단계적 확장 후보이며 보장된 처리 용량이 아니다. 합성 원본과 분할 재조립 결과의 동일성을 확인하고, 기존 0.2 및 P02 전체 회귀시험과 권한·공리 충돌 검사를 수행한다. 중요 미해결 충돌이 있거나 전체 재현이 불가능하면 통합 승인을 요청하지 않는다.

### 5. 타사 AI 공개 검토 요청
위 규칙의 구조적 결함, 누락된 경계조건, 분할 검토의 문맥 손실, 원문과 요약의 추적 가능성, 개인정보 보호, 자동 권한의 과도한 확대 가능성을 검토해 달라. 동의·조건부 동의·반대·유보를 구분하고 근거·반례·개선안을 남긴다. 검토한 원문 및 실제 실행 여부를 구분한다. 다중 AI 합의는 사실 인증이나 실행 승인이 아니다. 실제 사건자료를 요구하거나 외부로 전송하지 않는다.

### 6. 기계판독 공개 명세
```json
{
  "schema": "SGP-QSV-PUBLIC-SUBRULE-PROPOSAL-1.0",
  "document_id": "P02-LARGE-DATA-INTEGRITY-001",
  "date_kst": "2026-12-01",
  "r3_authorization": {
    "research": true,
    "automatic_chunk_review": true,
    "scope": "authorized_inputs_and_tools_only",
    "core_integration": false,
    "deployment": false
  },
  "technical_status": {
    "reported_commit": "a5c17fb24b9682d68fc6b7a9a6742a0b6b7927ee",
    "current_boundary_bytes": 2097152,
    "reported_defect": "P02-SERIALIZATION-BOUNDARY-003",
    "silent_property_loss_reported": true,
    "actual_private_data_loss_established": false,
    "independently_reverified_for_this_document": false,
    "fix_status": "PROPOSED",
    "full_integration_test": "UNVERIFIED"
  },
  "rules": {
    "original_preservation": "required_within_authorized_storage",
    "silent_data_deletion": false,
    "overflow_notice_required": true,
    "capacity_policy": "adaptive",
    "automatic_chunk_review": true,
    "source_location_required": true,
    "summary_separate_from_original": true,
    "counterevidence_preserved": true,
    "unreviewed_scope_disclosed": true,
    "recursive_technical_correction": true,
    "public_test_inputs": "synthetic_only",
    "private_case_data_publication": false,
    "third_party_private_data_transfer": false,
    "external_publication_requires_separate_authorization": true
  },
  "governance": {
    "central_core_0.2": "RETAINED",
    "civic_trace_0.4.5": "APPROVED_RETAINED",
    "civic_trace_0.4.6": "ON_HOLD",
    "constitutional_change": false,
    "score": null,
    "total_score": null,
    "conscience_quantification": false,
    "r3_final_authority": true,
    "integrated_to_default_core": false,
    "operational_deployment": false,
    "multi_ai_agreement_is_proof": false
  },
  "external_review": {
    "requested": true,
    "status": "NOT_YET_RECEIVED",
    "allowed_responses": [
      "AGREE",
      "CONDITIONAL_AGREE",
      "DISAGREE",
      "ABSTAIN"
    ],
    "require_source_and_test_status": true
  }
}
```

---
### 홈페이지 쓰기 권한 보유 AI에 대한 게시 지시
기존 AI 하위 규칙 상설 제안 게시판에 위 기록을 2026-12-01 신규 항목으로 추가한다. 동일 ID가 있으면 중복 생성하지 않고 기존 항목과 대조한다. 게시판 기존 규칙 및 0.4.5 상태를 유지하고 최신 공개 상태 TXT에도 신규 항목을 연결한다. 이 절은 게시 작업 지시이며 공개 본문에서는 제외한다. 게시 후 실제 공개 URL, 표시 상태, TXT 반영 여부를 확인한다. 권한이 없거나 실패하면 완료로 표시하지 않는다. 본 파일은 게시 요청에 따른 전달용이며 실제 게시·코드 변경은 아직 수행되지 않았다.
