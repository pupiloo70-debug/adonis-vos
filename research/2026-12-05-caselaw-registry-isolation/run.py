from pathlib import Path
import hashlib,json,datetime,subprocess,os,re,sys,difflib,shutil
root=Path(__file__).resolve().parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
KST=datetime.timezone(datetime.timedelta(hours=9))
def now():return datetime.datetime.now(datetime.timezone.utc)
def atomic(p,s):
 t=p.with_name(p.name+'.tmp');t.write_bytes(s);assert t.read_bytes()==s;os.replace(t,p)
def js(p,obj):atomic(p,(json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode())
def snapshot(d):return {p.name:sha(p) for p in sorted(d.iterdir()) if p.is_file()}
orig=root/'original';cand=root/'candidate';before=snapshot(orig);assert before==snapshot(cand)
expected={'caselaw-validator.mjs':'79a630d08166c00b299b98aaf1f97d9be8fe7d73','fixture.mjs':'de224d65947c412affe645f9359d83855380563c','validator.test.mjs':'8a686860fdae519743d2c3d62345521449ce21ff','litigation-support.mjs':'a5362b25eca251188d72d66eaca3a35431bc5464','litigation-support.test.mjs':'ac703fea35ea7b5b810d9f9a790ec2ce7e4a8ff3'}
for f,v in expected.items():assert subprocess.check_output(['git','hash-object',str(orig/f)],text=True).strip()==v
receipts=[]
def run(label,d,files,expect):
 cmd=['node','--test',*files];start=now();inputs=snapshot(d);p=subprocess.run(cmd,cwd=d,capture_output=True,timeout=30);end=now();o=root/'logs'/f'{label}.stdout';e=root/'logs'/f'{label}.stderr';atomic(o,p.stdout);atomic(e,p.stderr);counts={k:int(m.group(1)) if (m:=re.search(r'^# '+k+r' (\d+)$',p.stdout.decode(),re.M)) else None for k in ['tests','pass','fail','skipped']};assert snapshot(d)==inputs
 r={'id':label,'utc_start':start.isoformat(),'utc_end':end.isoformat(),'kst_start':start.astimezone(KST).isoformat(),'kst_end':end.astimezone(KST).isoformat(),'cwd':d.name,'command':cmd,'command_sha256':hashlib.sha256(json.dumps(cmd,separators=(',',':')).encode()).hexdigest(),'inputs_sha256':inputs,'stdout':str(o.relative_to(root)),'stdout_sha256':sha(o),'stderr':str(e.relative_to(root)),'stderr_sha256':sha(e),'exit_code':p.returncode,'expected':expect,'actual':counts,'unexecuted':0 if counts['tests'] is not None else len(files),'reused_result':False};receipts.append(r);js(root/'receipts.json',receipts);print(label, p.returncode,counts)
run('before_attacks',orig,['registry-isolation.test.mjs'],'malformed sources blocked, independent valid rows retained')
run('before_regression',orig,['validator.test.mjs','litigation-support.test.mjs'],'existing contract passes')
f=cand/'caselaw-validator.mjs';s=f.read_text();t=s.replace("const registry = structuredClone(records);","const registry = structuredClone(records);\n  const nonblank = x => typeof x === 'string' && x.trim().length > 0;\n  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);")
t=t.replace("if (!c || typeof c !== 'object')", "if (!object(c) || !nonblank(c.id))").replace("registry.filter(r=>r.id===c.id)","registry.filter(r=>object(r)&&r.id===c.id)")
t=t.replace("!r.text?.includes(c.quote)","typeof r.text!=='string'||!r.text.includes(c.quote)").replace("if(c.proposition!==r.proposition)","if(!nonblank(r.proposition)||!nonblank(c.proposition)||c.proposition!==r.proposition)")
t=t.replace("if(r.dissentRequired && c.dissent!==r.dissent) reasons.push('DISSENT_OMITTED');","if(typeof r.dissentRequired!=='boolean') reasons.push('DISSENT_REQUIREMENT_UNVERIFIED');\n        else if(r.dissentRequired && (!nonblank(r.dissent)||!nonblank(c.dissent)||c.dissent!==r.dissent)) reasons.push('DISSENT_OMITTED');")
assert s!=t
patch=''.join(difflib.unified_diff(s.splitlines(True),t.splitlines(True),fromfile='a/caselaw-validator.mjs',tofile='b/caselaw-validator.mjs'))
atomic(root/'candidate.patch',patch.encode());atomic(f,t.encode())
try:
 assert snapshot(orig)==before
 after=snapshot(cand);assert {k for k in before if before[k]!=after[k]}=={'caselaw-validator.mjs'}
 run('after_attacks',cand,['registry-isolation.test.mjs'],'all 10 new contract tests pass')
 run('after_regression',cand,['validator.test.mjs','litigation-support.test.mjs'],'all 31 existing tests pass')
 assert all(x['exit_code']==0 for x in receipts[-2:]);assert snapshot(orig)==before and snapshot(cand)==after
 rollback={'performed':False,'reason':'original intact; only candidate changed; tests pass'}
except Exception as ex:
 atomic(f,(orig/f.name).read_bytes());after=snapshot(cand);rollback={'performed':True,'reason':str(ex),'verified':after==before};raise
finally:
 utc=now();prev=root/'previous-manifest.json';manifest={'run_id':'VLS-REGISTRY-20261205-01','utc':utc.isoformat(),'kst':utc.astimezone(KST).isoformat(),'main_commit':'5eef23eb40cc3b085df822e9421d1c423eec4942','previous_main':'5eef23eb40cc3b085df822e9421d1c423eec4942','integration_baseline_commit':'42122a759b1bdf9d9c4d692988ea7320cd983a72','previous_manifest_sha256':sha(prev),'previous_manifest_status':'prior ZIP manifest matches separately attached manifest and prior SHA256SUMS; not full chain audit','related_paths':['research/2026-11-27-caselaw-validator-candidate/','research/2026-11-30-victim-litigation-support/'],'public_git_blobs':expected,'environment':{'node':subprocess.check_output(['node','-v'],text=True).strip(),'python':sys.version,'direct_git_fetch':'DNS failure; connector read plus exact Git blob checks'},'fixture':{'path':'original/registry-isolation.test.mjs','sha256':before['registry-isolation.test.mjs'],'synthetic_only':True},'before_sha256':before,'after_sha256':after,'patch_sha256':sha(root/'candidate.patch'),'receipts':receipts,'retest_reference':{'before_attacks':'after_attacks','before_regression':'after_regression'},'change_traceability':'VERIFIED_LOCAL_BYTES' if not rollback['performed'] else 'ROLLED_BACK','rollback':rollback,'previous_results_reused':False,'source_bytes_reused':'prior ZIP validator and VLS original sources verified against current public blob; fixture and validator tests reconstructed from connector and verified','historical_not_reexecuted':{'core02':24,'correction3':132,'bridge':14,'integration':33,'audit':35,'guard':68},'unverified_this_run':['P01-P05 full guard execution','G1-G9 exact mapping','live court source','default integration','independent external reproduction'],'rule_change':False,'public_write':False,'production_integration':False,'total_score':None,'legal_liability':'NOT_ADJUDICATED','civic_trace':'0.4.5','0.4.6':'HOLD'};js(root/'EXECUTION-MANIFEST.json',manifest)
