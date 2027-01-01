import { createHash } from 'node:crypto';
import { analyzeProject, VERSION } from './project.mjs';
import {parseSyntheticPolicy,observeRuntime,issueChallenge,checkReceipt,receiptHash,receiptVerdict} from './rsi-receipt-gate.mjs';
import {SyntheticRsiStore} from "./rsi-trust-store.mjs";
// A bounded local coordinator; external LLM connections remain manual.
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const CAPABILITIES=['SOURCE_REVIEW','COUNTEREXAMPLE_REVIEW','LOCAL_RULE_EVALUATION','SYNTHETIC_REVIEW_03'];
export class CentralCore {
  #agents=new Map(); #tasks=new Map(); #limits; #rsiPolicy; #ctLedger=new Map(); #trustStore;
  constructor({maxAgents=4,maxTasks=16,syntheticRsiPolicy=null,syntheticRsiStore=null}={}) {
    if(!Number.isSafeInteger(maxAgents)||maxAgents<1||maxAgents>8||!Number.isSafeInteger(maxTasks)||maxTasks<1||maxTasks>100)throw Error('INVALID_LIMITS');
    this.#limits={maxAgents,maxTasks};
    this.#rsiPolicy=parseSyntheticPolicy(syntheticRsiPolicy);
    this.#trustStore=syntheticRsiStore?new SyntheticRsiStore(syntheticRsiStore):null;
  }
  register(agent) {
    if(!agent||typeof agent.id!=='string'||!agent.id.trim()||this.#agents.has(agent.id))throw Error('INVALID_AGENT');
    if(this.#agents.size>=this.#limits.maxAgents)throw Error('AGENT_LIMIT');
    if(!['INTENT_RECEIVED','LOCAL_ADAPTER_CONFIGURED'].includes(agent.connection))throw Error('INVALID_CONNECTION');
    if(!['BELIEF_NARRATIVE','DESIGN','EXECUTION'].includes(agent.layer))throw Error('INVALID_LAYER');
    if(!Array.isArray(agent.capabilities)||agent.capabilities.some(c=>!CAPABILITIES.includes(c)))throw Error('INVALID_CAPABILITY');
    if(agent.connection==='LOCAL_ADAPTER_CONFIGURED'&&(agent.layer!=='EXECUTION'||typeof agent.runtime_ref!=='string'||!agent.runtime_ref.trim()))throw Error('RUNTIME_EVIDENCE_REQUIRED');
    this.#agents.set(agent.id,structuredClone({...agent,state:'ACTIVE'}));
  }
  assign({id,agent_id,capability}) {
    const a=this.#agents.get(agent_id);
    if(!a||a.state!=='ACTIVE')throw Error('AGENT_UNAVAILABLE');
    if(a.connection!=='LOCAL_ADAPTER_CONFIGURED')throw Error('INTENT_IS_NOT_RUNTIME');
    if(!a.capabilities.includes(capability))throw Error('CAPABILITY_DENIED');
    if(typeof id!=='string'||!id.trim()||this.#tasks.has(id))throw Error('INVALID_TASK');
    if(this.#tasks.size>=this.#limits.maxTasks)throw Error('TASK_LIMIT');
    this.#tasks.set(id,{id,agent_id,capability,state:'ASSIGNED_NOT_EXECUTED'});
  }
  suspend(id) {
    const a=this.#agents.get(id);if(!a)throw Error('AGENT_UNAVAILABLE');a.state='SUSPENDED';
    for(const t of this.#tasks.values())if(t.agent_id===id&&t.state==='ASSIGNED_NOT_EXECUTED')t.state='ON_HOLD';
  }
  runLocal(id,project) {
    const t=this.#tasks.get(id),a=t&&this.#agents.get(t.agent_id);
    if(!t||t.state!=='ASSIGNED_NOT_EXECUTED'||a?.state!=='ACTIVE')throw Error('TASK_NOT_RUNNABLE');
    if(t.capability!=='LOCAL_RULE_EVALUATION'||a.runtime_ref!=='src/project.mjs')throw Error('LOCAL_ADAPTER_NOT_SUPPORTED');
    try {
      const result=analyzeProject(project);
      const receipt={task_id:id,agent_id:a.id,adapter_version:VERSION,input_sha256:digest(project),output_sha256:digest(result),executed_at:new Date().toISOString(),status:'SUCCEEDED',environment:'CALLING_NODE_PROCESS'};
      t.state='SUCCEEDED';t.receipt=receipt;
      return {result,receipt:structuredClone(receipt)};
    } catch(e){t.state='FAILED';throw e;}
  }
  // Load the research dependencies only on an explicitly assigned 0.3 task.
  async runResearch03(id,raw) {
    const t=this.#tasks.get(id),a=t&&this.#agents.get(t.agent_id);
    if(!t||t.state!=='ASSIGNED_NOT_EXECUTED'||a?.state!=='ACTIVE')throw Error('TASK_NOT_RUNNABLE');
    if(t.capability!=='SYNTHETIC_REVIEW_03'||a.runtime_ref!=='src/research03.mjs')
      throw Error('LOCAL_ADAPTER_NOT_SUPPORTED');
    t.state='RUNNING';
    try {
      const {runReview,VERSION:version}=await import('./research03.mjs');
      if(a.state!=='ACTIVE')throw Error('AGENT_SUSPENDED');
      const before=this.#rsiPolicy?observeRuntime():null;
      const candidateLedger=structuredClone(this.#ctLedger);
      const result=runReview(raw,candidateLedger);
      const after=this.#rsiPolicy?observeRuntime():null;
      const runtime=before&&after&&receiptHash(before)===receiptHash(after)?after:null;
      const receipt={task_id:id,agent_id:a.id,adapter_version:version,
        input_sha256:createHash('sha256').update(raw).digest('hex'),output_sha256:digest(result),
        executed_at:new Date().toISOString(),status:'SUCCEEDED',review_status:result.status,
        environment:'SYNTHETIC_LOCAL_NODE_PYTHON'};
      let {gate,challenge}=issueChallenge({policy:this.#rsiPolicy,runtime,taskId:id,executorId:a.id,
        inputSha:receipt.input_sha256,outputSha:receipt.output_sha256,stageReceiptsSha:digest(result.receipts)});
      if(challenge){
        const saved=this.#trustStore?.issue(challenge);
        if(saved?.reason!=='CHALLENGE_RECORDED'){
          gate=receiptVerdict('HOLD',saved?.reason??'PERSISTENT_STORE_UNCONFIGURED');challenge=null;
        }
      }
      t.rsi={gate,challenge,consumed:false,attempts:[]};
      receipt.rsi_gate=structuredClone(gate); // local execution success is not verification or closure
      this.#ctLedger=candidateLedger;
      t.state='SUCCEEDED'; t.receipt=receipt;
      return {result,receipt:structuredClone(receipt),rsi:structuredClone(t.rsi)};
    } catch(e) {
      t.state='FAILED';
      if(e.stageReceipts)t.stage_receipts=structuredClone(e.stageReceipts);
      t.failure={status:'HOLD',code:typeof e.message==='string'?e.message.slice(0,120):'RESEARCH_FAILURE',input_sha256:typeof raw==='string'&&Buffer.byteLength(raw)<=2097152?createHash('sha256').update(raw).digest('hex'):null,automatic_fallback:false};
      throw e;
    }
  }
  // Accept a separate response only to the exact observed execution of this task.
  verifyResearch03Receipt(id,raw,claimedInterpretation) {
    const t=this.#tasks.get(id),a=t&&this.#agents.get(t.agent_id);
    if(!t||t.capability!=='SYNTHETIC_REVIEW_03'||t.state!=='SUCCEEDED'||!t.rsi||a?.state!=='ACTIVE')throw Error('RSI_TASK_NOT_ELIGIBLE');
    const r=t.rsi;
    if(r.attempts.length>=32)throw Error('RSI_ATTEMPT_LIMIT');
    let verdict=checkReceipt({policy:this.#rsiPolicy,challenge:r.challenge,raw,
      runtime:r.challenge?observeRuntime():null,consumed:r.consumed});
    // External interpretations/citations are never execution evidence, even with a valid signature.
    const inputHash=typeof raw==='string'&&Buffer.byteLength(raw)<=16384?createHash('sha256').update(raw).digest('hex'):null;
    let interpretationHash=null,citationRefs=[];
    if(claimedInterpretation!==undefined){
      if(typeof claimedInterpretation==='string'&&Buffer.byteLength(claimedInterpretation)<=16384){
        interpretationHash=createHash('sha256').update(claimedInterpretation).digest('hex');
        try{const c=JSON.parse(claimedInterpretation);if(Array.isArray(c?.nodes))citationRefs=[...new Set(c.nodes.filter(x=>typeof x==='string'&&/^SYN-[A-Za-z0-9_-]{1,64}$/.test(x)))].slice(0,32);}catch{}
      }
      verdict=receiptVerdict('HOLD','CLAIMED_INTERPRETATION_OR_CONSENSUS_NOT_PROOF');
      verdict.cross_node_citation_only=true;
    }
    if(r.challenge){
      const saved=this.#trustStore?.attempt(r.challenge,verdict,interpretationHash?digest([inputHash,interpretationHash]):inputHash,Date.now(),citationRefs);
      if(saved?.reason!=='SYNTHETIC_MATCH_CONSUMED'&&saved?.reason!==verdict.reason){
        verdict={...receiptVerdict('HOLD',saved?.reason??'PERSISTENT_STORE_UNAVAILABLE'),cross_node_citation_only:claimedInterpretation!==undefined};
      }
      if(verdict.status==='SYNTHETIC_SIGNED_MATCH_ONLY'&&saved?.reason!=='SYNTHETIC_MATCH_CONSUMED')verdict=receiptVerdict('HOLD','PERSISTENT_CONSUME_NOT_CONFIRMED');
    }
    r.attempts.push({interpretation_sha256:interpretationHash,citation_refs:citationRefs,at:new Date().toISOString(),input_sha256:typeof raw==='string'&&Buffer.byteLength(raw)<=16384?createHash('sha256').update(raw).digest('hex'):null,verdict});
    if(!r.consumed){
      r.gate=verdict;
      if(verdict.status==='SYNTHETIC_SIGNED_MATCH_ONLY')r.consumed=true;
    }
    return structuredClone(verdict);
  }
  // Synthetic host policy only; no receipt payload can grant/restore authority.
  revokeSyntheticRsiKey(fingerprint) {
    const k=this.#rsiPolicy?.keys.find(x=>x.fingerprint===fingerprint);
    if(!k)throw Error('RSI_UNKNOWN_KEY');
    k.revoked=true;
    const saved=this.#trustStore?.revoke(fingerprint);
    if(this.#trustStore&&saved?.reason!=='KEY_REVOCATION_RECORDED'){this.#rsiPolicy=null;}
    for(const t of this.#tasks.values())if(t.rsi?.challenge){
      t.rsi.gate={...t.rsi.gate,status:'HOLD',reason:'TRUST_POLICY_CHANGED'};
    }
  }
  inspectSyntheticRsiAudit(){return structuredClone(this.#trustStore?.inspect()??{reason:'PERSISTENT_STORE_UNCONFIGURED'});}
  snapshot(){return structuredClone({agents:[...this.#agents.values()],tasks:[...this.#tasks.values()],limits:this.#limits,external_api_calls:0,dispatch_mode:'BUILTIN_LOCAL_ONLY'});}
}
