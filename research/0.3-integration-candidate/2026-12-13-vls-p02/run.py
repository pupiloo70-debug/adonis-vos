import pathlib as P, hashlib as H, subprocess as S, json, datetime as D, re, difflib, os, shutil, sys
root=P.Path(__file__).resolve().parent; os.chdir(root)
orig=root/'original'; cand=root/'candidate'; logs=root/'logs'
def sha(p):return H.sha256(p.read_bytes()).hexdigest()
def blob(p):
 b=p.read_bytes();return H.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
def atom(p,b):
 t=p.with_name(p.name+'.tmp');t.write_bytes(b);assert t.read_bytes()==b;os.replace(t,p);assert p.read_bytes()==b
expected={'caselaw-validator.mjs':'6a866dd4667eeded532a83a1933a91c5c28f00fd','fixture.mjs':'de224d65947c412affe645f9359d83855380563c','litigation-support.mjs':'a5362b25eca251188d72d66eaca3a35431bc5464','litigation-support.test.mjs':'ac703fea35ea7b5b810d9f9a790ec2ce7e4a8ff3','registry-isolation.test.mjs':'d1a6e50ce5a600479d6a0af9132033b0bd5ef2b0','validator.test.mjs':'8a686860fdae519743d2c3d62345521449ce21ff'}
assert all(blob(orig/n)==s for n,s in expected.items()); before={p.name:sha(p) for p in orig.glob('*.mjs')}; assert all(sha(cand/n)==s for n,s in before.items());receipts=[]
base=['litigation-support.test.mjs','registry-isolation.test.mjs','validator.test.mjs'];attack=['issue-isolation.test.mjs']
def run(label,folder,files):
 command=['node','--test',*files]; now=D.datetime.now(D.timezone.utc);p=S.run(command,cwd=folder,capture_output=True,timeout=30); out=logs/(label+'.stdout');err=logs/(label+'.stderr');atom(out,p.stdout);atom(err,p.stderr);txt=p.stdout.decode(); counts={k:int(re.search(r'^# '+k+r' (\d+)',txt,re.M).group(1)) for k in ['tests','pass','fail','skipped']};r={'id':label,'utc':now.isoformat(),'kst':now.astimezone(D.timezone(D.timedelta(hours=9))).isoformat(),'cwd':folder.name,'command':command,'command_sha256':H.sha256(json.dumps(command).encode()).hexdigest(),'input_sha256':{f.name:sha(f) for f in folder.glob('*.mjs')},'stdout':str(out.relative_to(root)),'stdout_sha256':sha(out),'stderr':str(err.relative_to(root)),'stderr_sha256':sha(err),'exit_code':p.returncode,'counts':counts,'expected':'5 attacks fail before patch; all other runs pass' if label=='before_attacks' else 'all pass','actual':counts,'reused':False};receipts.append(r);print(label,p.returncode,counts);return r
run('before_regression',orig,base);run('before_attacks',orig,attack)
p=cand/'litigation-support.mjs';old=p.read_text();new=old.replace('  const seen=new Set();\n  const rows=p.issues.map(i=>{\n   if(!i||!str(i.id)||seen.has(i.id)||!str(i.question)||!str(i.controller)||![\'AVAILABLE\',\'NOT_PROVIDED\',\'UNKNOWN\'].includes(i.access)||![\'REPORTED\',\'VERIFIED\',\'UNKNOWN\'].includes(i.fact_status)||![\'PENDING\',\'REPORTED\',\'VERIFIED\'].includes(i.correction))throw Error(\'INVALID_ISSUE\');\n   seen.add(i.id);', '''  const counts=new Map();
  for(const i of p.issues) if(i&&str(i.id)) counts.set(i.id,(counts.get(i.id)??0)+1);
  const held_issues=[];
  const rows=p.issues.flatMap((i,index)=>{
   const duplicate=i&&str(i.id)&&counts.get(i.id)>1;
   if(duplicate||!i||!str(i.id)||!str(i.question)||!str(i.controller)||!['AVAILABLE','NOT_PROVIDED','UNKNOWN'].includes(i.access)||!['REPORTED','VERIFIED','UNKNOWN'].includes(i.fact_status)||!['PENDING','REPORTED','VERIFIED'].includes(i.correction)){
    held_issues.push({index,id:i&&str(i.id)?i.id:null,reason:duplicate?'DUPLICATE_ISSUE_ID':'INVALID_ISSUE',original:i});return [];
   }''');assert new!=old
# FlatMap accepts the unchanged row object as one element. Add explicit partial status only when held.
new=new.replace('outcome:p.outcome,rows,citations,','outcome:p.outcome,rows,...(held_issues.length?{held_issues,issue_review_status:rows.length?\'PARTIAL_ISSUE_QUARANTINE\':\'NO_VALID_ISSUES\'}:{}),citations,');assert new!=old
patch=''.join(difflib.unified_diff(old.splitlines(True),new.splitlines(True),fromfile='original/litigation-support.mjs',tofile='candidate/litigation-support.mjs'));atom(root/'candidate.patch',patch.encode())
status='LOCAL_CANDIDATE';rollback=False
try:
 atom(p,new.encode()); a=run('after_attacks',cand,attack);b=run('after_regression',cand,base);assert a['exit_code']==b['exit_code']==0
except Exception:
 atom(p,(orig/p.name).read_bytes());assert sha(p)==before[p.name];status='FAILED_TRACEABILITY_OR_TEST_ROLLED_BACK';rollback=True
now=D.datetime.now(D.timezone.utc);manifest={'run_id':'VLS-P02-20261213-01','utc':now.isoformat(),'kst':now.astimezone(D.timezone(D.timedelta(hours=9))).isoformat(),'current_main_commit':'777ab4e191f9d33a78f1cb33fc457d1edaabc169','source_base_commit':'777ab4e191f9d33a78f1cb33fc457d1edaabc169','integration_reference_commit':'42122a759b1bdf9d9c4d692988ea7320cd983a72','related_paths':['research/2026-12-05-caselaw-registry-isolation/candidate/','research/0.3-local-correction.3/','research/0.3-local-correction.4/'],'previous_manifest_sha256':None,'previous_public_manifest_declared_sha256':'4c4d43a156429ee308b9f34acecfaf120065ff6bdc5778bd41ad03532375d5ac','previous_manifest_status':'PUBLISHED_DIGEST_ONLY_LOCAL_BYTES_NOT_VERIFIED; chain not closed','public_git_blobs':expected,'before_sha256':before,'after_sha256':{p.name:sha(p) for p in cand.glob('*.mjs')},'patch_sha256':sha(root/'candidate.patch'),'fixture':{'path':'original/issue-isolation.test.mjs','sha256':before['issue-isolation.test.mjs'],'synthetic_only':True},'environment':{'node':S.check_output(['node','--version'],text=True).strip(),'python':sys.version,'direct_git':'DNS failure; connector text and exact Git blob verification'},'receipts':receipts,'status':status,'rollback':rollback,'rollback_reason':'test or trace failure' if rollback else None,'retest_receipts':['after_attacks','after_regression'],'previous_results_reused':False,'unexecuted':['CentralCore 24','correction3 Python 132','bridge 14','integration 33','audit 35','guard 68'],'scope':'local synthetic only; no public write, deployment, approval or case data; no rule change'}
try:
 atom(root/'EXECUTION-MANIFEST.json',(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()); files=sorted(p for p in root.rglob('*') if p.is_file() and p.name!='SHA256SUMS');atom(root/'SHA256SUMS',''.join(f'{sha(p)}  {p.relative_to(root)}\n' for p in files).encode());assert all(sha(p) in (root/'SHA256SUMS').read_text() for p in files)
except Exception:
 atom(cand/'litigation-support.mjs',(orig/'litigation-support.mjs').read_bytes());raise
