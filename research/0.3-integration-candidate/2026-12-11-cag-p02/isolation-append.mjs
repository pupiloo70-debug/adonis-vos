
/** Explicit opt-in research adapter; existing strict API remains unchanged.
 * Accept compact JSON.stringify output only, so duplicate keys cannot disappear
 * silently and raw JS objects cannot invoke proxy/getter/toJSON behavior here.
 * Only row-local semantics are reviewed; reference overlap is conservatively held.
 * This is not a dependency graph, source authentication, or a release.
 */
export function reviewControllerAccountabilityIsolated(rawText) {
  if (typeof rawText !== 'string') fail('P02_JSON_TEXT_REQUIRED');
  if (Buffer.byteLength(rawText, 'utf8') > P02_MAX_BYTES) fail('P02_INPUT_SIZE_LIMIT');
  let parsed;
  try { parsed = JSON.parse(rawText); } catch { fail('P02_INVALID_JSON'); }
  if (JSON.stringify(parsed) !== rawText) fail('P02_CANONICAL_JSON_REQUIRED');
  const input = normalizeP02SyntheticInput(parsed);
  if (!Array.isArray(input.controller_items)) fail('CAG_INVALID_ITEMS');
  const envelope = {...input,controller_items:[]};
  const output = reviewControllerAccountability(envelope); // global scope checks first
  const rows = input.controller_items;
  const held = new Map(), valid = new Map(), idMap = new Map(), refMap = new Map();
  const rowErrors = new Set(['CAG_INVALID_ITEM_SHAPE','CAG_DUPLICATE_OR_INVALID_ID','CAG_CROSS_CASE_ITEM','CAG_INVALID_ITEM','CAG_MISSING_EVIDENCE_REFERENCE']);
  const add = (map,key,index) => { if (!map.has(key)) map.set(key,[]); map.get(key).push(index); };
  const refs = row => Array.isArray(row?.source_refs) ? row.source_refs.filter(validText) : [];
  rows.forEach((row,index)=>{
    if (validText(row?.id)) add(idMap,row.id,index);
    for (const ref of new Set(refs(row))) add(refMap,ref,index);
  });
  // All colliding IDs, not just the later duplicate, are held.
  for (const indices of idMap.values()) if (indices.length>1)
    for (const index of indices) held.set(index,'CAG_DUPLICATE_OR_INVALID_ID');
  rows.forEach((row,index)=>{
    if (held.has(index)) return;
    try { valid.set(index,reviewControllerAccountability({...envelope,controller_items:[row]})); }
    catch (error) {
      if (!(error instanceof Error) || !rowErrors.has(error.message)) throw error;
      held.set(index,error.message);
    }
  });
  // Shared references are not proof of a dependency. Until scoped provenance is
  // available, conservatively hold overlapping chains; disjoint rows keep work.
  const queue=[...held.keys()], visitedRefs=new Set();
  for(let cursor=0;cursor<queue.length;cursor++) {
    for(const ref of refs(rows[queue[cursor]])) {
      if (visitedRefs.has(ref)) continue;
      visitedRefs.add(ref);
      for(const index of refMap.get(ref) ?? []) if(!held.has(index)) {
        held.set(index,'CAG_SHARED_SOURCE_SCOPE_UNRESOLVED'); queue.push(index);
      }
    }
  }
  for(const [index,result] of valid) if(!held.has(index)) {
    output.entries.push(...result.entries); output.action_drafts.push(...result.action_drafts);
  }
  output.quarantined_items=[...held].sort((a,b)=>a[0]-b[0]).map(([row_index,reason])=>({row_index,reason,disposition:'SCOPE_OR_INPUT_REVIEW_REQUIRED',claimant_proof_failure:'NOT_INFERRED'}));
  output.review_completeness=held.size ? (output.entries.length?'PARTIAL_ROW_LOCAL_REVIEW':'NO_VALID_ROWS') : (rows.length?'ROW_LOCAL_REVIEW_ONLY':'NO_ITEMS');
  output.dependency_scope='ROW_LOCAL_AND_DECLARED_SHARED_REFERENCES_ONLY';
  output.quarantine_effect='NO_AUTOMATIC_LEGAL_INFERENCE';
  return output;
}
