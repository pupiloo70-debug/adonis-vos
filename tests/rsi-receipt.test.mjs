import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {parseSyntheticPolicy,issueChallenge,checkReceipt,receiptSigningBytes} from '../src/rsi-receipt-gate.mjs';
const now=1800000000000;
const runtime={commit:'a'.repeat(40),tree:'b'.repeat(40),manifest_sha256:'1'.repeat(64),environment_sha256:'c'.repeat(64)};
const hash=s=>createHash('sha256').update(s).digest('hex');
function key(reviewer_id='SYN-R2'){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'der',type:'spki'}).subarray(-32);
 return {privateKey,record:{reviewer_id,public_key_hex:raw.toString('hex'),fingerprint:hash(raw),role:'SYNTHETIC_R2_RECEIPT_REVIEWER',valid_from_ms:now-1000,valid_until_ms:now+600000,revoked:false}};
}
function fixture(editPolicy=()=>{},reviewer='SYN-R2'){
 const k=key(reviewer), p={schema:'RSI-SYNTHETIC-TRUST/1',keys:[k.record],valid_until_ms:now+600000};editPolicy(p);
 const policy=parseSyntheticPolicy(p);
 const {challenge,gate}=issueChallenge({policy,runtime,taskId:'REVIEW-03',executorId:'SYN-EXEC',inputSha:'d'.repeat(64),outputSha:'e'.repeat(64),stageReceiptsSha:'f'.repeat(64),now});
 const payload={challenge:structuredClone(challenge),reviewer_id:k.record.reviewer_id,key_fingerprint:k.record.fingerprint,observation:{execution_mode:'SYNTHETIC_LOCAL_RERUN',input_sha256:challenge.input_sha256,output_sha256:challenge.output_sha256,stage_receipts_sha256:challenge.stage_receipts_sha256,environment_sha256:challenge.environment_sha256}};
 return {k,policy,challenge,gate,payload,check:(raw,extra={})=>checkReceipt({policy,challenge,raw,runtime,now,...extra})};
}
const signed=(p,k)=>JSON.stringify({payload:p,signature:sign(null,receiptSigningBytes(p),k).toString('base64')});
const hold=(r,reason)=>{assert.equal(r.status,'HOLD');assert.equal(r.reason,reason);assert.equal(r.resolved_local,false);assert.equal(r.release_authorized,false);assert.equal(r.external_r2_verified,false);assert.equal(r.total_score,null);};
test('RSI01 default no policy cannot issue a challenge or release',()=>{const r=issueChallenge({policy:null,runtime,now});hold(r.gate,'TRUST_POLICY_UNCONFIGURED');assert.equal(r.challenge,null);});
test('RSI02 missing runtime observation holds',()=>{const f=fixture();hold(issueChallenge({policy:f.policy,runtime:null,now}).gate,'RUNTIME_OBSERVATION_UNAVAILABLE');});
test('RSI03 expired policy holds',()=>{const f=fixture();hold(issueChallenge({policy:f.policy,runtime,now:now+600000}).gate,'TRUST_POLICY_EXPIRED');});
test('RSI04 matching Ed25519 proof is synthetic only, never RESOLVED_LOCAL',()=>{const f=fixture();const r=f.check(signed(f.payload,f.k.privateKey));assert.equal(r.status,'SYNTHETIC_SIGNED_MATCH_ONLY');for(const k of ['independent_execution_verified','external_r2_verified','real_identity_verified','r3_approval','release_authorized','resolved_local','automatic_guilt','automatic_immunity'])assert.equal(r[k],false);assert.equal(r.total_score,null);});
test('RSI05 self declared success is held',()=>{const f=fixture();hold(f.check(JSON.stringify({status:'RESOLVED_LOCAL',verified:true})),'INVALID_RECEIPT');});
test('RSI06 signature mutation is held',()=>{const f=fixture();const a=JSON.parse(signed(f.payload,f.k.privateKey));a.signature=Buffer.alloc(64).toString('base64');hold(f.check(JSON.stringify(a)),'SIGNATURE_INVALID');});
test('RSI07 unknown key cannot bootstrap trust',()=>{const f=fixture(),k=key('SYN-OTHER');f.payload.reviewer_id=k.record.reviewer_id;f.payload.key_fingerprint=k.record.fingerprint;hold(f.check(signed(f.payload,k.privateKey)),'UNTRUSTED_REVIEWER');});
test('RSI08 trusted identity with wrong key is forged',()=>{const f=fixture();hold(f.check(signed(f.payload,key().privateKey)),'SIGNATURE_INVALID');});
test('RSI09 self-review by executor is prohibited',()=>{const f=fixture(()=>{},'SYN-EXEC');hold(f.check(signed(f.payload,f.k.privateKey)),'REVIEWER_NOT_DISTINCT');});
test('RSI10 missing reviewer role cannot configure trust',()=>{assert.throws(()=>fixture(p=>delete p.keys[0].role),/RSI_INVALID_POLICY_KEY/);});
test('RSI11 duplicate key or reviewer cannot configure trust',()=>{assert.throws(()=>fixture(p=>p.keys.push({...p.keys[0],reviewer_id:'SYN-OTHER'})),/RSI_INVALID_POLICY_KEY/);assert.throws(()=>fixture(p=>p.keys.push(key().record)),/RSI_INVALID_POLICY_KEY/);});
test('RSI12 revoked key holds even with valid signature',()=>{const f=fixture(p=>p.keys[0].revoked=true);hold(f.check(signed(f.payload,f.k.privateKey)),'KEY_REVOKED_OR_EXPIRED');});
test('RSI13 expired reviewer key holds',()=>{const f=fixture(p=>p.keys[0].valid_until_ms=now);hold(f.check(signed(f.payload,f.k.privateKey)),'KEY_REVOKED_OR_EXPIRED');});
test('RSI14 not-yet-valid reviewer key holds',()=>{const f=fixture(p=>p.keys[0].valid_from_ms=now+1);hold(f.check(signed(f.payload,f.k.privateKey)),'KEY_REVOKED_OR_EXPIRED');});
test('RSI15 challenge expiry and clock rollback hold',()=>{const f=fixture(),r=signed(f.payload,f.k.privateKey);hold(f.check(r,{now:now+300000}),'CHALLENGE_EXPIRED_OR_CLOCK_INVALID');hold(f.check(r,{now:now-1}),'CHALLENGE_EXPIRED_OR_CLOCK_INVALID');});
for(const field of ['commit','tree','manifest_sha256','environment_sha256','input_sha256','output_sha256','stage_receipts_sha256','task_id','executor_id','nonce','purpose','scope','policy_sha256']){
 test('RSI binding rejects changed '+field,()=>{const f=fixture();f.payload.challenge[field]='wrong';hold(f.check(signed(f.payload,f.k.privateKey)),'CHALLENGE_BINDING_MISMATCH');});
}
test('RSI28 alternate runtime rejected',()=>{const f=fixture();hold(f.check(signed(f.payload,f.k.privateKey),{runtime:{...runtime,commit:'x'}}),'RUNTIME_BINDING_MISMATCH');});
test('RSI29 policy revocation after issuance invalidates challenge',()=>{const f=fixture();f.policy.keys[0].revoked=true;hold(f.check(signed(f.payload,f.k.privateKey)),'TRUST_POLICY_CHANGED');});
test('RSI30 consumed challenge rejects replay',()=>{const f=fixture();hold(f.check(signed(f.payload,f.k.privateKey),{consumed:true}),'RECEIPT_REPLAY');});
test('RSI31 fresh nonce prevents replay across executions',()=>{const f=fixture(),g=fixture();assert.notEqual(f.challenge.nonce,g.challenge.nonce);hold(g.check(signed(f.payload,f.k.privateKey)),'CHALLENGE_BINDING_MISMATCH');});
test('RSI32 signed statement without observation is not sufficient',()=>{const f=fixture();f.payload.observation.execution_mode='DECLARED_ONLY';hold(f.check(signed(f.payload,f.k.privateKey)),'OBSERVATION_REQUIRED');});
test('RSI33 signed mismatched observation is held',()=>{const f=fixture();f.payload.observation.output_sha256='0'.repeat(64);hold(f.check(signed(f.payload,f.k.privateKey)),'OBSERVATION_MISMATCH');});
test('RSI34 duplicate keys or noncanonical envelope rejected',()=>{const f=fixture();let s=signed(f.payload,f.k.privateKey);hold(f.check(s.replace('"payload":','"payload":null,"payload":')),'INVALID_RECEIPT');hold(f.check(' '+s),'INVALID_RECEIPT');});
test('RSI35 unknown approval field is rejected',()=>{const f=fixture();f.payload.r3_approval=true;hold(f.check(signed(f.payload,f.k.privateKey)),'CHALLENGE_BINDING_MISMATCH');});
test('RSI36 oversized response and no trusted challenge held',()=>{const f=fixture();hold(f.check('x'.repeat(16385)),'INVALID_RECEIPT');hold(f.check(signed(f.payload,f.k.privateKey),{challenge:null}),'NO_TRUSTED_CHALLENGE');});
