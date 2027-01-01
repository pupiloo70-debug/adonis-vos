'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const PUBLIC='sgp-qsv-archive.pupiloo70.chatgpt.site';
const origin='https://'+PUBLIC;
function blocked(value){
 let s=String(value??'');
 for(let i=0;i<3;i++){
  s=s.replace(/%([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)))
     .replace(/\\u([0-9a-f]{4})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)))
     .replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,h)=>String.fromCharCode(h[0].toLowerCase()==='x'?parseInt(h.slice(1),16):Number(h)))
     .replace(/&period;/gi,'.').replace(/\\\//g,'/');
 }
 return [...s.matchAll(/(?<![a-z0-9.-])(?:[a-z0-9-]+\.)+chatgpt\.site(?![a-z0-9.-])/gi)].some(m=>m[0].toLowerCase()!==PUBLIC);
}
function safeMessage(message){return blocked(message)?'Private reference suppressed':String(message)}
async function safeFetch(url,opts={},fetcher=fetch){
 let dest=new URL(url);
 for(let n=0;n<=8;n++){
  if(blocked(dest.href))throw Error('Private reference blocked before network request');
  const r=await fetcher(dest.href,{...opts,redirect:'manual'});
  if(![301,302,303,307,308].includes(r.status))return r;
  const loc=r.headers.get('location');await r.body?.cancel();
  if(!loc)throw Error('Redirect location absent');
  dest=new URL(loc,dest);
 }
 throw Error('Redirect limit reached');
}
const routes=['/library/','/records/lp728/reference-documents/','/records/lp728/reporting-source-comparison-20261108/','/records/lp728/civil-response-20261106/','/records/lp728/expert-request-lineage-20261108/','/library/private-originals.json','/library/catalog.json','/records/lp728/reporting-source-comparison-20261108/record.json','/records/lp728/civil-response-20261106/record.json','/records/lp728/expert-request-lineage-20261108/record.json'];
async function main(){
 const fake='example-private.chatgpt.site';
 for(const v of [fake,'//'+fake,fake.toUpperCase(),fake.replaceAll('.','%2E'),fake.replaceAll('.','&#46;'),fake.replaceAll('.','\\u002e')])assert.equal(blocked(v),true);
 assert.equal(blocked(origin+'/library/'),false);
 assert.equal(blocked('https://example.org/public'),false);
 assert.equal(safeMessage(fake),'Private reference suppressed');
 let calls=0;const mock=async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://'+fake+'/hidden'}})};
 await assert.rejects(safeFetch(origin,{},mock),/Private reference blocked/);assert.equal(calls,1);
 await assert.rejects(safeFetch('https://'+fake,{},mock),/Private reference blocked/);assert.equal(calls,1);
 console.log('PRIVACY_GUARD_SELF_TESTS_PASS',11);
 const inv=JSON.parse(fs.readFileSync('live-inventory.json','utf8'));
 assert.equal(blocked(JSON.stringify(inv)),false,'Private reference in inventory (suppressed)');
 if(process.argv.includes('--local-only'))return;
 for(const p of routes){
  const r=await safeFetch(origin+p,{signal:AbortSignal.timeout(30000)});
  assert.ok(r.ok,'Public resource HTTP '+r.status);
  assert.equal(blocked(await r.text()),false,'Private reference in public resource (suppressed)');
 }
 console.log('PUBLIC_PRIVACY_RESOURCES_PASS',routes.length);
}
if(require.main===module)main().catch(e=>{console.error(safeMessage(e.message));process.exitCode=1});
module.exports={blocked,safeMessage,safeFetch};
