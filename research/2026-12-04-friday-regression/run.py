import json, subprocess, hashlib, pathlib, platform, sys, os
from datetime import datetime, timezone
base=pathlib.Path(__file__).parent.resolve(); results=[]
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def run(name, cwd, cmd, inputs):
 p=base/'logs'/f'{name}.log'; start=datetime.now(timezone.utc).isoformat();
 r=subprocess.run(cmd,cwd=base/cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=60,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'});p.write_bytes(r.stdout)
 results.append(dict(name=name,cwd=cwd,command=cmd,command_sha256=hashlib.sha256(json.dumps(cmd,separators=(',',':')).encode()).hexdigest(),started_utc=start,exit_code=r.returncode,inputs={x:digest(base/cwd/x) for x in inputs},output=str(p.relative_to(base)),output_sha256=digest(p)))
 print(name,r.returncode, '\n'.join(r.stdout.decode().splitlines()[-9:]))
for variant in ['original','candidate']:
 for name,test in [('p02-legacy','p02-input-boundary.test.mjs'),('p02-conflict','p02-conflicts.test.mjs')]: run(variant+'-'+name,variant,['node','--test','tests/'+test],['src/p02-input-boundary.mjs','tests/'+test])
 for name,test in [('rti-legacy','test_recursive_policy'),('rti-cutoff','test_cutoff')]: run(variant+'-'+name,variant+'/rti',['python','-B','-m','unittest','-v',test],['recursive_policy.py',test+'.py'])
(base/'runs.json').write_text(json.dumps(results,indent=2))
