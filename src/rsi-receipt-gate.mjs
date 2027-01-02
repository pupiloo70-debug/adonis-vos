/** Synthetic-only RSI receipt challenge/response; no external identity or release authority.
 * New protocol distinct from 2026-12-29 RSI-JOINT Python canonical format.
 * No private keys, network, persistent trust, automatic dispute resolution or enforcement.
 */
import {createHash, createPublicKey, randomBytes, verify} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex64=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^SYN-[A-Za-z0-9_-]{1,64}$/.test(x);
const fields=(x,keys)=>!!x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const int=x=>Number.isSafeInteger(x)&&x>=0;
const domain='ADONIS-RSI-SYNTHETIC-RECEIPT-V1\0';
const challengeKeys=['schema','scope','purpose','task_id','executor_id','commit','tree','manifest_sha256','environment_sha256','input_sha256','output_sha256','stage_receipts_sha256','nonce','issued_at_ms','expires_at_ms','policy_sha256'];
const payloadKeys=['challenge','reviewer_id','key_fingerprint','observation'];
const observationKeys=['execution_mode','input_sha256','output_sha256','stage_receipts_sha256','environment_sha256'];
const keyFields=['reviewer_id','fingerprint','public_key_hex','role','valid_from_ms','valid_until_ms','revoked'];
const policyFields=['schema','keys','valid_until_ms'];
const noAuthority={rti_state:"HOLD",external_r2_verified:false,real_identity_verified:false,independent_execution_verified:false,r3_approval:false,r3_identity_status:"NOT_ASSESSED",r3_standing_change:"NONE_BY_THIS_GATE",release_authorized:false,automatic_guilt:false,automatic_immunity:false,total_score:null,resolved_local:false};
export const receiptVerdict=(status,reason)=>({status,reason,...noAuthority,signature_class:status==="SYNTHETIC_SIGNED_MATCH_ONLY"?"SYNTHETIC_SIGNED_MATCH_ONLY":"UNVERIFIED",independent_reexecution_count:0,cross_node_citation_only:false,AI_consensus_is_proof:false});
const result=receiptVerdict;
const canon=x=>{
  if(x===null||typeof x==='boolean'||typeof x==='string'||int(x))return JSON.stringify(x);
  if(Array.isArray(x))return '['+x.map(canon).join(',')+']';
  if(x&&Object.getPrototypeOf(x)===Object.prototype)return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
  throw Error('RSI_CANONICAL_TYPE');
};
export const receiptHash=x=>sha(canon(x));
export function receiptSigningBytes(payload){return Buffer.from(domain+canon(payload),'utf8');}
function publicKey(raw){return createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(raw,'hex')]),format:'der',type:'spki'});}
export function parseSyntheticPolicy(policy){
  if(policy===null||policy===undefined)return null;
  if(!fields(policy,policyFields)||policy.schema!=='RSI-SYNTHETIC-TRUST/1'||!int(policy.valid_until_ms)||!Array.isArray(policy.keys)||policy.keys.length<1||policy.keys.length>16)throw Error('RSI_INVALID_POLICY');
  const people=new Set(), keys=new Set();
  for(const k of policy.keys){
    if(!fields(k,keyFields)||!id(k.reviewer_id)||!hex64(k.public_key_hex)||!hex64(k.fingerprint)||sha(Buffer.from(k.public_key_hex,'hex'))!==k.fingerprint||k.role!=='SYNTHETIC_R2_RECEIPT_REVIEWER'||!int(k.valid_from_ms)||!int(k.valid_until_ms)||k.valid_from_ms>=k.valid_until_ms||typeof k.revoked!=='boolean'||people.has(k.reviewer_id)||keys.has(k.fingerprint))throw Error('RSI_INVALID_POLICY_KEY');
    publicKey(k.public_key_hex);people.add(k.reviewer_id);keys.add(k.fingerprint);
  }
  return structuredClone(policy);
}
// Read-only local observation. Not an attestation of a clean-room environment.
export function observeRuntime(){
  try{
    const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:5000,maxBuffer:1024*1024}).trim();
    if(git('status','--porcelain','--untracked-files=all'))return null;
    const commit=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}');
    if(!/^[0-9a-f]{40}$/.test(commit)||!/^[0-9a-f]{40}$/.test(tree))return null;
    const manifest=readFileSync(resolve(root,'research/0.3-integration-candidate/2027-01-02-r3-rights/SHA256SUMS'));
    for(const line of manifest.toString('utf8').trim().split('\n')){
      const match=/^([0-9a-f]{64})  ([a-zA-Z0-9_.\/-]+)$/.exec(line);
      if(!match||match[2].startsWith('/')||match[2].split('/').includes('..')||sha(readFileSync(resolve(root,match[2])))!==match[1])return null;
    }
    const manifest_sha256=sha(manifest);
    const python=execFileSync('python3',['-I','-B','--version'],{cwd:root,encoding:'utf8',timeout:5000}).trim();
    return {commit,tree,manifest_sha256,environment_sha256:receiptHash({commit,tree,manifest_sha256,node:process.version,python,platform:process.platform,arch:process.arch,tz:process.env.TZ??null,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,lang:process.env.LANG??null,environment_lock_sha256:sha(readFileSync(resolve(root,"research/0.3-integration-candidate/2027-01-02-durable-ct046/environment-lock.json")))})};
  }catch{return null;}
}
export function issueChallenge({policy,runtime,taskId,executorId,inputSha,outputSha,stageReceiptsSha,now=Date.now()}){
  if(!policy)return {gate:result('HOLD','TRUST_POLICY_UNCONFIGURED'),challenge:null};
  if(!runtime)return {gate:result('HOLD','RUNTIME_OBSERVATION_UNAVAILABLE'),challenge:null};
  if(!int(now)||now>=policy.valid_until_ms)return {gate:result('HOLD','TRUST_POLICY_EXPIRED'),challenge:null};
  const expires=Math.min(now+300000,policy.valid_until_ms);
  return {gate:result('HOLD','AWAITING_SIGNED_SYNTHETIC_RECEIPT'),challenge:{
    schema:'ADONIS-RSI-CHALLENGE/1',scope:'SYNTHETIC_ONLY',purpose:'CENTRAL03_RECEIPT_REVIEW',
    task_id:taskId,executor_id:executorId,...runtime,input_sha256:inputSha,output_sha256:outputSha,stage_receipts_sha256:stageReceiptsSha,
    nonce:randomBytes(32).toString('hex'),issued_at_ms:now,expires_at_ms:expires,policy_sha256:receiptHash(policy)
  }};
}
export function checkReceipt({policy,challenge,raw,now=Date.now(),runtime,consumed=false}){
  const hold=reason=>result('HOLD',reason);
  if(consumed)return hold('RECEIPT_REPLAY');
  if(!policy||!challenge)return hold('NO_TRUSTED_CHALLENGE');
  if(!runtime||runtime.commit!==challenge.commit||runtime.tree!==challenge.tree||runtime.manifest_sha256!==challenge.manifest_sha256||runtime.environment_sha256!==challenge.environment_sha256)return hold('RUNTIME_BINDING_MISMATCH');
  if(!int(now)||now<challenge.issued_at_ms||now>=challenge.expires_at_ms||now>=policy.valid_until_ms)return hold('CHALLENGE_EXPIRED_OR_CLOCK_INVALID');
  if(receiptHash(policy)!==challenge.policy_sha256)return hold('TRUST_POLICY_CHANGED');
  try{
    if(typeof raw!=='string'||Buffer.byteLength(raw)>16384)return hold('INVALID_RECEIPT');
    const envelope=JSON.parse(raw);
    if(JSON.stringify(envelope)!==raw||!fields(envelope,['payload','signature']))return hold('INVALID_RECEIPT');
    const {payload:p,signature:s}=envelope;
    if(!fields(p,payloadKeys)||!fields(p.challenge,challengeKeys)||canon(p.challenge)!==canon(challenge))return hold('CHALLENGE_BINDING_MISMATCH');
    if(!id(p.reviewer_id)||p.reviewer_id===challenge.executor_id)return hold('REVIEWER_NOT_DISTINCT');
    const key=policy.keys.find(k=>k.reviewer_id===p.reviewer_id&&k.fingerprint===p.key_fingerprint);
    if(!key)return hold('UNTRUSTED_REVIEWER');
    if(key.revoked||now<key.valid_from_ms||now>=key.valid_until_ms)return hold('KEY_REVOKED_OR_EXPIRED');
    if(!fields(p.observation,observationKeys)||p.observation.execution_mode!=='SYNTHETIC_LOCAL_RERUN')return hold('OBSERVATION_REQUIRED');
    for(const k of observationKeys.slice(1))if(!hex64(p.observation[k])||p.observation[k]!==challenge[k])return hold('OBSERVATION_MISMATCH');
    if(typeof s!=='string'||!/^([A-Za-z0-9+/]{4}){21}[A-Za-z0-9+/]{2}==$/.test(s))return hold('SIGNATURE_INVALID');
    const sig=Buffer.from(s,'base64');
    if(sig.length!==64||sig.toString('base64')!==s||!verify(null,receiptSigningBytes(p),publicKey(key.public_key_hex),sig))return hold('SIGNATURE_INVALID');
    // A signed matching statement is not evidence that an independent rerun occurred.
    return {...result('SYNTHETIC_SIGNED_MATCH_ONLY','EXTERNAL_INDEPENDENCE_PENDING'),receipt_sha256:sha(raw),reviewer_fingerprint:key.fingerprint};
  }catch{return hold('INVALID_RECEIPT');}
}
