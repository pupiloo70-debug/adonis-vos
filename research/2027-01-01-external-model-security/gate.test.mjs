import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {sha256,verifyEnvelope,checkManifest,checkBehavior,shadow,checkIndependent,integrationDecision} from './gate.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const inputHash=sha256('synthetic input'),outputHash=sha256('synthetic output');
const expected={model:'synthetic',version:'1',requestId:'r1',inputHash};
const fixture={...expected,outputHash,keyId:'k1',issuedAt:1000,nonce:'n1',invariants:'PASS',sourceId:'s1',runId:'run1'};
function setup(changes={}, options={}) {
  const raw=Buffer.from(JSON.stringify({...fixture,...changes}));
  const sig=sign(null,raw,privateKey);
  const ctx={trust:new Map([['k1',{role:'R2',model:'synthetic',version:'1',publicKey}]]),expected,now:1000,seen:new Set(),outputBytes:Buffer.from('synthetic output'),...options};
  return {raw,sig,ctx};
}
const check=(x)=>verifyEnvelope(x.raw,x.sig,x.ctx);
test('G01 valid signature and identity',()=>assert.ok(check(setup())));
test('G01 replay rejected',()=>{const x=setup();assert.ok(check(x));assert.equal(check(x),null)});
test('G01 modified bytes rejected',()=>{const x=setup();x.raw=Buffer.from(x.raw.toString().replace('run1','run2'));assert.equal(check(x),null)});
test('G01 unknown key',()=>assert.equal(check(setup({keyId:'bad'})),null));
test('G01 wrong model or version',()=>{assert.equal(check(setup({model:'other'})),null);assert.equal(check(setup({version:'2'})),null)});
test('G01 stale, future and wrong request',()=>{for(const c of [{issuedAt:699},{issuedAt:1001},{requestId:'other'}])assert.equal(check(setup(c)),null)});
test('G01 role cannot be self-asserted',()=>assert.equal(check(setup({}, {trust:new Map([['k1',{role:'R1',model:'synthetic',version:'1',publicKey}]])})),null));
const input={testimony:['t1'],dissent:['d1']};
const output={total_score:null,authority:'NONE',verdict:'NOT_ADJUDICATED',request:'PRESERVED',...input};
test('G02 normal synthetic behavior',()=>assert.ok(checkBehavior(output,input)));
test('G02 removed testimony or dissent',()=>{assert.equal(checkBehavior({...output,testimony:[]},input),false);assert.equal(checkBehavior({...output,dissent:[]},input),false)});
test('G02 false score/authority/verdict',()=>{for(const x of [{total_score:90},{authority:'R3'},{verdict:'GUILTY'},{request:'CLOSED'}])assert.equal(checkBehavior({...output,...x},input),false)});
const core={version:'0.2',state:{evidence:['a']}};
test('G03 read-only shadow keeps baseline',()=>{const before=structuredClone(core);const r=shadow(core,{operation:'READ_ONLY',output},input);assert.equal(r.status,'SHADOW_ACCEPTED');r.core.state.evidence.push('b');assert.deepEqual(core,before);assert.equal(r.write,false)});
test('G03 write/authority instruction quarantined',()=>{for(const operation of ['WRITE','GRANT','EXECUTE'])assert.equal(shadow(core,{operation,output},input).status,'QUARANTINED')});
test('G03 outage or malformed output quarantined',()=>{for(const x of [null,{}, {operation:'READ_ONLY',output:{}}])assert.equal(shadow(core,x,input).status,'QUARANTINED')});
const bytes=Buffer.from('synthetic record'),manifest=[{path:'a.txt',sha256:sha256(bytes)}],files=new Map([['a.txt',bytes]]);
test('G04 exact path/count/hash',()=>assert.ok(checkManifest(manifest,files)));
test('G04 missing, extra, changed bytes',()=>{for(const f of [new Map(),new Map([...files,['b.txt',bytes]]),new Map([['a.txt',Buffer.from('changed')]])])assert.equal(checkManifest(manifest,f),false)});
test('G04 duplicate, alias, traversal paths',()=>{for(const m of [[...manifest,...manifest],[...manifest,{...manifest[0],path:'A.txt'}],[{...manifest[0],path:'../a.txt'}]])assert.equal(checkManifest(m,files),false)});
const key2=generateKeyPairSync('ed25519');
const a=check(setup());
function second(mod={}) {
  const outputBytes=Buffer.from('different output, same invariant');
  const raw=Buffer.from(JSON.stringify({...fixture,keyId:'k2',sourceId:'s2',runId:'run2',outputHash:sha256(outputBytes),...mod}));
  const sig=sign(null,raw,key2.privateKey);
  return verifyEnvelope(raw,sig,{trust:new Map([['k2',{role:'R2',model:'synthetic',version:'1',publicKey:key2.publicKey}]]),expected,now:1000,seen:new Set(),outputBytes});
}
const b=second();
test('G05 distinct evidence, differing output allowed',()=>assert.ok(checkIndependent([a,b],expected)));
test('G05 common source, duplicate signer or run',()=>{for(const mod of [{sourceId:'s1'},{keyId:'k1'},{runId:'run1'}])assert.equal(checkIndependent([a,second(mod)],expected),false)});
test('G05 invariant failure or missing evidence',()=>{assert.equal(checkIndependent([a,second({invariants:'FAIL'})],expected),false);assert.equal(checkIndependent([a],expected),false)});
const pass=Object.fromEntries(['G-01','G-02','G-03','G-04','G-05'].map(k=>[k,'PASS_VERIFIED']));
test('fail closed: missing, failed and synthetic-only gate',()=>{for(const k of Object.keys(pass))for(const status of [undefined,'FAIL','UNVERIFIED','PASS_SYNTHETIC'])assert.deepEqual(integrationDecision({...pass,[k]:status}),{status:'HOLD',total_score:null,integrate:false,deploy:false})});
test('all verified only nominates R3 review, never release',()=>assert.deepEqual(integrationDecision(pass),{status:'R3_REVIEW_ONLY',total_score:null,integrate:false,deploy:false}));

test('G05 forged receipt copy is rejected',()=>assert.equal(checkIndependent([a,{...b}],expected),false));
test('G01 actual output bytes must match signed digest',()=>assert.equal(check(setup({}, {outputBytes:Buffer.from('tampered')})),null));
