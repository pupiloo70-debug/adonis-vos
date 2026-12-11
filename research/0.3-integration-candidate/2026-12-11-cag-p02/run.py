import datetime as dt, hashlib, json, os, pathlib, platform, re, subprocess, sys, difflib
P=pathlib.Path(__file__).resolve().parent
M=P/'EXECUTION-MANIFEST.json'
H=lambda b:hashlib.sha256(b).hexdigest()
F=lambda p:H((P/p).read_bytes())
def now():
    t=dt.datetime.now(dt.timezone.utc);return {'utc':t.isoformat(),'kst':t.astimezone(dt.timezone(dt.timedelta(hours=9))).isoformat()}
def atomic(p,b):
    tmp=p.with_name(p.name+'.tmp');tmp.write_bytes(b)
    if tmp.read_bytes()!=b:raise RuntimeError('write verification failed')
    os.replace(tmp,p)
    if p.read_bytes()!=b:raise RuntimeError('replace verification failed')
def save():atomic(M,(json.dumps(m,ensure_ascii=False,indent=2)+'\n').encode())
def files(root):return {str(p.relative_to(P)):H(p.read_bytes()) for p in sorted((P/root).rglob('*')) if p.is_file()}
def assert_predecessor():
    assert F('predecessor/EXECUTION-MANIFEST.json')=='52b4d807662a8fd79b8dd24bcf1345f4df6503936522035595a1659fae8f1cae'
    prev=json.loads((P/'predecessor/EXECUTION-MANIFEST.json').read_text());
    for old,h in prev['after_sha256'].items():assert F(old.replace('candidate/','baseline/',1))==h,(old,h)
assert not M.exists(), 'preserve existing receipt; run in fresh working directory only'
assert_predecessor()
orig=files('baseline'); initial=files('candidate');assert {k.replace('baseline/','candidate/',1):v for k,v in orig.items()}==initial
m={'schema':'ADONIS-LOCAL-RESEARCH-RECEIPT/1.0','run_id':'CAG-P02-ROW-ISOLATION-20261211-01','time':now(),'current_main_commit':'672629dd05df7e888398d11adf1f5c24b1cead68','source_base_commit':'672629dd05df7e888398d11adf1f5c24b1cead68','actual_patch_base':'CAG-P05-RESPONSE-MATERIAL-20261210-01 local candidate, not main','integration_reference_commit':'42122a759b1bdf9d9c4d692988ea7320cd983a72','previous_run_manifest_sha256':F('predecessor/EXECUTION-MANIFEST.json'),'previous_run_chain_status':'IMMEDIATE_PREDECESSOR_MATCHES_LOCAL_AND_REMOTE_SHA256; OLDER_LINK_UNVERIFIED','previous_run_manifest_path':'predecessor/EXECUTION-MANIFEST.json','environment':{'node':subprocess.check_output(['node','--version'],text=True).strip(),'python':sys.version,'platform':platform.platform()},'before_sha256':orig,'candidate_initial_sha256':initial,'source_review_sha256':F('SOURCE-REVIEW.json'),'remote_recheck_sha256':F('REMOTE-ARCHIVE-RECHECK.json'),'synthetic_only':True,'prior_test_results_reused':False,'private_data_used':False,'github_write':False,'deployment':False,'canonical_rules_changed':False,'score':None,'total_score':None,'source_authentication':False,'r3_final_approval':'RETAINED','execution_receipts':[],'status':'STARTED','rollback':'NOT_REQUIRED_ORIGINAL_UNCHANGED'}
save()
def snapshot(label):
    b=M.read_bytes();p=P/'logs'/f'{label}.previous-manifest.json';atomic(p,b);return str(p.relative_to(P)),H(b)
def run(label,root,tests,expected,retest=None):
    snap,prev=snapshot(label); cmd=['node','--test',*tests]; start=now(); proc=subprocess.run(cmd,cwd=P,stdout=subprocess.PIPE,stderr=subprocess.PIPE); end=now()
    out=P/'logs'/f'{label}.stdout';err=P/'logs'/f'{label}.stderr';atomic(out,proc.stdout);atomic(err,proc.stderr)
    counts={k:int(re.search(rf'^# {k} (\d+)$',proc.stdout.decode(),re.M)[1]) for k in ['tests','pass','fail','skipped']}
    e={'receipt_id':label,'start':start,'end':end,'previous_manifest_snapshot':snap,'previous_manifest_sha256':prev,'command':cmd,'command_sha256':H(json.dumps(cmd,separators=(',',':')).encode()),'cwd':'package root','input_source_sha256':files(root),'fixture_sha256':{t:F(t) for t in tests},'stdout':str(out.relative_to(P)),'stdout_sha256':H(proc.stdout),'stderr':str(err.relative_to(P)),'stderr_sha256':H(proc.stderr),'exit_code':proc.returncode,'expected':expected,'actual':counts,'unexecuted':0,'prior_result_reused':False,'retest_of':retest}
    e['expected_contract_met']=counts==expected['counts'] and proc.returncode==expected['exit'];m['execution_receipts'].append(e);save();print(label,counts,proc.returncode,e['expected_contract_met'],flush=True);return e
try:
    before=run('before_isolation','baseline',['baseline/tests/p02-isolation.test.mjs'],{'counts':{'tests':15,'pass':4,'fail':11,'skipped':0},'exit':1})
    if not before['expected_contract_met']:raise RuntimeError('unexpected baseline; stop without modifying')
    path=P/'candidate/src/controller-accountability-gate.mjs';b=path.read_bytes();assert H(b)==initial[str(path.relative_to(P))]
    src=b.decode();needle="import { normalizeP02SyntheticInput } from './p02-input-boundary.mjs';";assert src.count(needle)==1
    changed=src.replace(needle,"import { normalizeP02SyntheticInput, P02_MAX_BYTES } from './p02-input-boundary.mjs';")+(P/'isolation-append.mjs').read_text()
    patch=''.join(difflib.unified_diff(src.splitlines(True),changed.splitlines(True),fromfile='a/src/controller-accountability-gate.mjs',tofile='b/src/controller-accountability-gate.mjs'))
    snap,prev=snapshot('patch');atomic(P/'candidate.patch',patch.encode());atomic(path,changed.encode());m['patch_receipt']={'time':now(),'previous_manifest_snapshot':snap,'previous_manifest_sha256':prev,'file':str(path.relative_to(P)),'before_sha256':H(b),'after_sha256':F(str(path.relative_to(P))),'patch_sha256':F('candidate.patch'),'method':'single import extension and append opt-in adapter, atomic write','baseline_unchanged':files('baseline')==orig};save()
    a=run('after_isolation','candidate',['candidate/tests/p02-isolation.test.mjs'],{'counts':{'tests':15,'pass':15,'fail':0,'skipped':0},'exit':0},'before_isolation')
    reg=run('after_regression','candidate',['candidate/tests/controller-accountability-gate.test.mjs','candidate/tests/gap-contract.test.mjs'],{'counts':{'tests':28,'pass':28,'fail':0,'skipped':0},'exit':0})
    assert files('baseline')==orig
    m['after_sha256']=files('candidate');m['baseline_unchanged_verified']=True;m['status']='LOCAL_OPT_IN_CANDIDATE_TESTED' if a['expected_contract_met'] and reg['expected_contract_met'] else 'LOCAL_CANDIDATE_TEST_FAILURE';m['traceability']='LOCAL_BASELINE_AND_PATCH_VERIFIED_IMMEDIATE_PREDECESSOR_MATCHED';m['end']=now();save()
except Exception as e:
    m['failure']=str(e);m['status']='FAILED_TRACEABILITY_OR_UNEXPECTED_EXECUTION';
    try:
        for p in (P/'baseline').rglob('*'):
            if p.is_file():atomic(P/'candidate'/p.relative_to(P/'baseline'),p.read_bytes())
        m['rollback']='ROLLED_BACK' if files('candidate')==initial else 'ROLLBACK_UNVERIFIED'
    except Exception:m['rollback']='ROLLBACK_UNVERIFIED'
    m['end']=now();save();raise
