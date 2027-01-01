"""Local synthetic trust ledger. Not an external trust root or rollback-proof archive."""
import json, os, sqlite3, sys, time, uuid
from pathlib import Path
def run():
    action, filename = sys.argv[1:3]
    p = Path(filename)
    q = json.load(sys.stdin)
    if not p.is_absolute() or p.is_symlink() or not p.parent.is_dir():
        raise ValueError("STORE_PATH")
    if action == "init":
        fd = os.open(p, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(fd)
        db = sqlite3.connect(p, timeout=8, isolation_level=None)
        db.executescript("""BEGIN IMMEDIATE;
          CREATE TABLE meta(id TEXT NOT NULL, clock INTEGER NOT NULL);
          CREATE TABLE challenges(nonce TEXT PRIMARY KEY, binding TEXT NOT NULL, expires INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0);
          CREATE TABLE revoked(fingerprint TEXT PRIMARY KEY);
          CREATE TABLE audit(seq INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, nonce TEXT, kind TEXT NOT NULL, reason TEXT NOT NULL, input_hash TEXT, fingerprint TEXT, citation_refs TEXT);
          PRAGMA user_version=1;""")
        sid = uuid.uuid4().hex
        db.execute("INSERT INTO meta VALUES (?,0)", (sid,))
        db.commit()
        return {"store_id":sid}
    if not p.is_file() or p.stat().st_mode & 0o077:
        raise ValueError("STORE_MISSING_OR_PERMISSIONS")
    db = sqlite3.connect(p.as_uri()+"?mode=rw", uri=True, timeout=8, isolation_level=None)
    db.execute("PRAGMA synchronous=FULL")
    db.execute("BEGIN IMMEDIATE")
    if db.execute("PRAGMA user_version").fetchone()[0] != 1:
        raise ValueError("STORE_SCHEMA")
    sid, last = db.execute("SELECT id,clock FROM meta").fetchone()
    if sid != q["store_id"]:
        raise ValueError("STORE_ID")
    now = q.get("now", int(time.time()*1000))
    if type(now) is not int or now < 0:
        raise ValueError("CLOCK_INVALID")
    nonce, fingerprint = q.get("nonce"), q.get("fingerprint")
    def log(reason):
        db.execute("INSERT INTO audit(at,nonce,kind,reason,input_hash,fingerprint,citation_refs) VALUES (?,?,?,?,?,?,?)",
                   (now,nonce,action,reason,q.get("input_hash"),fingerprint,json.dumps(q.get("citation_refs",[]),separators=(",",":"))))
        db.commit()
        return {"reason":reason}
    if action == "inspect":
        rows = db.execute("SELECT seq,at,nonce,kind,reason,input_hash,fingerprint,citation_refs FROM audit ORDER BY seq").fetchall()
        db.commit()
        return {"audit":rows}
    # Revocation is never prevented by a backward clock.
    if action == "revoke":
        db.execute("INSERT OR IGNORE INTO revoked VALUES (?)",(fingerprint,))
        db.execute("UPDATE meta SET clock=MAX(clock,?)",(now,))
        return log("KEY_REVOCATION_RECORDED")
    if now < last:
        return log("PERSISTENT_CLOCK_ROLLBACK")
    db.execute("UPDATE meta SET clock=?",(now,))
    if action == "issue":
        try:
            db.execute("INSERT INTO challenges(nonce,binding,expires) VALUES (?,?,?)",(nonce,q["binding"],q["expires"]))
        except sqlite3.IntegrityError:
            return log("NONCE_ALREADY_ISSUED")
        return log("CHALLENGE_RECORDED")
    if action != "attempt":
        raise ValueError("STORE_OPERATION")
    row = db.execute("SELECT binding,expires,consumed FROM challenges WHERE nonce=?",(nonce,)).fetchone()
    if not row or row[0] != q.get("binding"):
        return log("PERSISTENT_CHALLENGE_UNBOUND")
    if row[2]:
        return log("RECEIPT_REPLAY")
    if now >= row[1]:
        return log("CHALLENGE_EXPIRED_OR_CLOCK_INVALID")
    if fingerprint and db.execute("SELECT 1 FROM revoked WHERE fingerprint=?",(fingerprint,)).fetchone():
        return log("PERSISTENT_KEY_REVOKED")
    if q["candidate"] == "SYNTHETIC_SIGNED_MATCH_ONLY":
        db.execute("UPDATE challenges SET consumed=1 WHERE nonce=? AND consumed=0",(nonce,))
        return log("SYNTHETIC_MATCH_CONSUMED")
    return log(q["candidate"])
try:
    print(json.dumps(run(),separators=(",",":")))
except Exception:
    # No local paths, secret material, raw evidence or exception payload in public results.
    print('{"reason":"PERSISTENT_STORE_UNAVAILABLE"}')
