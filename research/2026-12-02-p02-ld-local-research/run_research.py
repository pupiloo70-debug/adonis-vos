import hashlib, json, subprocess, datetime, pathlib, os, re, shutil, difflib, sys
R=pathlib.Path(__file__).resolve().parent
os.chdir(R)
H=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def utc(): return datetime.datetime.now(datetime.timezone.utc)
def stamp():
 t=utc();return {'utc':t.isoformat(),'kst':t.astimezone(datetime.timezone(datetime.timedelta(hours=9))).isoformat()}
def atomic(p,b):
 p=pathlib.Path(p); t=p.with_name(p.name+'.tmp');t.write_bytes(b);assert t.read_bytes()==b;os.replace(t,p);assert p.read_bytes()==b
def jwrite(p,obj):atomic(p,(json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode())
def tree(root):return {str(p.relative_to(root)):H(p) for p in sorted(pathlib.Path(root).rglob('*')) if p.is_file()}
def gitblob(p):
 b=pathlib.Path(p).read_bytes();return hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
base='baseline/src/p02-input-boundary.mjs'; cand='candidate/src/p02-input-boundary.mjs'
assert gitblob(base)=='c738dae941fc8d187f825852c65247f9098c51d4'
assert gitblob('baseline/tests/p02-input-boundary.test.mjs')=='e5c1632d93663f6773e0d91a0d31ff7f4dd7cd05'
prev=H('chain/previous-manifest.json'); assert prev=='83e499f12d2980c0dbf5805a3c989d2ce2431ec9a8c35acbd2ccf5bfdb71ca99'
pre=tree('baseline')
m={'run_id':'P02-LD-20261202-01',**stamp(),'main_commit':'a97b1fadd0f2e908817b7fc8beecbf0cc222a849','previous_main':'a5c17fb24b9682d68fc6b7a9a6742a0b6b7927ee','integration_baseline_commit':'42122a759b1bdf9d9c4d692988ea7320cd983a72','previous_manifest_sha256':prev,'previous_manifest_check':'local prior ZIP SHA256SUMS and separate attached manifest match; no independent full chain verification','related_paths':['src/p02-input-boundary.mjs','tests/p02-input-boundary.test.mjs','src/p02-research-bridge.mjs','research/2026-12-01-large-data-integrity/SGP-QSV_P02_Large_Data_Rule_2026-12-01.md'],'source_git_blobs':{base:gitblob(base),'baseline/tests/p02-input-boundary.test.mjs':gitblob('baseline/tests/p02-input-boundary.test.mjs')},'environment':{'node':subprocess.check_output(['node','--version'],text=True).strip(),'python':sys.version,'platform':sys.platform},'before_sha256':pre,'synthetic_only':True,'prior_results_reused_as_new':False,'receipts':[],'traceability':'IN_PROGRESS','rollback':{'performed':False,'reason':'isolated candidate only; no baseline mutation'},'governance':{'axioms_changed':False,'civic_trace':'0.4.5','0.4.6':'ON_HOLD','total_score':None,'core_integration':False,'publication':False,'deployment':False,'independent_review':'PENDING'}}
jwrite('EXECUTION-MANIFEST.json',m)
def run(label,root,test,expected):
 command=['node','--test',test]; prefix='logs/'+label
 start=stamp(); inputs=tree(root)
 p=subprocess.run(command,cwd=root,capture_output=True,timeout=30)
 atomic(prefix+'.stdout.log',p.stdout);atomic(prefix+'.stderr.log',p.stderr)
 out=p.stdout.decode(errors='replace');counts={k:int(re.search(r'^# '+k+r' (\d+)',out,re.M).group(1)) for k in ['tests','pass','fail','skipped']}
 receipt={'run_id':m['run_id'],'id':label,**start,'completed':stamp(),'main_commit':m['main_commit'],'baseline_commit':m['integration_baseline_commit'],'command':command,'command_sha256':hashlib.sha256(json.dumps(command,separators=(',',':')).encode()).hexdigest(),'cwd':root,'environment':m['environment'],'input_sha256':inputs,'fixture':test,'fixture_sha256':inputs[test],'before_sha256':inputs,'after_sha256':tree(root),'patch_sha256':m.get('patch_sha256'),'stdout':prefix+'.stdout.log','stdout_sha256':H(prefix+'.stdout.log'),'stderr':prefix+'.stderr.log','stderr_sha256':H(prefix+'.stderr.log'),'exit_code':p.returncode,'expected':expected,'actual':counts,'prior_results_reused':False,'rollback':False,'traceability':'VERIFIED_LOCAL','retest_of':{'03-candidate-ld':'02-baseline-ld','04-candidate-normal':'01-baseline-normal'}.get(label)}
 assert receipt['before_sha256']==receipt['after_sha256']; jwrite(prefix+'.receipt.json',receipt);m['receipts'].append({'path':prefix+'.receipt.json','sha256':H(prefix+'.receipt.json'),'exit_code':p.returncode,'actual':counts});jwrite('EXECUTION-MANIFEST.json',m);print(label,p.returncode,counts,flush=True)
 return counts
try:
 run('01-baseline-normal','baseline','tests/p02-input-boundary.test.mjs','8 existing tests pass')
 run('02-baseline-ld','baseline','tests/ld-boundary.test.mjs','7 attacks explicitly rejected; 4 normal boundary controls pass; known baseline likely fails attacks')
 shutil.copytree('baseline','candidate',dirs_exist_ok=True)
 s=pathlib.Path(base).read_text(); t=s.replace('const pending = [input];','const pending = [[input, 0]];').replace('const value = pending.pop();','const [value, depth] = pending.pop();\n    // Local resource-bound candidate; not a permanent platform limit.\n    if (depth > 128) reject(\'P02_DEPTH_LIMIT\');').replace('      pending.push(descriptor.value);','      if (Array.isArray(value) && (!/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length))\n        reject(\'P02_ARRAY_EXTRA_PROPERTY\');\n      if (!descriptor.enumerable) reject(\'P02_NON_ENUMERABLE_PROPERTY\');\n      pending.push([descriptor.value, depth + 1]);')
 assert s!=t; atomic(cand,t.encode()); patch=''.join(difflib.unified_diff(s.splitlines(keepends=True),t.splitlines(keepends=True),fromfile='a/src/p02-input-boundary.mjs',tofile='b/src/p02-input-boundary.mjs'));atomic('candidate.patch',patch.encode());m['patch_sha256']=H('candidate.patch');m['candidate_sha256']=tree('candidate');jwrite('EXECUTION-MANIFEST.json',m)
 run('03-candidate-ld','candidate','tests/ld-boundary.test.mjs','11 pass (same 7 attacks + 4 controls)')
 run('04-candidate-normal','candidate','tests/p02-input-boundary.test.mjs','8 existing tests pass')
 assert tree('baseline')==pre
 m['traceability']='VERIFIED_LOCAL';m['status']='LOCAL_CANDIDATE_AWAITING_INDEPENDENT_REVIEW';m['after_sha256']=tree('candidate');m['unexecuted']=['full npm suite','P02 bridge','Correction3 Python 132 and Bridge 14','Correction4 guard 68','integration 33 and audit 35','0.2 CentralCore 24','RTI-001','real legal source validation','large-data chunk reassembly','G1-G9 exact mapping'];m['limitations']=['trusted ordinary objects only; proxies and prototype tampering not assessed','no full resource bound before stringify; no node count limit or chunk review implementation','nonstandard objects rejected as whole; independent item quarantine not implemented by this boundary','no real evidence verification','historical 33/35/68 retained, not reexecuted']
except BaseException as e:
 if pathlib.Path(cand).exists():atomic(cand,pathlib.Path(base).read_bytes());m['rollback']={'performed':H(cand)==pre['src/p02-input-boundary.mjs'],'reason':repr(e)}
 m['traceability']='FAILED_TRACEABILITY' if m['rollback']['performed'] else 'ROLLBACK_UNVERIFIED';m['status']='ROLLED_BACK' if m['rollback']['performed'] else 'UNVERIFIED_THIS_RUN';raise
finally:
 m['completed']=stamp();jwrite('EXECUTION-MANIFEST.json',m)
