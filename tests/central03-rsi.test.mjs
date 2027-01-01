import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {provisionSyntheticRsiStore} from '../src/rsi-trust-store.mjs';
import {CentralCore} from '../src/agents.mjs';
import {syntheticInput,assignedCore} from '../examples/central03.mjs';
import {receiptSigningBytes} from '../src/rsi-receipt-gate.mjs';
const h=s=>createHash('sha256').update(s).digest('hex');
const task='RSI-REVIEW';
const input=()=>JSON.stringify(syntheticInput());
const dirs=[];test.after(()=>{for(const d of dirs)rmSync(d,{recursive:true,force:true});});
function setup(){
 const key=generateKeyPairSync('ed25519'),raw=key.publicKey.export({format:'der',type:'spki'}).subarray(-32);
 const fingerprint=h(raw),now=Date.now();
 const policy={schema:'RSI-SYNTHETIC-TRUST/1',valid_until_ms:now+600000,keys:[{reviewer_id:'SYN-R2',fingerprint,public_key_hex:raw.toString('hex'),role:'SYNTHETIC_R2_RECEIPT_REVIEWER',valid_from_ms:now-60000,valid_until_ms:now+600000,revoked:false}]};
 const dir=mkdtempSync(join(tmpdir(),'sgp-rsi-'));dirs.push(dir);const path=join(dir,'trust.db');const {store_id}=provisionSyntheticRsiStore(path);assert.ok(store_id);const c=new CentralCore({syntheticRsiPolicy:policy,syntheticRsiStore:{path,store_id}});
 c.register({id:'SYN-EXEC',connection:'LOCAL_ADAPTER_CONFIGURED',layer:'EXECUTION',runtime_ref:'src/research03.mjs',capabilities:['SYNTHETIC_REVIEW_03']});
 c.assign({id:task,agent_id:'SYN-EXEC',capability:'SYNTHETIC_REVIEW_03'});
 const response=(challenge,edit=()=>{})=>{
   const payload={challenge:structuredClone(challenge),reviewer_id:'SYN-R2',key_fingerprint:fingerprint,observation:{execution_mode:'SYNTHETIC_LOCAL_RERUN',input_sha256:challenge.input_sha256,output_sha256:challenge.output_sha256,stage_receipts_sha256:challenge.stage_receipts_sha256,environment_sha256:challenge.environment_sha256}};
   edit(payload);
   return JSON.stringify({payload,signature:sign(null,receiptSigningBytes(payload),key.privateKey).toString('base64')});
 };
 return {c,policy,fingerprint,response};
}
test('central RSI01 default path executes gate and holds without authenticated policy; questions survive',async()=>{
 const c=assignedCore();const {result,receipt,rsi}=await c.runResearch03('REVIEW-03',input());
 assert.equal(receipt.status,'SUCCEEDED');assert.equal(receipt.rsi_gate.status,'HOLD');assert.equal(rsi.gate.reason,'TRUST_POLICY_UNCONFIGURED');assert.equal(rsi.challenge,null);assert.equal(result.litigation.rows.length,2);assert.equal(result.litigation.counterevidence.length,1);assert.equal(result.total_score,null);
 const verdict=c.verifyResearch03Receipt('REVIEW-03',JSON.stringify({independent_verified:true,independent_receipt:'self declaration',status:'RESOLVED_LOCAL'}));
 assert.equal(verdict.status,'HOLD');assert.equal(verdict.rti_state,'HOLD');assert.equal(c.snapshot().tasks[0].rsi.attempts.length,1);
});
test('central RSI02 actual runtime-bound challenge, matching signature, replay and audit lineage',async()=>{
 const f=setup();const raw=input(), {result,receipt,rsi}=await f.c.runResearch03(task,raw); const c=rsi.challenge;
 assert.ok(c,'clean committed runtime observation required for integration test');
 assert.equal(c.input_sha256,h(raw));assert.equal(c.output_sha256,h(JSON.stringify(result)));assert.equal(c.stage_receipts_sha256,h(JSON.stringify(result.receipts)));assert.match(c.commit,/^[0-9a-f]{40}$/);assert.match(c.tree,/^[0-9a-f]{40}$/);assert.match(c.manifest_sha256,/^[0-9a-f]{64}$/);
 const forged=f.response(c,p=>p.observation.input_sha256='0'.repeat(64));
 assert.equal(f.c.verifyResearch03Receipt(task,forged).reason,'OBSERVATION_MISMATCH');
 const good=f.response(c);
 const verdict=f.c.verifyResearch03Receipt(task,good);
 assert.equal(verdict.status,'SYNTHETIC_SIGNED_MATCH_ONLY');assert.equal(verdict.rti_state,'HOLD');assert.equal(verdict.independent_execution_verified,false);assert.equal(verdict.r3_approval,false);
 assert.equal(f.c.verifyResearch03Receipt(task,good).reason,'RECEIPT_REPLAY');
 let snap=f.c.snapshot().tasks[0];assert.equal(snap.rsi.attempts.length,3);assert.equal(snap.rsi.attempts[0].verdict.reason,'OBSERVATION_MISMATCH');assert.equal(snap.rsi.attempts[1].input_sha256,h(good));assert.equal(snap.rsi.attempts[2].verdict.reason,'RECEIPT_REPLAY');
 snap.rsi.gate.status='RESOLVED_LOCAL';assert.equal(f.c.snapshot().tasks[0].rsi.gate.status,'SYNTHETIC_SIGNED_MATCH_ONLY');assert.equal(receipt.rsi_gate.status,'HOLD');
});
test('central RSI03 previous signed receipt cannot bind a second execution even with same trusted key',async()=>{
 const f=setup();const first=await f.c.runResearch03(task,input());assert.ok(first.rsi.challenge);
 const previous=f.response(first.rsi.challenge);
 f.c.assign({id:'RSI-SECOND',agent_id:'SYN-EXEC',capability:'SYNTHETIC_REVIEW_03'});
 const second=await f.c.runResearch03('RSI-SECOND',input());assert.ok(second.rsi.challenge);
 assert.notEqual(first.rsi.challenge.nonce,second.rsi.challenge.nonce);
 assert.equal(f.c.verifyResearch03Receipt('RSI-SECOND',previous).reason,'CHALLENGE_BINDING_MISMATCH');
});
test('central RSI04 trusted configuration immutable to caller and revocation removes live match',async()=>{
 const f=setup();f.policy.keys[0].revoked=true; // constructor must have cloned
 const {rsi}=await f.c.runResearch03(task,input());assert.ok(rsi.challenge);
 const good=f.response(rsi.challenge);
 assert.equal(f.c.verifyResearch03Receipt(task,good).status,'SYNTHETIC_SIGNED_MATCH_ONLY');
 f.c.revokeSyntheticRsiKey(f.fingerprint);
 const s=f.c.snapshot().tasks[0].rsi;assert.equal(s.gate.status,'HOLD');assert.equal(s.gate.reason,'TRUST_POLICY_CHANGED');assert.equal(s.attempts[0].verdict.status,'SYNTHETIC_SIGNED_MATCH_ONLY');
});
test('central RSI05 revocation before response makes signed challenge invalid',async()=>{
 const f=setup();const {rsi}=await f.c.runResearch03(task,input());assert.ok(rsi.challenge);
 f.c.revokeSyntheticRsiKey(f.fingerprint);
 assert.equal(f.c.verifyResearch03Receipt(task,f.response(rsi.challenge)).reason,'TRUST_POLICY_CHANGED');
});
test('central RSI06 failed or suspended tasks cannot verify receipts',async()=>{
 const f=setup();assert.throws(()=>f.c.verifyResearch03Receipt(task,'{}'),/RSI_TASK_NOT_ELIGIBLE/);
 await assert.rejects(f.c.runResearch03(task,'invalid'));assert.throws(()=>f.c.verifyResearch03Receipt(task,'{}'),/RSI_TASK_NOT_ELIGIBLE/);
 const g=setup();await g.c.runResearch03(task,input());g.c.suspend('SYN-EXEC');assert.throws(()=>g.c.verifyResearch03Receipt(task,'{}'),/RSI_TASK_NOT_ELIGIBLE/);
});
test('central RSI07 0.2 remains default with no receipt gate authority',()=>{
 const c=new CentralCore();
 c.register({id:'legacy',connection:'LOCAL_ADAPTER_CONFIGURED',layer:'EXECUTION',runtime_ref:'src/project.mjs',capabilities:['LOCAL_RULE_EVALUATION']});
 c.assign({id:'02',agent_id:'legacy',capability:'LOCAL_RULE_EVALUATION'});
 const {result,receipt}=c.runLocal('02',syntheticInput().core.legacy_project);
 assert.equal(result.version,'0.2.0-draft');assert.equal(receipt.rsi_gate,undefined);assert.throws(()=>c.verifyResearch03Receipt('02','{}'),/RSI_TASK_NOT_ELIGIBLE/);
});

test('central RSI08 historical RTI self-declaration reproduced but cannot resolve the new active path',async()=>{
 const legacy=fileURLToPath(new URL('../research/2026-12-04-friday-regression/candidate/rti/recursive_policy.py',import.meta.url));
 const code="import importlib.util,sys; s=importlib.util.spec_from_file_location('historic_rti',sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(m.transition('AWAITING_INDEPENDENT_REVIEW','RESOLVED_LOCAL',evidence={'independent_receipt':'self-declared','independent_verified':True,'same_case_pass':True,'regression_pass':True,'conflict_pass':True,'no_material_conflict':True}))";
 const prior=spawnSync('python3',['-I','-B','-c',code,legacy],{encoding:'utf8',timeout:5000});
 assert.equal(prior.status,0);assert.equal(prior.stdout.trim(),'RESOLVED_LOCAL');
 const c=assignedCore();await c.runResearch03('REVIEW-03',input());
 const result=c.verifyResearch03Receipt('REVIEW-03',JSON.stringify({independent_receipt:'self-declared',independent_verified:true,same_case_pass:true,regression_pass:true,conflict_pass:true,no_material_conflict:true}));
 assert.equal(result.rti_state,'HOLD');assert.equal(result.resolved_local,false);
});
