import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assignedCore,syntheticInput} from '../examples/central03.mjs';
import {CentralCore} from '../src/agents.mjs';

const task='REVIEW-03';
const hash=s=>createHash('sha256').update(s).digest('hex');
const run=(x,c=assignedCore())=>c.runResearch03(task,JSON.stringify(x));
const review=async edit=>{const x=syntheticInput();edit(x.review,x.core);return (await run(x)).result;};
const state=c=>c.snapshot().tasks[0].state;

test('03 actual core, Python, CAG, VLS, VC and hashed receipts',async()=>{
  const x=syntheticInput(), before=JSON.stringify(x),c=assignedCore();
  const {result:r,receipt}=await run(x,c);
  assert.equal(JSON.stringify(x),before);
  assert.equal(receipt.input_sha256,hash(before));
  assert.equal(receipt.output_sha256,hash(JSON.stringify(r)));
  assert.equal(r.status,'REVIEW_OPEN');
  assert.equal(state(c),'SUCCEEDED');
  for(const k of ['legacy','correction3','guard','protection'])assert.equal(r.receipts[k].status,'SUCCEEDED');
  assert.equal(r.receipts.legacy.adapter_version,'0.2.0-draft');
  assert.equal(r.context.isolation_report.accepted_counts.statements,1);
  assert.equal(r.controller.entries.length,2);
  assert.equal(r.litigation.rows.length,2);
  assert.equal(r.litigation.citations.results[0].status,'SYNTHETIC_MATCH_ONLY');
  assert.equal(r.protection.reviews.length,1);
  assert.match(r.draft,/REQ-1 \/ A/);assert.match(r.draft,/REQ-1 \/ B/);assert.match(r.draft,/SRC-1/);
  assert.equal(r.dispatch,'NOT_SENT');assert.equal(r.total_score,null);
  for(const k of ['production_integration','release_authorized','filing_authorized','source_authenticated','automatic_guilt','automatic_immunity'])assert.equal(r[k],false);
  assert.equal(c.snapshot().external_api_calls,0);
  receipt.status='CHANGED';assert.equal(c.snapshot().tasks[0].receipt.status,'SUCCEEDED');
  await assert.rejects(run(x,c),/NOT_RUNNABLE/);
});
test('03 typed authorization and fixed adapter only',async()=>{
  const c=new CentralCore();
  c.register({id:'a',connection:'LOCAL_ADAPTER_CONFIGURED',layer:'EXECUTION',runtime_ref:'src/project.mjs',capabilities:['LOCAL_RULE_EVALUATION']});
  assert.throws(()=>c.assign({id:task,agent_id:'a',capability:'SYNTHETIC_REVIEW_03'}),/DENIED/);
  c.assign({id:task,agent_id:'a',capability:'LOCAL_RULE_EVALUATION'});
  await assert.rejects(run(syntheticInput(),c),/NOT_SUPPORTED/);
  assert.equal(c.runLocal(task,syntheticInput().core.legacy_project).result.version,'0.2.0-draft');
  assert.throws(()=>assignedCore().runLocal(task,{}),/NOT_SUPPORTED/);
});
test('03 no overlapping execution or suspension bypass',async()=>{
  const c=assignedCore(),p=run(syntheticInput(),c);
  const second=run(syntheticInput(),c);
  c.suspend('LOCAL-03');
  await Promise.all([assert.rejects(p,/SUSPENDED/),assert.rejects(second,/NOT_RUNNABLE/)]);
  assert.equal(state(c),'FAILED');
});
test('03 compact JSON only, no duplicate keys or object accessors',async()=>{
  const raw=JSON.stringify(syntheticInput());
  for(const bad of [{get schema(){throw Error('GETTER_CALLED');}},' '.repeat(2097153),
    raw.replace('"synthetic":true','"synthetic":false,"synthetic":true')]) {
    await assert.rejects(assignedCore().runResearch03(task,bad),/JSON/);
  }
});
test('03 no silent real input, private text or enforcement',async()=>{
  for(const edit of [x=>x.synthetic=false,x=>x.core.project.synthetic=false,x=>x.core.legacy_project.synthetic=false,
    x=>x.review.statements[0].raw_text='synthetic',x=>x.core.project.requested_enforcement=true]){
    const x=syntheticInput();edit(x);await assert.rejects(run(x),/SYNTHETIC|PRIVATE|OUT_OF_SCOPE/);
  }
});
test('03 reject mixed case, track, subject or unbound statement',async()=>{
  for(const key of ['case_id','track_id','subject_id','review_id'])
    await assert.rejects(review(r=>r.statements[0][key]='SYN-OTHER'),/SCOPE|BINDING/);
});
test('03 request content or forged gap map cannot bypass matching',async()=>{
  await assert.rejects(review((r,c)=>c.project.routes[0].question='different'),/MAPPING/);
  await assert.rejects(review(r=>r.gap_flags[0].item_id='Z'),/GAP_BINDING/);
  await assert.rejects(review(r=>r.gap_flags[0].states.availability='AVAILABLE'),/GAP_BINDING/);
});
test('03 withdrawn consent suppresses draft but retains counterevidence',async()=>{
  const r=await review(v=>v.reuse.consent='WITHDRAWN');
  assert.equal(r.status,'REUSE_HELD');assert.equal(r.draft,null);
  assert.equal(r.litigation.counterevidence.length,1);
  assert.equal(r.protection.reuse.block_independent_review,false);
});
test('03 public alone cannot authorize reuse',async()=>{
  const r=await review(v=>v.reuse={public:'YES'});
  assert.equal(r.draft,null);assert.equal(r.protection.reuse.victim_waiver_inferred,false);
});
test('03 VC-06 and purpose stay open after reported win',async()=>{
  const r=await review(v=>{v.outcome='WON';v.progress.litigation_success='YES';});
  const g=r.protection.gaps[1].result;
  assert.ok(g.review_flags.includes('GAP_AS_ADVERSE_BASIS_REVIEW'));
  assert.equal(g.gap_alone_supports_victim_proof_failure,false);
  assert.equal(g.gap_alone_supports_immunity,false);
  assert.equal(r.protection.purpose.purpose_status,'OPEN');
  assert.equal(r.litigation.rows[1].verification_status,'OPEN');
  assert.equal(r.controller.entries[1].claimant_proof_failure,'NOT_INFERRED');
});
test('03 FULL is not authenticated independent access',async()=>{
  const r=await review((v,c)=>c.legacy_project.supplies[0].coverage='FULL');
  assert.equal(r.controller.entries[0].reported_request_state,'PROVIDED');
  assert.equal(r.controller.entries[0].certification,'NOT_CERTIFIED');
  assert.equal(r.protection.gaps[0].result.input_states.availability,'UNKNOWN');
});
test('03 bad evidence and dependents are held, unrelated rebuttal and material remain',async()=>{
  const r=await review(v=>{const s=v.statements[0];
    v.statements.push({...s,id:'S2',source_refs:['MISSING']},{...s,id:'S3',depends_on_items:[{collection:'statements',id:'S2'}]});});
  assert.equal(r.status,'REVIEW_WITH_QUARANTINE');
  assert.deepEqual(r.context.isolation_report.held.map(v=>v.id).sort(),['S2','S3']);
  assert.match(r.context.testimony[0].summary,/돌릴 수 없다/);
  assert.equal(r.audit_only.original_statements.length,3);assert.match(r.draft,/REQ-1/);
});
test('03 different speakers and dissent remain attributable',async()=>{
  const r=await review(v=>v.statements.push({...v.statements[0],id:'S2',speaker_role:'SYNTHETIC_RESPONDENT',summary:'반대 의견'}));
  assert.ok(r.context.testimony[0].requires_human_merge_review);
  assert.equal(r.audit_only.original_statements[1].summary,'반대 의견');
  assert.match(r.audit_only.prior_report.review_nodes_original.independent.disagreement,/dissent/);
});
test('03 blocked citation does not remove valid citation or leak quote to draft',async()=>{
  const r=await review(v=>v.citations.push({...v.citations[0],quote:'FAKE-CITATION'}));
  assert.equal(r.blocked_citations.length,1);assert.equal(r.litigation.citations.results.length,2);
  assert.doesNotMatch(r.draft,/FAKE-CITATION/);assert.equal(r.litigation.counterevidence.length,1);
});
test('03 held review never feeds a draft',async()=>{
  const r=await review((v,c)=>c.mapping.review_routes[0].question_id='WRONG');
  assert.equal(r.draft,null);assert.deepEqual(r.held_routes,['R1']);
  assert.equal(r.context.testimony.length,0);
});
test('03 malformed VC enum fails the task while preserving native stage receipts',async()=>{
  const c=assignedCore(),x=syntheticInput();x.review.reuse.consent=true;
  await assert.rejects(run(x,c),/RESEARCH_GATE_FAILED/);
  assert.equal(state(c),'FAILED');assert.equal(c.snapshot().tasks[0].stage_receipts.legacy.status,'SUCCEEDED');
});
test('03 missing Python does not downgrade to a successful 0.2 result',async()=>{
  const c=assignedCore(),path=process.env.PATH;
  try{process.env.PATH='/nonexistent';await assert.rejects(run(syntheticInput(),c),/CORE_STAGE_FAILED/);}
  finally{process.env.PATH=path;}
  assert.equal(state(c),'FAILED');assert.equal(c.snapshot().tasks[0].stage_receipts.correction3.status,'FAILED');
});
test('03 unauthorized purpose fails closed in the original Python stage',async()=>{
  await assert.rejects(review((v,c)=>c.project.support_reviews[0].purpose='WRONG'),/CORE_STAGE_FAILED/);
});
test('03 missing review map cannot leave a draftable route',async()=>{
  const r=await review((v,c)=>c.mapping.review_routes=[]);
  assert.equal(r.draft,null);assert.equal(r.litigation.rows.length,0);
  assert.deepEqual(r.held_routes,['R1']);
});
test('03 unbound second request is isolated without losing the reviewed first request',async()=>{
  const r=await review((v,c)=>{
    const question='합성 별도 질문';
    c.legacy_project.requests.push({...c.legacy_project.requests[0],id:'REQ-2',question});
    c.project.routes.push({...c.project.routes[0],id:'R2',question,question_id:'SYNTHETIC-QUESTION-B'});
    c.mapping.request_routes.push({request_id:'REQ-2',route_id:'R2'});
  });
  assert.deepEqual(r.held_routes,['R2']);
  assert.equal(r.rows.length,4);assert.equal(r.controller.entries.length,2);
  assert.match(r.draft,/REQ-1/);assert.doesNotMatch(r.draft,/REQ-2|별도 질문/);
  assert.equal(r.litigation.counterevidence.length,1);
});

test('03 VLS registry unavailable preserves unrelated questions and counterevidence',async()=>{
  const r=await review(v=>v.registry=null);
  assert.equal(r.status,'REVIEW_WITH_QUARANTINE');
  assert.equal(r.litigation.citations.registry_status,'REGISTRY_UNAVAILABLE');
  assert.equal(r.blocked_citations.length,1);
  assert.ok(r.blocked_citations[0].reasons.includes('REGISTRY_UNAVAILABLE'));
  assert.equal(r.blocked_citations[0].input_pointer,'/citations/0');
  assert.equal(r.litigation.rows.length,2);
  assert.equal(r.litigation.counterevidence.length,1);
  assert.match(r.draft,/REQ-1/);
  assert.equal(r.filing_authorized,false);
});
test('03 VLS registry unavailable without citations is not clean success',async()=>{
  const r=await review(v=>{delete v.registry;v.citations=[];});
  assert.equal(r.status,'REVIEW_WITH_QUARANTINE');
  assert.equal(r.litigation.citations.registry_status,'REGISTRY_UNAVAILABLE');
  assert.equal(r.litigation.rows.length,2);
});
test('03 VLS one malformed counterevidence retains valid evidence and questions',async()=>{
  const r=await review(v=>v.counterevidence.push(null));
  assert.equal(r.status,'REVIEW_WITH_QUARANTINE');
  assert.equal(r.litigation.counterevidence.length,1);
  assert.equal(r.litigation.held_counterevidence[0].input_pointer,'/counterevidence/1');
  assert.equal(r.litigation.rows.length,2);
  assert.equal(r.audit_only.original_counterevidence[1],null);
});
test('03 VLS all malformed evidence is unresolved, not absence of evidence',async()=>{
  const r=await review(v=>v.counterevidence=[null,0]);
  assert.equal(r.status,'REVIEW_WITH_QUARANTINE');
  assert.equal(r.litigation.counterevidence_review_status,'NO_VALID_COUNTEREVIDENCE_REVIEW_REQUIRED');
  assert.equal(r.litigation.held_counterevidence.length,2);
  assert.ok(r.litigation.held_counterevidence.every(x=>x.verification_status==='OPEN'));
  assert.match(r.draft,/검토 보류 2건/);
  assert.equal(r.total_score,null);
});
