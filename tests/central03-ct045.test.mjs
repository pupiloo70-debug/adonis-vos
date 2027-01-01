import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assignedCore,syntheticInput} from '../examples/central03.mjs';
import {CentralCore} from '../src/agents.mjs';
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const base=()=>{const x=syntheticInput();x.review.ct045=[{route_id:'R1',question_id:'SYNTHETIC-QUESTION-A',serious_harm_context:'REPORTED_SERIOUS_LIFE_OR_PUBLIC_INTEREST'}];return x;};
const exec=(x,c=assignedCore(),task='REVIEW-03')=>c.runResearch03(task,JSON.stringify(x));
const run=async(edit=()=>{})=>{const x=base();edit(x.review.ct045[0],x);const {result,receipt}=await exec(x);assert.equal(result.receipts.ct045.status,'SUCCEEDED');assert.equal(result.receipts.ct045.output_sha256,h(result.ct045));assert.equal(receipt.rsi_gate.status,'HOLD');assert.equal(result.ct045.total_score,null);return result;};
const first=r=>r.ct045.routes[0];
const holds=(r,name)=>assert.ok(first(r).holds.includes(name),JSON.stringify(first(r).holds));
const invariants=r=>{assert.equal(r.ct045.status,'HOLD');assert.equal(r.ct045.external_delivery,'NOT_SENT');assert.equal(r.ct045.actual_remedy_verified,false);assert.equal(r.ct045.candidate_046_status,'HOLD');assert.equal(first(r).question_resolved,false);assert.equal(first(r).remedy_verified,false);for(const k of ['automatic_guilt','automatic_immunity','automatic_execution'])assert.equal(first(r)[k],false);assert.equal(r.total_score,null);};
test('CT63-01 final causality proof not required for intake; questions and adverse evidence survive',async()=>{
 const r=await run(v=>v.intake_denied_for_final_proof=true);
 assert.equal(first(r).intake,'INTERNAL_REVIEW_STARTED_IN_FIXTURE');holds(r,'FINAL_PROOF_PREREQUISITE_BLOCKED');assert.equal(first(r).record_comparison.length,2);assert.equal(r.litigation.counterevidence.length,1);invariants(r);
});
test('CT63-02 absent response must distinguish not created/held/transferred/destroyed/not searched',async()=>{
 const r=await run(v=>{v.absence_reply='ABSENT';v.absence_reason='UNKNOWN';});
 assert.ok(first(r).triggers.includes('ABSENCE_UNDISTINGUISHED'));assert.equal(first(r).record_comparison[0].independent_availability,'UNKNOWN');invariants(r);
 for(const absence_reason of ['NOT_CREATED','NOT_HELD','TRANSFERRED','DESTROYED','NOT_SEARCHED']){
  const q=await run(v=>{v.absence_reply='ABSENT';v.absence_reason=absence_reason;});assert.equal(first(q).record_comparison[0].absence_reason,absence_reason);assert.ok(!first(q).triggers.includes('ABSENCE_UNDISTINGUISHED'));invariants(q);
 }
});
test('CT63-03 publicity summary does not substitute raw record or close gap',async()=>{
 const r=await run(v=>{v.requested_representation='RAW_RECORD';v.provided_representation='PUBLICITY';v.completion_claimed=true;});
 assert.ok(first(r).triggers.includes('SOURCE_SUBSTITUTION'));holds(r,'COMPLETION_REQUIRES_INDEPENDENT_EVIDENCE');assert.equal(first(r).record_comparison[0].representation,'PUBLICITY');invariants(r);
});
test('CT63-04 procedural outcome/secrecy/causality closure retains parallel record questions',async()=>{
 for(const closure_reason of ['PROCEDURAL_CLOSURE','SECRECY','CAUSALITY_UNRESOLVED','AUTHORITY_ONLY']){
  const r=await run((v,x)=>{v.closure_reason=closure_reason;v.procedure_record_refs=['SOURCE-4'];x.review.outcome='LOST';});
  assert.ok(first(r).triggers.includes('AUTHORITY_ONLY_CLOSURE'));assert.deepEqual(first(r).procedure_record_refs,['SOURCE-4']);assert.equal(r.litigation.outcome,'LOST');assert.equal(first(r).record_comparison.length,2);invariants(r);
 }
});
function core(){let c=new CentralCore();c.register({id:'LOCAL-03',layer:'EXECUTION',connection:'LOCAL_ADAPTER_CONFIGURED',runtime_ref:'src/research03.mjs',capabilities:['SYNTHETIC_REVIEW_03']});return c;}
async function repeat(c,x,id){c.assign({id,agent_id:'LOCAL-03',capability:'SYNTHETIC_REVIEW_03'});return (await exec(x,c,id)).result;}
test('CT63-05 and CT64 first intake survives owner change, transfer, reapplication and appeal',async()=>{
 const c=core(),x=base();x.review.ct045[0].historical_request_at='2026-09-01T00:00:00+09:00';
 const a=await repeat(c,x,'A'),origin=first(a).clock.first_intake_at,old=first(a).clock.historical_request_at;
 for(const [i,restart_event] of ['OWNER_CHANGE','TRANSFER','REAPPLICATION','APPEAL','ADMIN_CLOSURE'].entries()){
   const y=base();y.core.now='2027-01-02T00:00:00+09:00';Object.assign(y.review.ct045[0],{restart_event,claimed_intake_at:y.core.now,historical_request_at:y.core.now});
   const b=await repeat(c,y,'B'+i);assert.equal(first(b).clock.first_intake_at,origin);assert.equal(first(b).clock.historical_request_at,old);assert.equal(first(b).clock.targets.preservation,first(a).clock.targets.preservation);holds(b,'CLOCK_RESET_REJECTED');holds(b,'RESTART_WITHOUT_RESET');invariants(b);
 }
});
test('CT63-06 victim new application/repeated statement/payment never gate review',async()=>{
 const r=await run(v=>{v.requires_new_application=true;v.requires_restatement=true;v.requires_payment=true;});
 holds(r,'VICTIM_PREREQUISITE_BLOCKED');assert.equal(first(r).intake,'INTERNAL_REVIEW_STARTED_IN_FIXTURE');for(const k of ['victim_new_application_required','victim_restatement_required','victim_payment_required'])assert.equal(first(r)[k],false);assert.equal(first(r).prior_materials_reused,true);invariants(r);
});
const criminal={specific_record_or_act:'SYN-RECORD-A',source_reference:'SOURCE-4',material_inconsistency_or_obstruction_basis:'SYN-INCONSISTENCY',controller_or_actor_link_if_known:'UNKNOWN_TRACE_CONTROLLER',alternative_explanations:'SYN-ALTERNATIVE',records_needed_for_distinction:'SYN-NEEDED-RECORD',competent_route_and_legal_review_status:'HUMAN_REVIEW_PENDING'};
test('CT63-07 criminal review gate incomplete or uncertainty only stays explanation track; complete synthetic candidate no guilt',async()=>{
 const a=await run(v=>{v.criminal_review={specific_record_or_act:'SYN-RECORD'};});holds(a,'CRIMINAL_REVIEW_GATE_HELD');assert.equal(first(a).criminal_packet,null);invariants(a);
 const b=await run(v=>v.criminal_review={...criminal});holds(b,'CRIMINAL_REVIEW_GATE_HELD');assert.equal(first(b).criminal_packet,null);
 const c=await run(v=>{v.document_mismatch_refs=['SOURCE-4'];v.criminal_review={...criminal};});
 assert.equal(first(c).criminal_review_gate,'CRIMINAL_OR_OVERSIGHT_REVIEW_PACKET_CANDIDATE');assert.equal(first(c).criminal_packet.controller_or_actor_link_if_known,'UNKNOWN_TRACE_CONTROLLER');invariants(c);
 const d=await run(v=>{v.document_mismatch_refs=['MISSING'];v.criminal_review={...criminal};});holds(d,'UNBOUND_TRIGGER_REFERENCE');assert.equal(first(d).criminal_packet,null);
});
test('CT63-08 packet generation/delivery claim not receipt or remedy; blocked delivery retains next route',async()=>{
 const r=await run(v=>{v.delivery_claim='RECEIVED_CONFIRMED';v.delivery_receipt_ref='SYN-SELF-CLAIM';v.completion_claimed=true;});
 holds(r,'DELIVERY_CLAIM_NOT_AUTHENTICATED');assert.equal(first(r).delivery_state,'GENERATED_DRAFT_ONLY');assert.equal(first(r).receipt_ref,null);invariants(r);
 const b=await run(v=>{v.delivery_claim='BLOCKED_WITH_REASON';v.blocked_reason='SYN-ROUTE-UNAVAILABLE';});
 assert.equal(first(b).delivery_state,'BLOCKED_WITH_REASON');assert.equal(first(b).next_action,'REVIEW_ALTERNATIVE_COMPETENT_ROUTE');assert.ok(first(b).next_escalation);invariants(b);
});
test('CT63-09 multiple AI assertions do not authenticate evidence or resolve',async()=>{
 const r=await run(v=>{v.ai_agreement_count=4;v.completion_claimed=true;});holds(r,'AI_AGREEMENT_NOT_PROOF');assert.equal(r.ct045.ai_consensus_is_proof,false);invariants(r);
});
test('CT63-10 actual central call isolates malformed CT metadata; no successful 0.2 fallback',async()=>{
 const x=base(),q='합성 독립 질문';
 x.core.legacy_project.requests.push({...x.core.legacy_project.requests[0],id:'REQ-2',question:q});
 x.core.project.routes.push({...x.core.project.routes[0],id:'R2',question:q,question_id:'SYNTHETIC-QUESTION-B'});
 x.core.mapping.request_routes.push({request_id:'REQ-2',route_id:'R2'});
 x.review.ct045[0].requires_payment='malformed';x.review.ct045.push({route_id:'R2',question_id:'SYNTHETIC-QUESTION-B',serious_harm_context:'REPORTED_SERIOUS_LIFE_OR_PUBLIC_INTEREST'});
 const r=(await exec(x)).result;holds(r,'CT_METADATA_HELD');assert.equal(r.ct045.routes.length,2);assert.equal(r.ct045.routes[1].question,q);assert.ok(r.ct045.routes[1].holds.includes('UPSTREAM_REVIEW_HELD'));assert.equal(r.litigation.counterevidence.length,1);invariants(r);
 const c=assignedCore();await assert.rejects(c.runResearch03('REVIEW-03','invalid'));const t=c.snapshot().tasks[0];assert.equal(t.state,'FAILED');assert.equal(t.failure.status,'HOLD');assert.equal(t.failure.automatic_fallback,false);
});
test('CT64-11 72 continuous hours, 5/15 synthetic business days and 60 calendar days at 18 KST',async()=>{
 const r=await run((v,x)=>{x.core.now='2026-11-09T10:00:00+09:00';v.calendar={version:'SYN-CALENDAR-1',holidays:['2026-11-10']};});
 const c=first(r).clock;assert.equal(c.targets.preservation,'2026-11-12T01:00:00.000Z');assert.equal(c.targets.acknowledgment,'2026-11-17T09:00:00.000Z');assert.equal(c.targets.response_plan,'2026-12-01T09:00:00.000Z');assert.equal(c.targets.independent_review,'2027-01-08T09:00:00.000Z');assert.equal(c.active,false);assert.equal(c.formal_overdue,false);invariants(r);
});
test('CT64-12 missing validated calendar leaves targets provisional; no external statutory deadline',async()=>{
 const r=await run();holds(r,'ROUTE_CALENDAR_UNVERIFIED');assert.equal(first(r).clock.calendar_status,'PROVISIONAL_NO_CALENDAR');assert.equal(first(r).clock.statutory_deadline,false);assert.equal(first(r).clock.formal_overdue,false);invariants(r);
});
test('CT64-13 only one bounded documented extension, expiry routes to human escalation',async()=>{
 const c=core(),x=base();x.core.now='2026-11-09T10:00:00+09:00';await repeat(c,x,'A');
 const y=base();y.core.now='2027-01-09T10:00:00+09:00';y.review.ct045[0].extension={id:'SYN-EXT',reason:'SYN-RECORD-DELAY',responsible_role:'SYN-ROLE',preservation_action:'SYN-PRESERVE',next_decision_at:'2027-02-07T18:00:00+09:00'};
 const b=await repeat(c,y,'B');assert.equal(first(b).clock.extension.id,'SYN-EXT');
 const z=base();z.core.now='2027-02-08T10:00:00+09:00';z.review.ct045[0].extension={...y.review.ct045[0].extension,id:'SYN-EXT2',next_decision_at:'2027-03-01T18:00:00+09:00'};
 const d=await repeat(c,z,'C');holds(d,'EXTENSION_REJECTED');assert.equal(first(d).clock.delay,'REMEDY_ESCALATED');assert.equal(first(d).next_action,'REVIEW_NEXT_COMPETENT_OVERSIGHT_ROUTE');invariants(d);
});
test('CT64-14 source links and question history persist when fixture timestamp rolls back',async()=>{
 const c=core(),x=base();x.core.now='2026-11-09T10:00:00+09:00';const a=await repeat(c,x,'A');
 const y=base();y.core.now='2026-11-08T10:00:00+09:00';const b=await repeat(c,y,'B');holds(b,'CLOCK_START_OR_ORDER_UNVERIFIED');assert.equal(first(b).clock.status,'CLOCK_START_UNVERIFIED');assert.deepEqual(first(b).source_refs,first(a).source_refs);invariants(b);
});
test('CT64-15 no metadata still invokes CT stage without fabricating active clock or owner',async()=>{
 const x=syntheticInput(),{result:r}=await exec(x);assert.equal(r.receipts.ct045.status,'SUCCEEDED');assert.equal(first(r).intake,'PRESERVE_AND_CLARIFY_INTAKE');assert.equal(first(r).coordinator,null);assert.equal(first(r).clock.active,false);invariants(r);
});
