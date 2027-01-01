import { createHash } from 'node:crypto';
import { analyzeProject, VERSION } from './project.mjs';
import {parseSyntheticPolicy,observeRuntime,issueChallenge,checkReceipt,receiptHash} from './rsi-receipt-gate.mjs';
// A bounded local coordinator; external LLM connections remain manual.
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const CAPABILITIES=['SOURCE_REVIEW','COUNTEREXAMPLE_REVIEW','LOCAL_RULE_EVALUATION','SYNTHETIC_REVIEW_03'];
export class CentralCore {
  #agents=new Map(); #tasks=new Map(); #limits; #rsiPolicy; #ctLedger=new Map();
  constructor({maxAgents=4,maxTasks=16,syntheticRsiPolicy=null}={}) {
    if(!Number.isSafeInteger(maxAgents)||maxAgents<1||maxAgents>8||!Number.isSafeInteger(maxTasks)||maxTasks<1||maxTasks>100)throw Error('INVALID_LIMITS');
    this.#limits={maxAgents,maxTasks};
    this.#rsiPolicy=parseSyntheticPolicy(syntheticRsiPolicy);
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
      const {gate,challenge}=issueChallenge({policy:this.#rsiPolicy,runtime,taskId:id,executorId:a.id,
        inputSha:receipt.input_sha256,outputSha:receipt.output_sha256,stageReceiptsSha:digest(result.receipts)});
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
  verifyResearch03Receipt(id,raw) {
    const t=this.#tasks.get(id),a=t&&this.#agents.get(t.agent_id);
    if(!t||t.capability!=='SYNTHETIC_REVIEW_03'||t.state!=='SUCCEEDED'||!t.rsi||a?.state!=='ACTIVE')throw Error('RSI_TASK_NOT_ELIGIBLE');
    const r=t.rsi;
    if(r.attempts.length>=32)throw Error('RSI_ATTEMPT_LIMIT');
    const verdict=checkReceipt({policy:this.#rsiPolicy,challenge:r.challenge,raw,
      runtime:r.challenge?observeRuntime():null,consumed:r.consumed});
    r.attempts.push({at:new Date().toISOString(),input_sha256:typeof raw==='string'&&Buffer.byteLength(raw)<=16384?createHash('sha256').update(raw).digest('hex'):null,verdict});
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
    for(const t of this.#tasks.values())if(t.rsi?.challenge){
      t.rsi.gate={...t.rsi.gate,status:'HOLD',reason:'TRUST_POLICY_CHANGED'};
    }
  }
  snapshot(){return structuredClone({agents:[...this.#agents.values()],tasks:[...this.#tasks.values()],limits:this.#limits,external_api_calls:0,dispatch_mode:'BUILTIN_LOCAL_ONLY'});}
}
