/* RSI-QA-I18N-001 v2: original 66 assertions, loopback-only UTF-8 transport, baseline diagnostic. */
const {chromium}=require('playwright');
const http=require('node:http'); const fs=require('node:fs'); const path=require('node:path'); const assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'site/.sites-checkout');
const NAV=fs.readFileSync(path.join(root,'dist/assets/language-navigation.js'),'utf8');
const langs=['ko','en','ja','zh','es','fr','de'];
const original='검증 기록'; const translations={en:'Verification record',ja:'検証記録',zh:'验证记录',es:'Registro de verificación',fr:'Dossier de vérification',de:'Prüfprotokoll'};
const help={en:'Help',ja:'ヘルプ',zh:'帮助',es:'Ayuda',fr:'Aide',de:'Hilfe'};
function markup(route,partial=false){
 const missing=Object.fromEntries(langs.slice(1).map(x=>[x,partial?1:0]));
 const cat={route,scope:'main_footer',dict:{[original]:translations,'도움말':help},staticMissing:missing,dynamicMissing:Object.fromEntries(langs.slice(1).map(x=>[x,0]))};
 return `<!DOCTYPE html><html lang="ko"><head><title>검증 기록</title><script>window.SGP_PAGE_CATALOG=${JSON.stringify(cat)}</script><script defer src="/assets/language-navigation.js"></script></head><body><header><button aria-label="도움말">도움말</button></header><main><h1>${original}</h1><a id="next" href="/next/">Next</a><a id="download" href="/evidence.pdf" download>Evidence</a>${partial?'<p id="missing">추가 검증 필요</p>':''}</main><footer>SGP-QSV</footer></body></html>`;
}

// Diagnose original routing separately. Never replace the actual language script.
async function probe(browser, name, origin, routeMode){
 const ctx=await browser.newContext(); const errors=[]; const responses=[];
 try{
  if(routeMode) await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url()); if(u.origin!==origin)return r.abort();
   const js=u.pathname==='/assets/language-navigation.js';
   const type=js?'text/javascript':'text/html';
   return r.fulfill({body:js?NAV:markup(u.pathname),contentType:type+(routeMode==='utf8'?'; charset=utf-8':'')});
  });
  else await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(String(e.message)));
  p.on('requestfailed',r=>errors.push('requestfailed: '+r.url()+' '+r.failure()?.errorText));
  p.on('response',r=>responses.push({url:r.url(),status:r.status(),type:r.headers()['content-type']}));
  await p.goto(origin+'/?lang=ko',{timeout:5000});
  let ready=true;
  try{await p.waitForFunction(()=>window.SGP_I18N?.language==='ko',{},{timeout:5000});}catch(e){ready=false;errors.push(String(e.message));}
  const state=await p.evaluate(()=>({url:location.href,charset:document.characterSet,language:window.SGP_I18N?.language??null,title:document.title,script:document.querySelector('script[src]')?.src??null}));
  const receipt={name,ready,state,errors,responses};
  console.log('INIT_PROBE '+JSON.stringify(receipt));
  return receipt;
 }catch(e){const receipt={name,ready:false,errors:[...errors,String(e.message)],responses};console.log('INIT_PROBE '+JSON.stringify(receipt));return receipt;}
 finally{await ctx.close();}
}
function serve(){
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/assets/language-navigation.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(NAV,'utf8');}
  if(u.pathname==='/evidence.pdf'){res.writeHead(200,{'Content-Type':'application/pdf'});return res.end('SYNTHETIC EVIDENCE');}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end(markup(u.pathname,u.pathname==='/partial/'),'utf8');
 });
 return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve(server));});
}

(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const server=await serve(); const origin='http://127.0.0.1:'+server.address().port;
 const results=[]; async function check(id,fn){try{await fn();results.push({id,status:'PASS'});}catch(e){results.push({id,status:'FAIL',error:String(e.message)});}}
 try{
 const legacy=await probe(browser,'legacy-route-no-charset','http://sgp-test.invalid','legacy');
 const utf8=await probe(browser,'legacy-route-utf8','http://sgp-test.invalid','utf8');
 const loopback=await probe(browser,'loopback-utf8',origin,null);
 console.log('INIT_COMPARISON '+JSON.stringify({legacy:legacy.ready,utf8: utf8.ready,loopback:loopback.ready}));
 if(!loopback.ready)throw Error('Loopback initialization failed: 66 assertions blocked; inspect INIT_PROBE; no pass claimed.');
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
 const context=await browser.newContext({viewport});
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await context.newPage();p.on('pageerror',e=>console.error('PAGEERROR '+String(e.message)));p.setDefaultTimeout(5000);p.setDefaultNavigationTimeout(5000);
 for(const lang of langs){
 const pre=viewport.width+'-'+lang;
 async function open(url){await p.goto(origin+url);await p.waitForLoadState('domcontentloaded');await p.waitForFunction(l=>window.SGP_I18N?.language===l,lang);}
 await check('QA01-nav-'+pre,async()=>{await open('/?lang='+lang);await p.locator('#next').click();await p.waitForURL('**/next/?lang='+lang);assert.equal(new URL(p.url()).searchParams.get('lang'),lang);await p.reload();await p.waitForFunction(l=>window.SGP_I18N?.language===l,lang);await p.goBack();await p.waitForFunction(l=>window.SGP_I18N?.language===l,lang);await open('/next/');assert.equal(new URL(p.url()).searchParams.get('lang'),lang);});
 await check('QA02-body-'+pre,async()=>{await open('/?lang='+lang);await p.waitForFunction(t=>document.querySelector('h1').textContent===t,translations[lang]||original);assert.equal(await p.locator('h1').textContent(),translations[lang]||original);if(lang!=='ko'){assert.equal(await p.locator('html').getAttribute('data-sgp-body-translation'),'complete');assert.ok(!(await p.title()).includes(original));}});
 await check('QA02-accessibility-'+pre,async()=>{await open('/?lang='+lang);if(lang!=='ko')assert.equal(await p.locator('header button').getAttribute('aria-label'),help[lang]);});
 if(lang!=='ko'){
 await check('QA03-original-'+pre,async()=>{await open('/?lang='+lang+'&original=ko');assert.equal(await p.locator('h1').textContent(),original);assert.equal(await p.locator('html').getAttribute('data-sgp-body-translation'),'original');assert.equal(await p.locator('#download').getAttribute('href'),'/evidence.pdf');await p.locator('#next').click();await p.waitForURL('**/next/?lang='+lang);assert.equal(new URL(p.url()).searchParams.has('original'),false);});
 await check('QA05-partial-'+pre,async()=>{await open('/partial/?lang='+lang);assert.equal(await p.locator('#missing').textContent(),'추가 검증 필요');assert.notEqual(await p.locator('html').getAttribute('data-sgp-body-translation'),'complete');assert.ok(await p.locator('.sgp-lang-guide').count());});
 }
 }
 await context.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
 console.log(JSON.stringify({scope:'synthetic loopback browser; actual deployed-version source JS; original 66 assertions; not live whole-site or translation linguistic QA',results},null,2));
 process.exitCode=results.some(x=>x.status==='FAIL')?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;});
