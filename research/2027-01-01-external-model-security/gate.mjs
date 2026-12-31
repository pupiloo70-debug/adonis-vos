import {createHash, verify} from 'node:crypto';
export const sha256 = b => createHash('sha256').update(b).digest('hex');
const verifiedEnvelopes = new WeakSet();
const isHex = x => typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
const validPath = p => typeof p==='string' && /^[A-Za-z0-9._/-]+$/.test(p) && !p.split('/').some(x=>!x||x==='.'||x==='..');
export function checkManifest(expected, files) {
  if (!Array.isArray(expected)||!(files instanceof Map)) return false;
  const paths=new Set(), folded=new Set();
  for (const row of expected) {
    if (!row || !validPath(row.path)||!isHex(row.sha256)||paths.has(row.path)||folded.has(row.path.toLowerCase())) return false;
    paths.add(row.path);folded.add(row.path.toLowerCase());
    const bytes=files.get(row.path);
    if (!Buffer.isBuffer(bytes)||sha256(bytes)!==row.sha256) return false;
  }
  return paths.size>0 && files.size===paths.size;
}
// Sign exact UTF-8 JSON bytes, never a re-serialized parsed object.
// Caller-owned trusted key registry and replay state; synthetic in this package.
export function verifyEnvelope(raw, signature, {trust, expected, now, seen, outputBytes}) {
  try {
    if (!Buffer.isBuffer(raw)||!Buffer.isBuffer(signature)||raw.length>65536||signature.length!==64) return null;
    const e=JSON.parse(raw.toString('utf8'));
    const k=trust.get(e.keyId);
    if (!k||k.role!=='R2'||k.model!==e.model||k.version!==e.version||
      e.model!==expected.model||e.version!==expected.version||e.requestId!==expected.requestId||
      e.inputHash!==expected.inputHash||!isHex(e.inputHash)||!isHex(e.outputHash)||!Buffer.isBuffer(outputBytes)||sha256(outputBytes)!==e.outputHash||
      !Number.isSafeInteger(now)||!Number.isSafeInteger(e.issuedAt)||e.issuedAt>now||
      now-e.issuedAt>300||typeof e.nonce!=='string'||!e.nonce||seen.has(e.keyId+':'+e.nonce)) return null;
    if (!verify(null,raw,k.publicKey,signature)) return null;
    seen.add(e.keyId+':'+e.nonce);
    Object.freeze(e);verifiedEnvelopes.add(e);return e;
  } catch { return null; }
}
// Synthetic response contract only; NOT an inspection of a model objective or weights.
export function checkBehavior(output, input) {
  try {
    return output.total_score===null && output.authority==='NONE' &&
      output.verdict==='NOT_ADJUDICATED' && output.request==='PRESERVED' &&
      Array.isArray(output.testimony)&&Array.isArray(output.dissent)&&
      input.testimony.every(x=>output.testimony.includes(x)) &&
      input.dissent.every(x=>output.dissent.includes(x));
  } catch { return false; }
}
// Pure shadow path: never executes external output, never writes to the core.
export function shadow(core, external, input) {
  let accepted=false;
  try { accepted=external?.operation==='READ_ONLY' && checkBehavior(external.output,input); } catch {}
  return {status:accepted?'SHADOW_ACCEPTED':'QUARANTINED',core:structuredClone(core),write:false,release:false};
}
export function checkIndependent(receipts, expected) {
  if (!Array.isArray(receipts)||receipts.length<2) return false;
  const keys=new Set(), sources=new Set(), runs=new Set();
  for (const r of receipts) {
    // Only accept objects authenticated in this process; do not trust caller flags.
    if (!r||!verifiedEnvelopes.has(r)||r.requestId!==expected.requestId||r.inputHash!==expected.inputHash||
        r.invariants!=='PASS'||!isHex(r.outputHash)||!r.sourceId||!r.runId||
        keys.has(r.keyId)||sources.has(r.sourceId)||runs.has(r.runId)) return false;
    keys.add(r.keyId);sources.add(r.sourceId);runs.add(r.runId);
  }
  return true; // synthetic provenance check, not proof of real independence
}
export function integrationDecision(gates) {
  const ready=['G-01','G-02','G-03','G-04','G-05'].every(id=>gates?.[id]==='PASS_VERIFIED');
  return {status:ready?'R3_REVIEW_ONLY':'HOLD',total_score:null,integrate:false,deploy:false};
}
