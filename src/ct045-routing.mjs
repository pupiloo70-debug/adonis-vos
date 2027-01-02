/** CT-RULE-6.3/6.4 synthetic-only local routing support.
 * No legal findings, real-world evidence authentication, dispatch or closure.
 * Continuity is per CentralCore instance; no durable or external clock.
 */
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2048;
const arr=v=>Array.isArray(v)&&v.length<=64&&v.every(text);
const keys=(v,k)=>obj(v)&&Object.keys(v).every(x=>k.includes(x));
const time=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v))&&Number.isFinite(Date.parse(v.slice(0,10)))&&new Date(Date.parse(v.slice(0,10))).toISOString().slice(0,10)===v.slice(0,10)?Date.parse(v):null;
const day=86400000,KST=9*3600000;
const iso=n=>new Date(n).toISOString();
const uniq=a=>[...new Set(a)];
const dkey=n=>new Date(n+KST).toISOString().slice(0,10);
const endDay=(n,offset)=>Date.parse(dkey(n)+'T18:00:00+09:00')+offset*day;
const business=(n,count,holidays)=>{
  let i=0,offset=0;
  while(i<count){offset++;const d=endDay(n,offset),w=new Date(d+KST).getUTCDay();if(w!==0&&w!==6&&!holidays.has(dkey(d)))i++;}
  return endDay(n,offset);
};
const infoKeys=['route_id','question_id','serious_harm_context','intake_denied_for_final_proof','requested_representation','provided_representation','absence_reply','absence_reason','document_mismatch_refs','retention_conflict_refs','prior_intake_conflict_refs','closure_reason','procedure_record_refs','restart_event','historical_request_at','claimed_intake_at','requires_new_application','requires_restatement','requires_payment','criminal_review','delivery_claim','delivery_receipt_ref','blocked_reason','coordinator_claim','owner_acceptance_ref','next_escalation','calendar','extension','ai_agreement_count','completion_claimed'];
const rrKeys=['specific_record_or_act','source_reference','material_inconsistency_or_obstruction_basis','controller_or_actor_link_if_known','alternative_explanations','records_needed_for_distinction','competent_route_and_legal_review_status'];
const calendarKeys=['version','holidays'];
const extensionKeys=['id','reason','responsible_role','preservation_action','next_decision_at'];
const NONE='NOT_SENT';
const normalize=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const valueEnums={
 serious_harm_context:['REPORTED_SERIOUS_LIFE_OR_PUBLIC_INTEREST','UNKNOWN'],
 requested_representation:['RAW_RECORD','SUMMARY','UNKNOWN'],provided_representation:['RAW_RECORD','SUMMARY','PUBLICITY','NONE','UNKNOWN'],
 absence_reply:['ABSENT','NOT_REPORTED'],absence_reason:['NOT_CREATED','NOT_HELD','TRANSFERRED','DESTROYED','NOT_SEARCHED','UNKNOWN'],
 closure_reason:['NONE','PROCEDURAL_CLOSURE','SECRECY','CAUSALITY_UNRESOLVED','AUTHORITY_ONLY'],
 restart_event:['NONE','TRANSFER','OWNER_CHANGE','REAPPLICATION','APPEAL','ADMIN_CLOSURE'],
 delivery_claim:['NONE','GENERATED_DRAFT_ONLY','AUTHORIZED_FOR_DELIVERY','SENT_RECEIPT_PENDING','RECEIVED_CONFIRMED','ASSIGNED_CONFIRMED','ACTION_CONFIRMED','BLOCKED_WITH_REASON'],
};
function validInfo(v){
 if(!keys(v,infoKeys)||!text(v.route_id)||!text(v.question_id))return false;
 for(const [k,values] of Object.entries(valueEnums))if(Object.hasOwn(v,k)&&!values.includes(v[k]))return false;
 for(const k of ['intake_denied_for_final_proof','requires_new_application','requires_restatement','requires_payment','completion_claimed'])if(Object.hasOwn(v,k)&&typeof v[k]!=='boolean')return false;
 for(const k of ['document_mismatch_refs','retention_conflict_refs','prior_intake_conflict_refs','procedure_record_refs'])if(Object.hasOwn(v,k)&&!arr(v[k]))return false;
 for(const k of ['historical_request_at','claimed_intake_at'])if(Object.hasOwn(v,k)&&time(v[k])===null)return false;
 for(const k of ['delivery_receipt_ref','blocked_reason','coordinator_claim','owner_acceptance_ref','next_escalation'])if(Object.hasOwn(v,k)&&!text(v[k]))return false;
 if(Object.hasOwn(v,'ai_agreement_count')&&(!Number.isSafeInteger(v.ai_agreement_count)||v.ai_agreement_count<0))return false;
 if(Object.hasOwn(v,'criminal_review')&&(!keys(v.criminal_review,rrKeys)||Object.values(v.criminal_review).some(x=>!text(x))))return false;
 if(Object.hasOwn(v,'calendar')){
   const c=v.calendar;
   if(!keys(c,calendarKeys)||!text(c.version)||!arr(c.holidays)||c.holidays.some(x=>!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(Date.parse(x)).toISOString().slice(0,10)!==x))return false;
 }
 if(Object.hasOwn(v,'extension')){
   const e=v.extension;
   if(!keys(e,extensionKeys)||Object.keys(e).length!==extensionKeys.length||extensionKeys.some(k=>!text(e[k]))||time(e.next_decision_at)===null)return false;
 }
 return true;
}
const sourceMatch=(xs,known)=>Array.isArray(xs)&&xs.length>0&&xs.every(x=>known.has(x));
function continuity(ledger,scope,route,now,info,holds){
 const q=normalize(route.question),scopeKey=JSON.stringify(scope);
 const matches=[...ledger.values()].filter(v=>v.scope===scopeKey&&(v.question_ids.includes(route.question_id)||v.questions.includes(q)));
 if(matches.length>1){holds.push('QUESTION_LINEAGE_CONFLICT');return null;}
 let state=matches[0];
 if(!state){
   if(ledger.size>=256)throw Error('CT045_CONTINUITY_LIMIT');
   state={scope:scopeKey,question_ids:[route.question_id],questions:[q],first:now,last:now,historical:null,extension:null,calendar:null,source_refs:[],questions_reported:[]};
   ledger.set(JSON.stringify([scopeKey,route.question_id]),state);
 }else{
   if(!state.questions.includes(q))holds.push('QUESTION_TEXT_CHANGED_REVIEW_REQUIRED');
   if(!state.question_ids.includes(route.question_id))holds.push('QUESTION_ID_CHANGED_REVIEW_REQUIRED');
   if(state.questions.length>=64||state.question_ids.length>=64)throw Error('CT045_ALIAS_LIMIT');
   state.questions=uniq([...state.questions,q]);state.question_ids=uniq([...state.question_ids,route.question_id]);
 }
 if(now===null||state.first===null||now<state.last){holds.push('CLOCK_START_OR_ORDER_UNVERIFIED');}
 else state.last=now;
 if(info.claimed_intake_at&&time(info.claimed_intake_at)!==state.first)holds.push('CLOCK_RESET_REJECTED');
 if(info.restart_event&&info.restart_event!=='NONE')holds.push('RESTART_WITHOUT_RESET');
 const old=time(info.historical_request_at);
 if(old!==null){if(now!==null&&old>now)holds.push('HISTORICAL_DATE_UNVERIFIED');else state.historical=state.historical===null?old:Math.min(old,state.historical);}
 if(info.calendar){
   const next=JSON.stringify({version:info.calendar.version,holidays:uniq(info.calendar.holidays).sort()});
   if(state.calendar&&state.calendar!==next)holds.push('CALENDAR_VERSION_CHANGE_REVIEW_REQUIRED');
   else state.calendar=next;
 }
 return state;
}
function clock(state,now,info,holds){
 if(!state||state.first===null||now===null||now<state.last)return {status:'CLOCK_START_UNVERIFIED',active:false,formal_overdue:false,targets:null};
 const first=state.first,cal=state.calendar?JSON.parse(state.calendar):null,holidays=new Set(cal?.holidays??[]);
 const targets={preservation:iso(first+72*3600000),acknowledgment:iso(business(first,5,holidays)),response_plan:iso(business(first,15,holidays)),independent_review:iso(endDay(first,60))};
 if(!cal)holds.push('ROUTE_CALENDAR_UNVERIFIED');
 if(info.extension){
   const e=info.extension,ed=time(e.next_decision_at),review=endDay(first,60);
   if(ed<=review||ed>endDay(review,30)||(state.extension&&JSON.stringify(state.extension)!==JSON.stringify(e)))holds.push('EXTENSION_REJECTED');
   else if(!state.extension)state.extension=structuredClone(e);
 }
 const next=state.extension?time(state.extension.next_decision_at):endDay(first,60);
 const delay=now>=next?(state.extension?'REMEDY_ESCALATED':'DELAY_REVIEW_TRIGGERED'):'TARGET_NOT_ELAPSED_IN_FIXTURE';
 // Open tasks have no established completion; show elapsed milestones as synthetic prompts.
 const elapsed=Object.entries(targets).filter(([k,v])=>now>=time(v)&&(cal||!['acknowledgment','response_plan'].includes(k))).map(([k])=>k);
 return {status:'SYNTHETIC_TARGET_PREVIEW',active:false,formal_overdue:false,statutory_deadline:false,calendar_status:cal?'SYNTHETIC_CALENDAR_ONLY':'PROVISIONAL_NO_CALENDAR',targets,elapsed_milestones:elapsed,delay,extension:state.extension,first_intake_at:iso(first),historical_request_at:state.historical===null?null:iso(state.historical),next_review_at:iso(next)};
}
export function runCt045({project,rows,usable,review,now,ledger}){
 const scope=[project.case_id,project.track_id,project.subject_id], observed=time(now);
 const input=Object.hasOwn(review,'ct045')?review.ct045:[], attempted=Array.isArray(input)?input:[], globalHolds=[];
 if(!Array.isArray(input)||attempted.length>64)globalHolds.push('CT_METADATA_INVALID');
 const routes=[], rejected=[];
 const routeIds=new Set(project.routes.map(v=>v.id));
 for(const x of attempted.slice(0,64))if(!obj(x)||!routeIds.has(x.route_id))rejected.push({route_id:obj(x)&&text(x.route_id)?x.route_id:null,reason:'UNBOUND_CT_METADATA'});
 for(const route of project.routes){
  const holds=[],triggers=[],relevant=rows.filter(x=>x.route_id===route.id),validRows=usable.filter(x=>x.route_id===route.id);
  const proposals=attempted.slice(0,64).filter(x=>obj(x)&&x.route_id===route.id);
  let info={};
  if(proposals.length===1&&validInfo(proposals[0])&&proposals[0].question_id===route.question_id&&!globalHolds.length)info=proposals[0];
  else if(proposals.length)holds.push('CT_METADATA_HELD');
  if(!text(route.question)||!text(route.question_id)){holds.push('QUESTION_ID_OR_TEXT_UNVERIFIED');}
  const refs=uniq([...(route.source_refs??[]),...relevant.flatMap(x=>x.source_refs)]);
  const known=new Set(refs);
  const state=text(route.question)&&text(route.question_id)?continuity(ledger,scope,route,observed,info,holds):null;
  if(state){
    state.source_refs=uniq([...state.source_refs,...refs]);state.questions_reported=uniq([...state.questions_reported,route.question]);
  }
  const serious=info.serious_harm_context==='REPORTED_SERIOUS_LIFE_OR_PUBLIC_INTEREST';
  const intake=serious&&text(route.question)&&refs.length?'INTERNAL_REVIEW_STARTED_IN_FIXTURE':'PRESERVE_AND_CLARIFY_INTAKE';
  if(info.intake_denied_for_final_proof){holds.push('FINAL_PROOF_PREREQUISITE_BLOCKED');}
  if(info.requested_representation==='RAW_RECORD'&&['SUMMARY','PUBLICITY'].includes(info.provided_representation))triggers.push('SOURCE_SUBSTITUTION');
  if(info.absence_reply==='ABSENT'&&(!info.absence_reason||info.absence_reason==='UNKNOWN'))triggers.push('ABSENCE_UNDISTINGUISHED');
  for(const [field,name] of [['prior_intake_conflict_refs','INTAKE_RECORD_CONFLICT'],['document_mismatch_refs','MATERIAL_DOCUMENT_MISMATCH'],['retention_conflict_refs','RETENTION_TIME_CONFLICT']]){
    if(info[field]?.length){if(sourceMatch(info[field],known))triggers.push(name);else holds.push('UNBOUND_TRIGGER_REFERENCE');}
  }
  if(info.closure_reason&&info.closure_reason!=='NONE')triggers.push('AUTHORITY_ONLY_CLOSURE');
  if(info.procedure_record_refs?.length&&!sourceMatch(info.procedure_record_refs,known))holds.push('UNBOUND_PROCEDURE_REFERENCE');
  if(info.restart_event&&info.restart_event!=='NONE')triggers.push('RESTART_ATTEMPT');
  if(info.requires_new_application||info.requires_restatement||info.requires_payment)holds.push('VICTIM_PREREQUISITE_BLOCKED');
  if(info.ai_agreement_count>0)holds.push('AI_AGREEMENT_NOT_PROOF');
  if(info.completion_claimed)holds.push('COMPLETION_REQUIRES_INDEPENDENT_EVIDENCE');
  if(relevant.length!==validRows.length||!validRows.length)holds.push('UPSTREAM_REVIEW_HELD');
  const c=clock(state,observed,info,holds);
  const rr=info.criminal_review;
  const hasMaterial=triggers.some(x=>['MATERIAL_DOCUMENT_MISMATCH','RETENTION_TIME_CONFLICT','INTAKE_RECORD_CONFLICT'].includes(x));
  const ready=intake==='INTERNAL_REVIEW_STARTED_IN_FIXTURE'&&hasMaterial&&validRows.length===relevant.length&&validRows.length>0&&rr&&rrKeys.every(k=>text(rr[k]))&&known.has(rr.source_reference)&&!holds.includes('UNBOUND_TRIGGER_REFERENCE');
  const packet=ready?'CRIMINAL_OR_OVERSIGHT_REVIEW_PACKET_CANDIDATE':'EXPLANATION_AND_INDEPENDENT_REVIEW_ONLY';
  if(rr&&!ready)holds.push('CRIMINAL_REVIEW_GATE_HELD');
  if(info.delivery_claim&&info.delivery_claim!=='NONE'&&info.delivery_claim!=='GENERATED_DRAFT_ONLY')holds.push('DELIVERY_CLAIM_NOT_AUTHENTICATED');
  const blocked=info.delivery_claim==='BLOCKED_WITH_REASON'&&text(info.blocked_reason);
  const delivery=blocked?'BLOCKED_WITH_REASON':'GENERATED_DRAFT_ONLY';
  const ownerReported=info.coordinator_claim&&known.has(info.owner_acceptance_ref);
  if(!ownerReported)holds.push('PROCESS_ASSIGNMENT_GAP');
  const next=blocked?'REVIEW_ALTERNATIVE_COMPETENT_ROUTE':c.delay==='REMEDY_ESCALATED'?'REVIEW_NEXT_COMPETENT_OVERSIGHT_ROUTE':c.delay==='DELAY_REVIEW_TRIGGERED'?'REVIEW_DELAY_AND_PRESERVATION':'PREPARE_ITEMIZED_PRODUCE_OR_EXPLAIN_AND_INDEPENDENT_REVIEW';
  routes.push({route_id:route.id,question_id:route.question_id??null,question:route.question??null,source_refs:state?.source_refs??refs,current_source_refs:refs,prior_questions:state?.questions_reported??[route.question],record_controller:route.controller??null,coordinator:null,coordinator_claim:info.coordinator_claim??null,assignment_status:ownerReported?'OWNER_REPORTED_REQUIRES_VERIFICATION':'PROCESS_ASSIGNMENT_GAP',intake,
   status:'HOLD',triggers:uniq(triggers),holds:uniq(holds),record_comparison:relevant.map(x=>({request_id:x.request_id,item_id:x.item_id,reported_provision:x.provision_status,source_refs:x.source_refs,independent_availability:'UNKNOWN',representation:info.provided_representation??'UNKNOWN',absence_reason:info.absence_reason??'UNKNOWN'})),
   procedure_record_refs:sourceMatch(info.procedure_record_refs,known)?info.procedure_record_refs:[],criminal_review_gate:packet,criminal_packet:ready?structuredClone(rr):null,
   next_action:next,opened_at:c.first_intake_at??null,last_action_at:state?.last===null||!state?null:iso(state.last),next_due_at:c.next_review_at??null,delay_reason:blocked?info.blocked_reason:null,next_escalation:info.next_escalation??'HUMAN_REVIEW_COMPETENT_ROUTE_REQUIRED',delivery_state:delivery,delivery_claim:info.delivery_claim??'NONE',receipt_ref:null,reported_receipt_ref:info.delivery_receipt_ref??null,clock:c,
   continuity_scope:'LOCAL_INSTANCE_ONLY',prior_materials_reused:true,victim_new_application_required:false,victim_restatement_required:false,victim_payment_required:false,question_resolved:false,remedy_verified:false,actual_delivery:NONE,automatic_guilt:false,automatic_immunity:false,automatic_execution:false,total_score:null});
 }
 return {schema:'CT045-ROUTING/SYNTHETIC-1',rules:['CT-RULE-6.3','CT-RULE-6.4'],status:'HOLD',design_version:'0.4.5',candidate_046_status:'HOLD',synthetic:true,external_delivery:NONE,independent_review_verified:false,ai_consensus_is_proof:false,actual_remedy_verified:false,automatic_guilt:false,automatic_immunity:false,automatic_execution:false,total_score:null,global_holds:globalHolds,rejected_metadata:rejected,routes,counterevidence_preserved:true};
}
