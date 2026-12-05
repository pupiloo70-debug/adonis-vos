import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticValidator} from './caselaw-validator.mjs';
import {createLitigationSupport} from './litigation-support.mjs';
import {record,citation} from './fixture.mjs';
const badRecord={...record,id:'SYNTH-BAD'};
const badCitation={...citation,id:'SYNTH-BAD'};
function verify(r,c=badCitation,extra=[]){
 const x=createSyntheticValidator([record,r,...extra])([c,citation]);
 assert.deepEqual(x.results.map(v=>v.status),['BLOCKED','SYNTHETIC_MATCH_ONLY']);
 assert.equal(x.real_citation_authorized,false);assert.equal(x.total_score,null);assert.equal(x.legal_liability,'NOT_ADJUDICATED');
}
test('numeric full text cannot crash sibling',()=>verify({...badRecord,text:42}));
test('object full text cannot crash sibling',()=>verify({...badRecord,text:{content:record.text}}));
test('missing proposition on both sides cannot match',()=>verify({...badRecord,proposition:undefined},{...badCitation,proposition:undefined}));
test('blank proposition on both sides cannot match',()=>verify({...badRecord,proposition:' '},{...badCitation,proposition:' '}));
test('required dissent missing on both sides cannot match',()=>verify({...badRecord,dissent:undefined},{...badCitation,dissent:undefined}));
test('nonboolean dissent requirement cannot silently bypass',()=>verify({...badRecord,dissentRequired:null},{...badCitation,dissent:undefined}));
test('missing citation identifier cannot match malformed record',()=>verify({...badRecord,id:undefined},{...badCitation,id:undefined}));
test('null unrelated registry row cannot destroy valid matches',()=>verify({...badRecord,text:'bad'},badCitation,[null]));
test('valid no-dissent synthetic registry remains usable',()=>{const x=createSyntheticValidator([{...record,dissentRequired:false,dissent:undefined}])([{...citation,dissent:undefined}]);assert.equal(x.results[0].status,'SYNTHETIC_MATCH_ONLY')});
test('VLS preserves controller inquiry and contrary evidence on malformed citation source',()=>{
 const p={synthetic:true,role:'ADVOCACY',outcome:'LOST',issues:[{id:'Q-SYN',question:'Synthetic record access?',controller:'ORG-SYN',access:'NOT_PROVIDED',fact_status:'UNKNOWN',correction:'REPORTED'}],citations:[badCitation,citation],counterevidence:['Synthetic alternative explanation']};
 const out=createLitigationSupport([record,{...badRecord,text:42}])(JSON.stringify(p));
 assert.deepEqual(out.citations.results.map(v=>v.status),['BLOCKED','SYNTHETIC_MATCH_ONLY']);assert.equal(out.rows[0].verification_status,'OPEN');assert.equal(out.rows[0].next_action,'PREPARE_CONTROLLER_EXPLANATION_REQUEST');assert.deepEqual(out.counterevidence,p.counterevidence);assert.equal(out.rows[0].adverse_inference,'NOT_ADJUDICATED');assert.equal(out.filing_authorized,false);assert.equal(out.total_score,null);
});
