import test from 'node:test';
import assert from 'node:assert/strict';
import {createLitigationSupport} from './litigation-support.mjs';
import {record,citation} from './fixture.mjs';
const run=createLitigationSupport([record]);
const valid={id:'Q-OPEN',question:'Synthetic source access?',controller:'ORG-SYN',access:'NOT_PROVIDED',fact_status:'UNKNOWN',correction:'REPORTED'};
const other={...valid,id:'Q-OTHER'};
const input=issues=>({synthetic:true,role:'ADVOCACY',outcome:'LOST',issues,citations:[{...citation,id:'FAKE'},citation],counterevidence:['Synthetic contrary explanation']});
function verify(issues,held){
 const p=input(issues), x=run(JSON.stringify(p));
 assert.deepEqual(x.rows.map(r=>r.id),['Q-OPEN']);
 assert.equal(x.rows[0].next_action,'PREPARE_CONTROLLER_EXPLANATION_REQUEST');
 assert.equal(x.rows[0].verification_status,'OPEN');
 assert.equal(x.rows[0].adverse_inference,'NOT_ADJUDICATED');
 assert.deepEqual(x.counterevidence,p.counterevidence);
 assert.deepEqual(x.citations.results.map(c=>c.status),['BLOCKED','SYNTHETIC_MATCH_ONLY']);
 assert.equal(x.held_issues.length,held);
 assert.equal(x.issue_review_status,'PARTIAL_ISSUE_QUARANTINE');
 assert.equal(x.filing_authorized,false);assert.equal(x.real_citation_authorized,false);assert.equal(x.total_score,null);
 return x;
}
test('missing controller must not erase independent question',()=>verify([valid,{...other,controller:null}],1));
test('null row must not erase independent question',()=>verify([null,valid],1));
test('unknown state must not erase independent question',()=>verify([{...other,access:'DESTROYED_WITHOUT_PROOF'},valid],1));
test('both duplicate IDs held, independent question preserved',()=>{for(const issues of [[other,valid,{...other,controller:'ORG-X'}],[{...other,controller:'ORG-X'},valid,other]]){const x=verify(issues,2);assert.ok(x.held_issues.every(r=>r.reason==='DUPLICATE_ISSUE_ID'));}});
test('all held is not success; dissent and citations remain',()=>{const x=run(JSON.stringify(input([null])));assert.equal(x.issue_review_status,'NO_VALID_ISSUES');assert.equal(x.rows.length,0);assert.equal(x.held_issues.length,1);assert.equal(x.counterevidence.length,1);assert.equal(x.filing_authorized,false);});
test('rule change remains blocked',()=>assert.throws(()=>run(JSON.stringify({...input([valid]),requested_rule_change:true})),/OUT_OF_SCOPE/));
