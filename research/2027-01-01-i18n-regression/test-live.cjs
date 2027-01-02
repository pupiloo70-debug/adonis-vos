'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {blocked,safeMessage,safeFetch}=require('./privacy-guard.cjs');
const expected=JSON.parse(fs.readFileSync(process.argv[2]||'live-inventory.json','utf8'));
const langs=['ko','en','ja','zh','es','fr','de'];
const origin=expected.site;
if(origin!=='https://sgp-qsv-archive.pupiloo70.chatgpt.site'||blocked(JSON.stringify(expected)))throw Error('Inventory origin or privacy check failed');
const route=(p)=>{try{p=decodeURI(p)}catch{};return p.replace(/\/index\.html$/,'/');};
const clean=(u)=>{const p=new URL(u);p.hash='';return p.href;};
const output=process.env.LIVE_REPORT||'live-report.json';
async function pool(items,n,fn){let i=0;const results=[];await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;results[k]=await fn(items[k],k)}}));return results}

// Inspect actual DOM text, not only the catalog completion flag. Explicitly protected
// original records and case identifiers remain unchanged by design.
async function untranslatedBody(page){
 return page.evaluate(()=>{
  const skip='script,style,noscript,template,.sgp-language-top,.sgp-lang-guide,.sgp-lang-global-menu,.sgp-full-translation-note,.language-switcher,.language-directory,[data-source-original],[translate="no"]';
  const scopes=window.SGP_PAGE_CATALOG?.scope==='legacy_body'?[document.body]:[...document.querySelectorAll('main,footer')];
  const residual=[];
  // Permit only case identifiers found in this route's exact-source catalog.
  // Never strip arbitrary Korean text or case-like strings absent from the source.
  const ids=new Set(Object.keys(window.SGP_PAGE_CATALOG?.dict||{}).flatMap(t=>t.match(/(?<!\d)\d{2,4}[가-힣]{1,4}\d+(?!\d)/g)||[]));
  for(const el of scopes){
   const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   let node;while(node=walk.nextNode()){
    const t=node.nodeValue.trim();
    const prose=t.replace(/(?<!\d)\d{2,4}[가-힣]{1,4}\d+(?!\d)/g,m=>ids.has(m)?'':m);
    if(!/[가-힣]/.test(prose)||node.parentElement?.closest(skip))continue;
    if(node.parentElement?.getClientRects().length)residual.push(t.slice(0,150));
   }
  }
  return residual.slice(0,8);
 });
}


 // Independent layout metric: viewport emulation, not physical-device or linguistic QA.
 const responsiveWidths=[320,360,390,412,1280];
 async function responsiveProbe(page){
  const previous=page.viewportSize();
  const results=[];
  try{
   for(const width of responsiveWidths){
    try{
     await page.setViewportSize({width,height:width<500?844:900});
     const metrics=await page.evaluate(()=>{const root=document.scrollingElement||document.documentElement;const client=document.documentElement.clientWidth;const scroll=root.scrollWidth;return {client,scroll,overflow:Math.max(0,scroll-client)}});
     const valid=metrics.client>0&&Number.isFinite(metrics.scroll);
     results.push({width,...metrics,state:!valid?'unexecuted':metrics.overflow>1?'fail':'pass'});
    }catch(e){results.push({width,state:'unexecuted',error:safeMessage(e.message).slice(0,160)})}
   }
  }finally{if(previous)await page.setViewportSize(previous);}
  return results;
 }
 async function responsiveSelfTest(browser){
  const ctx=await browser.newContext();
  const page=await ctx.newPage();
  const fixtures=[
   ['normal','<main>normal</main>','main{width:100%}','pass'],
   ['overflow','<main>overflow</main>','main{width:calc(100vw + 60px)}','fail'],
   ['contained','<main><table><tr><td>local scrolling</td></tr></table></main>','main{width:100%;overflow-x:auto}table{width:2000px}','pass']
  ];
  let passed=0;
  try{
   for(const [name,body,css,want] of fixtures){
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}'+css+'</style>'+body);
    const rows=await responsiveProbe(page);
    for(const row of rows){if(row.state!==want)throw Error('Responsive probe self-test '+name+' width '+row.width+' got '+row.state);passed++;}
   }
  }finally{await ctx.close();}
  return passed;
 }

(async()=>{
 const response=await safeFetch(origin+'/assets/language-coverage.json',{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('coverage manifest HTTP '+response.status);
 const coverage=await response.json();
 const current=new Map(coverage.pages.map(x=>[x.path,x]));
 const alias=new Map([...current.keys()].filter(x=>x.endsWith('.html')).map(x=>[x.slice(0,-5),x]));
 const canonicalPath=p=>alias.get(route(p).replace(/\/$/,''))||route(p);
 const navResponse=await safeFetch(origin+'/assets/language-navigation.js',{signal:AbortSignal.timeout(30000)});
 if(!navResponse.ok)throw Error('live navigation HTTP '+navResponse.status);
 const navVersion=createHash('sha256').update(Buffer.from(await navResponse.arrayBuffer())).digest('hex').slice(0,16);
 const indexResponse=await safeFetch(origin+'/assets/text-records.json',{signal:AbortSignal.timeout(30000)});
 if(!indexResponse.ok)throw Error('text record index HTTP '+indexResponse.status);
 const textIndex=await indexResponse.json();
 const sample=Object.keys(textIndex).find(k=>/\.txt$/i.test(k)&&textIndex[k].size>0&&textIndex[k].size<20000);
 if(!sample)throw Error('no bounded text-reader sample');
 const sampleResponse=await safeFetch(new URL(sample,origin),{signal:AbortSignal.timeout(30000)});
 if(!sampleResponse.ok)throw Error('sample HTTP '+sampleResponse.status);
 const sampleBytes=Buffer.from(await sampleResponse.arrayBuffer());
 if(createHash('sha256').update(sampleBytes).digest('hex')!==textIndex[sample].sha256)throw Error('live original hash mismatch');
 const sampleText=new TextDecoder('utf-8',{fatal:true}).decode(sampleBytes);
 const removed=expected.routes.filter(x=>!current.has(x));
 const paths=[...new Set([...expected.routes,...current.keys()])];
 const cases=paths.flatMap(path=>langs.map(lang=>({path,lang})));
 // Read static response bodies independently of Playwright's fast gateway navigation.
 // A redirect may discard its response body; raw privacy checking must not depend on it.
 const rawChecks=await pool(paths,10,async path=>{
  try{
   const r=await safeFetch(new URL(path,origin),{signal:AbortSignal.timeout(30000)});
   return {path,ok:r.ok&&!blocked(await r.text())};
  }catch(e){return {path,ok:false,error:safeMessage(e.message).slice(0,160)}}
 });

 if(blocked(JSON.stringify(expected)))throw Error('Private reference in inventory (suppressed)');
 const foundLinks=new Set(expected.links);
 const browser=await chromium.launch({headless:true});
 const layoutSelfTest=await responsiveSelfTest(browser);
 const contexts=await Promise.all(Array.from({length:6},()=>browser.newContext({viewport:{width:390,height:844}})));
 let next=0; const results=[];
 let blockedRequests=0;
 for(const ctx of contexts)await ctx.route('**/*',r=>{if(blocked(r.request().url())){blockedRequests++;return r.abort()}return r.continue()});
 await Promise.all(contexts.map(async ctx=>{
  const page=await ctx.newPage();
  while(next<cases.length){
   const c=cases[next++],errors=[];const onError=e=>errors.push(safeMessage(e.message).slice(0,250));page.on('pageerror',onError);
   const item={...c,errors:[]};
   try{
    const dest=new URL(c.path,origin);dest.searchParams.set('lang',c.lang);if(c.path==='/text-reader/')dest.searchParams.set('file',sample);
    const res=await page.goto(dest.href,{waitUntil:'domcontentloaded',timeout:30000});
    if(!res||!res.ok())throw Error('HTTP '+res?.status());
    
    await page.waitForFunction(l=>window.SGP_I18N?.language===l,c.lang,{timeout:12000});
    if(blocked(await page.content()))item.errors.push('Private reference in rendered public page (suppressed)');
    if(c.path==='/text-reader/')await page.waitForFunction(expected=>document.getElementById('file-status')?.textContent.includes(expected),textIndex[sample].sha256,{timeout:12000});
    const state=await page.evaluate(()=>{
     const root=document.documentElement;
     const anchors=[...document.querySelectorAll('a[href],link[href],script[src],img[src],iframe[src],source[src],video[src]')].map(e=>({tag:e.tagName,u:e.href||e.src,raw:e.getAttribute('href')||e.getAttribute('src'),choice:!!e.closest('.language-menu,.language-directory,[data-sgp-language-choice]'),download:e.hasAttribute('download'),original:e.hasAttribute('data-sgp-original-view')}));
     return {caseIdPresent:[...document.querySelectorAll('main span')].some(e=>e.textContent.trim()==='#2023헌바420'),navVersion:new URL(document.querySelector('script[src*="/assets/language-navigation.js"]')?.src||location.href).searchParams.get('v'),sourceContent:document.querySelector('#file-content')?.textContent??null,lang:window.SGP_I18N.language,charset:document.characterSet,body:root.dataset.sgpBodyTranslation||null,title:document.title,chooser:!!document.querySelector('.language-switcher,.language-directory'),saved:localStorage.getItem('sgp-qsv-language'),links:anchors,mojibake:document.body.innerText.includes('\uFFFD')};
    });
    const effective=canonicalPath(new URL(page.url()).pathname), gateway=/^\/(en|ja|zh|es|fr|de)\/$/.test(c.path);
    const expectedEffective=gateway&&c.path!==('/'+c.lang+'/')?(c.lang==='ko'?'/':'/'+c.lang+'/'):c.path;
    if(effective!==expectedEffective)item.errors.push('unexpected effective route '+effective);
    if(state.navVersion!==navVersion)item.errors.push('live source version changed or stale asset');
    if(c.path==='/text-reader/'&&state.sourceContent!==sampleText)item.errors.push('reader source bytes rendered differently');
    if(c.path==='/records/lp728/constitutional-review-20261018/analysis/'&&!state.caseIdPresent)item.errors.push('protected case identifier changed');
    if(state.charset.toUpperCase()!=='UTF-8')item.errors.push('charset '+state.charset);
    if(state.lang!==c.lang||state.saved!==c.lang)item.errors.push('language preference mismatch');
    if(c.lang!=='ko'){
     const navResidual=await page.evaluate(()=>[...document.querySelectorAll('header a,nav a,.breadcrumb a,.breadcrumbs a')].filter(a=>a.getClientRects().length&&!a.closest('.language-menu,.language-directory,[data-source-original],[translate="no"]')&&/^(정정 기록|정정 이력|AI 규칙 게시판|민사 항소 준비|역사적 원점 자료|AI 판사 연구)$/.test(a.innerText.trim())).map(a=>a.innerText));
     if(navResidual.length)item.errors.push('known navigation label untranslated: '+JSON.stringify(navResidual));
    }
    if(!state.chooser)item.errors.push('language selector absent');
    if(state.mojibake)item.errors.push('replacement character in visible text');
    const p=current.get(effective);
    if(c.lang!=='ko'&&!/^\/(en|ja|zh|es|fr|de)\/$/.test(effective)){
     const missing=(p?.missing_static_nodes?.[c.lang]||0)+(p?.missing_dynamic_fields?.[c.lang]||0);
     item.missing=missing;item.body=state.body;
     if(missing>0&&state.body==='complete')item.errors.push('false full-translation claim');
     if(p&&missing===0&&state.body!=='complete')item.errors.push('catalog aligned but actual render not complete');
     if(p&&missing===0){const residual=await untranslatedBody(page);if(residual.length)item.errors.push('untranslated visible body: '+JSON.stringify(residual));}
     if(missing>0&&state.body!=='pending')item.errors.push('pending notice absent');
    }
    for(const a of state.links){
     if(blocked(a.raw)||blocked(a.u)){item.errors.push('Private reference in DOM (suppressed)');continue;}
     if(!a.u||!/^https?:/.test(a.u))continue;
     const u=new URL(a.u);foundLinks.add(clean(a.u));
     if(a.tag==='A'&&u.origin===origin&&a.raw&&!a.raw.startsWith('#')&&!a.choice&&!a.download&&!a.original&&/\/$|\.html$/i.test(u.pathname)&&u.searchParams.get('lang')!==c.lang)item.errors.push('language lost: '+u.pathname);
    }
    // A dynamic original-text element must never be replaced by the translation observer.
    if(c.path==='/text-reader/'&&c.lang!=='ko'){
     const preserved=await page.evaluate(async()=>{
      const el=document.createElement('p');el.dataset.sourceOriginal='';el.textContent='원문 열람';document.body.append(el);
      await new Promise(r=>setTimeout(r,100));const ok=el.textContent==='원문 열람';el.remove();return ok;
     });
     if(!preserved)item.errors.push('original text mutated');
    }
    item.layout=await responsiveProbe(page);
   }catch(e){item.errors.push(safeMessage(e.message).slice(0,300))}
   item.errors.push(...errors);page.off('pageerror',onError);item.errors=[...new Set(item.errors.map(safeMessage))];item.ok=item.errors.length===0;results.push(item);
   if(results.length%50===0)fs.writeFileSync(output,JSON.stringify({status:"in_progress",expected:cases.length,cases:results},null,2));
   if(results.length%50===0)console.log('BROWSER_PROGRESS',results.length,'/',cases.length,'failed',results.filter(x=>!x.ok).length);
  }
 }));
 // User-reported flow: Korean start, switch on the article, then scroll to its bottom.
 const fullArticle='/news/2026-12-09-safety-and-civilizational-survival/';
 const switchResults=[];
 const switchContext=await browser.newContext({viewport:{width:390,height:844}});
 await switchContext.route('**/*',r=>{if(blocked(r.request().url())){blockedRequests++;return r.abort()}return r.continue()});
 const switchPage=await switchContext.newPage();
 for(const lang of langs.filter(l=>l!=='ko')){
  const item={path:fullArticle,lang,ok:false,errors:[]};
  try{
   await switchPage.goto(new URL(fullArticle+'?lang=ko',origin).href,{waitUntil:'domcontentloaded'});
   await switchPage.waitForFunction(()=>window.SGP_I18N?.language==='ko');
   await switchPage.locator('.language-switcher summary').first().click();
   await switchPage.locator('.language-switcher a[href*="lang='+lang+'"]').first().click();
   await switchPage.waitForFunction(l=>window.SGP_I18N?.language===l&&document.documentElement.dataset.sgpBodyTranslation==='complete',lang,{timeout:15000});
   await switchPage.locator('main article p').last().scrollIntoViewIfNeeded();
   await switchPage.locator('main section').last().scrollIntoViewIfNeeded();
   const state=await switchPage.evaluate(()=>({lang:document.documentElement.lang,body:document.querySelector('main').innerText,scroll:window.scrollY,title:document.querySelector('main h1').innerText}));
   if(state.lang!==lang||/[가-힣]/.test(state.body)||state.scroll<=0||!state.title)item.errors.push('full article render or scroll failed');
   await switchPage.reload({waitUntil:'domcontentloaded'});
   await switchPage.waitForFunction(l=>window.SGP_I18N?.language===l&&document.documentElement.dataset.sgpBodyTranslation==='complete',lang,{timeout:15000});
   if(await switchPage.locator('main').innerText().then(t=>/[가-힣]/.test(t)))item.errors.push('Korean returned after reload');
  }catch(e){item.errors.push(safeMessage(e.message).slice(0,300))}
  item.errors=item.errors.map(safeMessage);item.ok=item.errors.length===0;switchResults.push(item);
 }

 // Every newly completed page must work when language is changed midway through browsing.
 const batchRoutes=['/languages/','/memorial/hangyeol-introduction/','/ai-rule-board/corrections/','/ai-rule-board/a-r3-independent-research-20261205/sources/friday/','/ai-rule-board/approvals/','/records/lp728/zerotyph-leaflet-200807/','/records/lp728/reference-documents/'];
 for(const path of batchRoutes)for(const lang of langs.filter(l=>l!=='ko')){
  const item={path,lang,ok:false,errors:[]};
  try{
   await switchPage.goto(new URL(path+'?lang=ko',origin).href,{waitUntil:'domcontentloaded'});
   await switchPage.waitForFunction(()=>window.SGP_I18N?.language==='ko');
   if(path==='/languages/'){
    // Directory choices intentionally open the selected-language home.
    await switchPage.locator('.language-directory a[data-sgp-language-choice="'+lang+'"]').click();
    await switchPage.waitForFunction(l=>window.SGP_I18N?.language===l&&localStorage.getItem('sgp-qsv-language')===l,lang,{timeout:15000});
    if(new URL(switchPage.url()).pathname!=='/')item.errors.push('language directory did not open home');
    await switchPage.goto(new URL(path+'?lang='+lang,origin).href,{waitUntil:'domcontentloaded'});
   }else{
   await switchPage.locator('.language-switcher summary').first().click();
   await switchPage.locator('.language-switcher a[href*="lang='+lang+'"]').first().click();
   }
   await switchPage.waitForFunction(l=>window.SGP_I18N?.language===l&&document.documentElement.dataset.sgpBodyTranslation==='complete',lang,{timeout:15000});
   await switchPage.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
   const residual=await untranslatedBody(switchPage);
   if(residual.length)item.errors.push('Korean text after switch and scroll: '+JSON.stringify(residual));
   await switchPage.reload({waitUntil:'domcontentloaded'});
   await switchPage.waitForFunction(l=>window.SGP_I18N?.language===l&&document.documentElement.dataset.sgpBodyTranslation==='complete',lang,{timeout:15000});
   if((await untranslatedBody(switchPage)).length)item.errors.push('Korean returned after reload');
  }catch(e){item.errors.push(safeMessage(e.message).slice(0,300))}
  item.errors=item.errors.map(safeMessage);item.ok=item.errors.length===0;switchResults.push(item);
 }
 await switchContext.close();
 console.log('ARTICLE_SWITCH_REGRESSION',JSON.stringify(switchResults));
 await browser.close();
 fs.writeFileSync(output,JSON.stringify({status:"browser_complete_links_pending",expected:cases.length,cases:results},null,2));
 const links=[...foundLinks].filter(x=>{try{const u=new URL(x);return !blocked(x)&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&u.hostname.includes('.')&&!/^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname)}catch{return false}});
 // Collapse visitor-language query variants; keep parameters that identify actual resources.
 const unique=[...new Set(links.map(x=>{const u=new URL(x);if(u.origin===origin){u.searchParams.delete('lang');u.searchParams.delete('original')}return u.href}))];
 const linkResults=await pool(unique,10,async u=>{
  const internal=new URL(u).origin===origin;
  try{
   let r=await safeFetch(u,{method:'HEAD',signal:AbortSignal.timeout(15000)});
   const headStatus=r.status;
   if([403,404,405,410,501].includes(r.status)){r=await safeFetch(u,{headers:{Range:'bytes=0-0'},signal:AbortSignal.timeout(15000)});await r.body?.cancel()}
   if(internal&&new URL(u).pathname.endsWith('.json')&&r.ok){const j=await safeFetch(u,{signal:AbortSignal.timeout(15000)});if(!j.ok||blocked(await j.text()))return {url:u,internal,state:'privacy_violation'};}
   return {url:u,internal,headStatus,status:r.status,state:r.ok?'reachable':[404,410].includes(r.status)?'missing':'unverified',final:r.url};
  }catch(e){return {url:u,internal,state:'unverified',error:safeMessage(e.message).slice(0,160)}}
 });
 const layoutRows=results.flatMap(r=>r.layout||[]);
 const layoutExpected=cases.length*responsiveWidths.length;
 const layoutPass=layoutRows.filter(r=>r.state==='pass').length;
 const layoutFail=layoutRows.filter(r=>r.state==='fail').length;
 const summary={layout_widths:responsiveWidths,layout_expected:layoutExpected,layout_pass:layoutPass,layout_fail:layoutFail,layout_unexecuted:layoutExpected-layoutPass-layoutFail,layout_selftest_pass:layoutSelfTest,raw_html_checks:rawChecks.length,raw_html_failures:rawChecks.filter(x=>!x.ok).length,blocked_private_requests:blockedRequests,privacy_violations:linkResults.filter(x=>x.state==='privacy_violation').length,routes:paths.length,languages:langs.length,browser_cases:cases.length,browser_pass:results.filter(x=>x.ok).length,browser_fail:results.filter(x=>!x.ok).length,removed_routes:removed,article_switch_cases:switchResults.length,article_switch_pass:switchResults.filter(x=>x.ok).length,article_switch_fail:switchResults.filter(x=>!x.ok).length,translation_pending:coverage.translation_pending,missing_static:coverage.total_missing_static_node_language_pairs,missing_foi:coverage.total_missing_foi_field_language_pairs,links:{total:linkResults.length,reachable:linkResults.filter(x=>x.state==='reachable').length,missing:linkResults.filter(x=>x.state==='missing').length,unverified:linkResults.filter(x=>x.state==='unverified').length}};
 fs.writeFileSync(output,JSON.stringify({summary,cases:results,article_switch:switchResults,raw_html:rawChecks,links:linkResults},null,2)+'\n');console.log('LIVE_SUMMARY',JSON.stringify(summary));
 // Partial translation is never a full release pass. Preserve visibility into infrastructure/external failures.
 if(summary.layout_fail||summary.layout_unexecuted||summary.raw_html_failures||summary.blocked_private_requests||summary.privacy_violations||summary.browser_fail||summary.article_switch_fail||removed.length||summary.translation_pending||summary.missing_static||summary.missing_foi||summary.links.missing||summary.links.unverified)process.exitCode=1;
})().catch(e=>{console.error(safeMessage(e.message));process.exitCode=1});

