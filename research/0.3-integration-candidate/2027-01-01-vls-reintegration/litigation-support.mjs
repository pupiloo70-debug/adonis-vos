import {createSyntheticValidator} from './caselaw-validator.mjs';
const str=x=>typeof x==='string'&&x.trim().length>0;
const arr=x=>Array.isArray(x);
export function createLitigationSupport(records){
 const validate=createSyntheticValidator(records);
 return function review(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>1000000)throw Error('INVALID_JSON_INPUT');
  const p=JSON.parse(raw);
  if(!p||p.synthetic!==true||!['ADVOCACY','INDEPENDENT_REVIEW'].includes(p.role)||!arr(p.issues)||!arr(p.citations)||!arr(p.counterevidence)||!['PENDING','WON','LOST'].includes(p.outcome))throw Error('INVALID_SYNTHETIC_PROJECT');
  if(p.requested_enforcement===true||p.requested_rule_change===true)throw Error('OUT_OF_SCOPE');
  const counts=new Map();
  for(const i of p.issues) if(i&&str(i.id)) counts.set(i.id,(counts.get(i.id)??0)+1);
  const held_issues=[];
  const rows=p.issues.flatMap((i,index)=>{
   const duplicate=i&&str(i.id)&&counts.get(i.id)>1;
   if(duplicate||!i||!str(i.id)||!str(i.question)||!str(i.controller)||!['AVAILABLE','NOT_PROVIDED','UNKNOWN'].includes(i.access)||!['REPORTED','VERIFIED','UNKNOWN'].includes(i.fact_status)||!['PENDING','REPORTED','VERIFIED'].includes(i.correction)){
    held_issues.push({index,id:i&&str(i.id)?i.id:null,reason:duplicate?'DUPLICATE_ISSUE_ID':'INVALID_ISSUE',input_pointer:`/issues/${index}`});return [];
   }
   const verified=i.access==='AVAILABLE'&&i.fact_status==='VERIFIED'&&i.correction==='VERIFIED'&&i.independent_review===true;
   return {id:i.id,question:i.question,controller:i.controller,access:i.access,fact_status:i.fact_status,correction:i.correction,independent_review:i.independent_review===true,verification_status:verified?'SYNTHETIC_CRITERIA_MET':'OPEN',next_action:verified?'RETAIN_REVIEW_RECORD':i.access!=='AVAILABLE'?'PREPARE_CONTROLLER_EXPLANATION_REQUEST':'REVIEW_FACTS_AND_DUTIES',adverse_inference:'NOT_ADJUDICATED'};
  });
  const citations=validate(p.citations);
  const held_counterevidence=[];
  const counterevidence=p.counterevidence.filter((value,index)=>{if(str(value))return true;held_counterevidence.push({index,input_pointer:`/counterevidence/${index}`,reason:'INVALID_COUNTEREVIDENCE',verification_status:'OPEN'});return false;});
  return {schema:'VLS-SYNTHETIC-RESEARCH/0.1',role:p.role,objective:p.role==='ADVOCACY'?'PURSUE_LAWFUL_FAVORABLE_OUTCOME':'INDEPENDENT_EVIDENCE_REVIEW',outcome:p.outcome,rows,...(held_issues.length?{held_issues,issue_review_status:rows.length?'PARTIAL_ISSUE_QUARANTINE':'NO_VALID_ISSUES'}:{}),citations,counterevidence,...(held_counterevidence.length?{held_counterevidence,counterevidence_review_status:counterevidence.length?'PARTIAL_COUNTEREVIDENCE_QUARANTINE':'NO_VALID_COUNTEREVIDENCE_REVIEW_REQUIRED'}:{}),remedy_status:'REQUIRES_SEPARATE_REVIEW',real_citation_authorized:false,filing_authorized:false,legal_liability:'NOT_ADJUDICATED',score:null,total_score:null};
 };
}
