import {createHash} from 'node:crypto';
export const sha256 = s => createHash('sha256').update(s,'utf8').digest('hex');
// Local synthetic registry only. Never authenticates a live court source.
export function createSyntheticValidator(records) {
  const registryAvailable = Array.isArray(records);
  const registry = registryAvailable ? structuredClone(records) : [];
  const nonblank = x => typeof x === 'string' && x.trim().length > 0;
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  return function validate(citations) {
    if (!Array.isArray(citations)) throw Error('INVALID_CITATIONS');
    const results = citations.map((c,index) => {
      const reasons=[];
      if (!object(c) || !nonblank(c.id)) return {status:'BLOCKED',reasons:['INVALID_CITATION'],input_pointer:`/citations/${index}`};
      const matches=registry.filter(r=>object(r)&&r.id===c.id);
      const r=matches.length===1?matches[0]:null;
      if(!r) reasons.push(registryAvailable?'UNIQUE_SOURCE_NOT_FOUND':'REGISTRY_UNAVAILABLE');
      else {
        for(const k of ['court','date','jurisdiction','procedure','issue']) if(typeof c[k]!=='string'||!c[k]||c[k]!==r[k]) reasons.push('MISMATCH_'+k.toUpperCase());
        if(r.access!=='FULL_TEXT'||typeof r.text!=='string'||sha256(r.text)!==r.sha256) reasons.push('SOURCE_UNVERIFIED');
        if(r.currentness!=='CHECKED_SYNTHETIC') reasons.push('CURRENTNESS_UNVERIFIED');
        if(r.role!=='COURT_HOLDING') reasons.push('NOT_COURT_HOLDING');
        if(typeof c.quote!=='string'||!c.quote.trim()||c.quote!==r.holding||typeof r.text!=='string'||!r.text.includes(c.quote)) reasons.push('HOLDING_MISMATCH');
        if(!nonblank(r.proposition)||!nonblank(c.proposition)||c.proposition!==r.proposition) reasons.push('PROPOSITION_MISMATCH');
        if(typeof r.dissentRequired!=='boolean') reasons.push('DISSENT_REQUIREMENT_UNVERIFIED');
        else if(r.dissentRequired && (!nonblank(r.dissent)||!nonblank(c.dissent)||c.dissent!==r.dissent)) reasons.push('DISSENT_OMITTED');
      }
      return {id:typeof c.id==='string'?c.id:null,status:reasons.length?'BLOCKED':'SYNTHETIC_MATCH_ONLY',reasons,source_sha256:r?.sha256??null,input_pointer:`/citations/${index}`,source_registry_index:r?registry.indexOf(r):null};
    });
    return {results,registry_status:registryAvailable?'SYNTHETIC_REGISTRY_ONLY':'REGISTRY_UNAVAILABLE',real_citation_authorized:false,total_score:null,legal_liability:'NOT_ADJUDICATED'};
  };
}
