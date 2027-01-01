import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isAbsolute} from 'node:path';
import {receiptHash} from './rsi-receipt-gate.mjs';
const script=fileURLToPath(new URL('./rsi-trust-store.py',import.meta.url));
const failure={reason:'PERSISTENT_STORE_UNAVAILABLE'};
function call(path,action,q){
 if(typeof path!=='string'||!isAbsolute(path))return failure;
 const r=spawnSync('python3',['-I','-B',script,action,path],{input:JSON.stringify(q),encoding:'utf8',timeout:12000,maxBuffer:4*1024*1024});
 if(r.status!==0||r.error)return failure;
 try{return JSON.parse(r.stdout);}catch{return failure;}
}
export function provisionSyntheticRsiStore(path){return call(path,'init',{});}
export class SyntheticRsiStore {
 #path;#id;
 constructor(config){this.#path=config?.path;this.#id=config?.store_id;}
 #run(action,q){return call(this.#path,action,{...q,store_id:this.#id});}
 issue(c,now=Date.now()){return this.#run('issue',{nonce:c.nonce,binding:receiptHash(c),expires:c.expires_at_ms,now});}
 attempt(c,v,input_hash,now=Date.now(),citation_refs=[]){
   return this.#run('attempt',{nonce:c?.nonce??null,binding:c?receiptHash(c):null,candidate:v.status==='SYNTHETIC_SIGNED_MATCH_ONLY'?v.status:v.reason,input_hash,fingerprint:v.reviewer_fingerprint??null,now,citation_refs});
 }
 revoke(fingerprint,now=Date.now()){return this.#run('revoke',{fingerprint,now});}
 inspect(){return this.#run('inspect',{});}
}
