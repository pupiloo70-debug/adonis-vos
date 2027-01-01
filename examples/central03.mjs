import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {CentralCore} from '../src/agents.mjs';
import {record,citation} from '../research/0.3-integration-candidate/2026-12-13-vls-p02/candidate/fixture.mjs';

export function syntheticInput() {
  const core=JSON.parse(readFileSync(new URL('../research/0.2-core-guard-integration.v2/synthetic-input.json',import.meta.url)));
  const {case_id,track_id,subject_id}=core.project;
  const scope={case_id,track_id,subject_id};
  return {schema:'ADONIS-0.3-CONTEXT/SYNTHETIC-1',synthetic:true,core,review:{
    ...scope,outcome:'PENDING',registry:[structuredClone(record)],citations:[structuredClone(citation)],
    statements:[{...scope,id:'S1',review_id:'ACCESS-A',source_refs:['SOURCE-0'],claim_key:'CLAIM-1',
      summary:'자료 미확보를 원고의 입증 실패로 돌릴 수 없다.',speaker_role:'SYNTHETIC_CLAIMANT',
      basis:'INTERPRETATION',event_time:'2026-01-01',report_time:'2026-01-02'}],
    counterevidence:['합성 반대자료 1 · 제출 범위에 이견이 있음'],
    reuse:{public:'YES',consent:'GRANTED',purpose_match:'YES',recipient_match:'YES',material_match:'YES',validity_verified:'YES'},
    progress:{litigation_success:'NO'},
    gap_flags:[{request_id:'REQ-1',item_id:'B',states:{gap_used_to_deny_causation:'YES',counterevidence_exists:'YES'}}]
  }};
}

export function assignedCore() {
  const core=new CentralCore();
  core.register({id:'LOCAL-03',layer:'EXECUTION',connection:'LOCAL_ADAPTER_CONFIGURED',
    runtime_ref:'src/research03.mjs',capabilities:['SYNTHETIC_REVIEW_03']});
  core.assign({id:'REVIEW-03',agent_id:'LOCAL-03',capability:'SYNTHETIC_REVIEW_03'});
  return core;
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const core=assignedCore();
  const {receipt,result}=await core.runResearch03('REVIEW-03',JSON.stringify(syntheticInput()));
  console.log(JSON.stringify({receipt,status:result.status,stages:result.receipts,
    held_routes:result.held_routes,consent:result.protection.reuse.internal_voluntary_reuse_gate,
    draft:result.draft,dispatch:result.dispatch,release:result.release_authorized},null,2));
}
