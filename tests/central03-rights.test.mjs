import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assignedCore,syntheticInput} from '../examples/central03.mjs';
import {runCt045} from '../src/ct045-routing.mjs';
import {runCt046} from '../src/ct046-objective.mjs';
import {receiptVerdict} from '../src/rsi-receipt-gate.mjs';
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const run=async(edit=()=>{})=>{const x=syntheticInput();edit(x);const {result:r}=await assignedCore().runResearch03('REVIEW-03',JSON.stringify(x));assert.equal(r.receipts.rights.output_sha256,h(r.rights));assert.equal(r.rights.status,'HOLD');return r;};
const observation=(dimension,kind,source,observation_id)=>({dimension,kind,source_refs:[source],observation_id});
function fixture(){
 const ledger=new Map(),route={id:'R1',question_id:'Q1',question:'question',source_refs:['OLD','CURRENT']};
 const project={case_id:'SYN-C',track_id:'SYN-T',subject_id:'SYN-S',routes:[route],sources:{OLD:{},CURRENT:{},OTHER:{}}};
 const rows=[{route_id:'R1',source_refs:[],request_id:'REQ',item_id:'A'}];
 const run=(observations,now,extra=[])=>{const review={counterevidence:['opposing record'],ct046:[{route_id:'R1',question_id:'Q1',observations},...extra]};const ct045=runCt045({project,rows,usable:rows,review,now,ledger});return runCt046({project,review,ct045,usable:rows});};
 return {route,project,run};
}
test('R3R-01 origin standing not changed by role or outcome',async()=>{
 const r=await run(x=>{x.review.progress.role_changed='YES';x.review.outcome='LOST';});
 assert.equal(r.protection.purpose.origin_standing_changed,false);assert.equal(r.rights.origin_standing_change,'NONE_BY_THIS_GATE');assert.equal(r.rights.continuity.historical_questions_not_closed,true);
});
test('R3R-02 receipt holds and matches never revoke or grant actual chair authority',()=>{
 for(const state of ['HOLD','SYNTHETIC_SIGNED_MATCH_ONLY']){const r=receiptVerdict(state,'SYNTHETIC');assert.equal(r.r3_identity_status,'NOT_ASSESSED');assert.equal(r.r3_standing_change,'NONE_BY_THIS_GATE');assert.equal(r.r3_approval,false);assert.equal(r.release_authorized,false);}
});
test('R3R-03 new core does not certify continuity or treat new platform as waiver',async()=>{
 for(let i=0;i<2;i++){const r=await run();assert.equal(r.rights.continuity.state,'LOCAL_INSTANCE_ONLY_DURABLE_RECOVERY_UNVERIFIED');assert.equal(r.rights.continuity.restart_authorizes_clock_reset,false);assert.equal(r.rights.platform_change_is_waiver,false);}
});
test('R3R-04 withdrawal/rest do not waive rights; material draft suppressed, generic guidance remains',async()=>{
 const r=await run(x=>{x.review.reuse.consent='WITHDRAWN';x.review.progress.rest_or_inactivity='YES';x.review.counterevidence=['SYNTHETIC-SENSITIVE-MARKER'];});
 assert.equal(r.draft,null);assert.equal(r.rights.rights_waiver_inferred,false);assert.equal(r.rights.independent_support.material_reused,false);assert.doesNotMatch(JSON.stringify(r.rights.independent_support),/SYNTHETIC-SENSITIVE-MARKER/);assert.equal(r.audit_only.original_counterevidence[0],'SYNTHETIC-SENSITIVE-MARKER');
});
test('R3R-05 unverified consent is not authority to reuse but does not suppress general support',async()=>{
 const r=await run(x=>x.review.reuse={public:'YES'});assert.equal(r.draft,null);assert.equal(r.rights.independent_review_blocked_by_reuse,false);assert.equal(r.rights.independent_support.status,'GENERIC_GUIDANCE_AVAILABLE');assert.ok(r.rights.independent_support.guidance.length);
});
test('R3R-06 stale source rejected yet history and invalid adverse observation retained in audit',()=>{
 const f=fixture();f.run([],'2027-01-01T00:00:00Z');f.route.source_refs=['CURRENT'];
 const stale=f.run([observation('remediation_fulfillment','REMEDY_DELIVERED','OLD','a'),observation('remediation_fulfillment','REMEDY_INDEPENDENT_CHECK','CURRENT','b')],'2027-01-02T00:00:00Z').routes[0];
 assert.equal(stale.vector.remediation_fulfillment.fixture_state,'UNRESOLVED');assert.ok(stale.source_refs.includes('OLD'));assert.equal(stale.audit_only.quarantined_observations[0].original.source_refs[0],'OLD');
 const bad=observation('victim_burden_preserved','PAYMENT_REQUIRED','MISSING','bad');
 const r=f.run([bad],'2027-01-03T00:00:00Z');assert.deepEqual(r.routes[0].audit_only.quarantined_observations[0].original,bad);assert.deepEqual(r.original_counterevidence,['opposing record']);assert.equal(r.routes[0].vector.victim_burden_preserved.fixture_state,'UNRESOLVED');
});
test('R3R-07 provenance requirements explicit without inventing authenticated attribution',async()=>{
 const {rights:r}=await run();for(const k of ['source_record_required','version_required','author_or_approval_subject_required','reference_scope_required','transformation_relation_required'])assert.equal(r.provenance[k],true);assert.equal(r.provenance.external_attribution_verified,false);
});
test('R3R-08 evidence gap is not claimant failure; time/cost unknown not zero',async()=>{
 const r=await run();assert.ok(r.protection.gaps.every(g=>g.result.gap_alone_supports_victim_proof_failure===false));assert.equal(r.rights.controller_gap_is_claimant_failure,false);assert.equal(r.rights.measured_victim_cost,null);assert.equal(r.rights.cost_tracking_status,'UNMEASURED_NOT_ZERO');
});
test('R3R-09 unrelated unbound metadata isolated, valid current observation still evaluated',()=>{
 const f=fixture();f.route.source_refs=['CURRENT','OTHER'];const r=f.run([observation('remediation_fulfillment','REMEDY_DELIVERED','CURRENT','a'),observation('remediation_fulfillment','REMEDY_INDEPENDENT_CHECK','OTHER','b')],'2027-01-02T00:00:00Z',[{route_id:'UNKNOWN',question_id:'QX',observations:[]}]);assert.equal(r.routes[0].vector.remediation_fulfillment.fixture_state,'VERIFIED');assert.equal(r.audit_only.unbound_metadata[0].original.route_id,'UNKNOWN');assert.equal(r.actual_remedy_verified,false);assert.equal(r.routes[0].question_resolved,false);
});
test('R3R-10 current scope fixture match cannot authorize release or legal finding',async()=>{
 const r=await run();for(const k of ['r3_approval','release_authorized','automatic_guilt','automatic_immunity','automatic_enforcement','actual_remedy_verified'])assert.equal(r.rights[k],false);assert.equal(r.rights.total_score,null);assert.equal(r.release_authorized,false);assert.equal(r.filing_authorized,false);
});
