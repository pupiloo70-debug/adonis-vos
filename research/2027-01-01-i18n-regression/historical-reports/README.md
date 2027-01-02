# Historical live regression reports — redacted public copies
The six original CI results are preserved as redacted derivatives with original artifact and report SHA-256 in manifest.json. Each private URL string is replaced with a run-local numbered placeholder. No case, link result, failure, status, or test count has been removed. Original exact archives and original commit mapping are retained in the owner's private backup. These are not new executions. Old GitHub artifacts and cached commit/PR views require separate removal; do not expose the addresses in support communications.
Decode a copy with Python:
```
import base64,gzip,pathlib
p=pathlib.Path("53069755880.json.gz.b64")
p.with_suffix("").with_suffix("").write_bytes(gzip.decompress(base64.b64decode(p.read_bytes())))
```
Verify the decoded JSON SHA-256 against redacted_report_sha256 in manifest.json. The .b64 wrapper is used because the research connector writes text only.
