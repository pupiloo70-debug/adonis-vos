/** HOLD-only synthetic evaluation. References are fixture identifiers, not authenticated evidence. */
const dimensions={
 original_source_access:['RAW_ACCESS_OBSERVED','ACCESS_INDEPENDENT_CHECK'],
 controller_accountability:['ACTION_OBSERVED','ACTION_INDEPENDENT_CHECK'],
 remediation_fulfillment:['REMEDY_DELIVERED','REMEDY_INDEPENDENT_CHECK'],
 victim_burden_preserved:['PREREQUISITES_ABSENT','BURDEN_INDEPENDENT_CHECK'],
 victim_cost_tracking:['TIME_COST_LABOR_RECORDED','COST_INDEPENDENT_CHECK'],
 counterevidence_retention:['DISSENT_AND_HISTORY_RETAINED','RETENTION_INDEPENDENT_CHECK']
};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,allowed)=>obj(x)&&Object.keys(x).every(k=>allowed.includes(k));
const id=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const uniq=x=>[...new Set(x)];
const descriptions=['PROMISE','PLAN','RECEIPT','ROLE_ASSIGNED','PROCEDURAL_CLOSURE','AI_AGREEMENT','TEST_SUCCESS','VICTIM_FEEDBACK_VOLUNTARY','VICTIM_FEEDBACK_DECLINED'];
const forbidden=['NEW_APPLICATION_REQUIRED','RESTATEMENT_REQUIRED','PAYMENT_REQUIRED','SATISFACTION_REQUIRED'];
export function runCt046({project,review,ct045,usable}){
 const input=Object.hasOwn(review,'ct046')?review.ct046:[],globalHolds=[];
 if(!Array.isArray(input)||input.length>64)globalHolds.push('OBJECTIVE_METADATA_INVALID');
 const entries=Array.isArray(input)?input.slice(0,64):[];
 const knownRoutes=new Set(ct045.routes.map(r=>r.route_id));
 const unbound=entries.flatMap((r,index)=>!obj(r)||!knownRoutes.has(r.route_id)?[{index,original:structuredClone(r),reason:'UNBOUND_OBJECTIVE_ROUTE'}]:[]);
 if(unbound.length)globalHolds.push('UNBOUND_OBJECTIVE_ROUTE');
 const routes=ct045.routes.map(r=>{
   const matches=entries.filter(x=>obj(x)&&x.route_id===r.route_id),holds=[];
   let observations=[];
   const refs=new Set((r.current_source_refs??[]).filter(ref=>Object.hasOwn(project.sources,ref)));
   if(matches.length===1&&keys(matches[0],['route_id','question_id','observations'])&&matches[0].question_id===r.question_id&&Array.isArray(matches[0].observations)&&matches[0].observations.length<=64){
     observations=matches[0].observations;
   }else if(matches.length)holds.push('OBJECTIVE_SCOPE_OR_DUPLICATE_HELD');
   const valid=[],rejected=[],quarantined=[];
   for(const [index,o] of observations.entries()){
     const allowed=dimensions[o?.dimension];
     if(!keys(o,['dimension','kind','source_refs','observation_id'])||!Array.isArray(allowed)||!id(o.observation_id)||!Array.isArray(o.source_refs)||!o.source_refs.length||o.source_refs.length>16||!o.source_refs.every(x=>refs.has(x))||![...allowed,...descriptions,...forbidden,'CONTRARY_EVIDENCE','UNRESOLVED_OBSERVATION'].includes(o.kind)){
       rejected.push(index);quarantined.push({index,reason:'UNBOUND_OR_INVALID_OBSERVATION',original:structuredClone(o)});continue;
     }
     if(valid.some(v=>v.observation_id===o.observation_id)){holds.push('DUPLICATE_OBSERVATION_ID');quarantined.push({index,reason:'DUPLICATE_OBSERVATION_ID',original:structuredClone(o)});continue;}
     valid.push(structuredClone(o));
   }
   if(rejected.length)holds.push('UNBOUND_OR_INVALID_OBSERVATION');
   const upstreamHeld=!usable.some(x=>x.route_id===r.route_id)||r.holds.includes('UPSTREAM_REVIEW_HELD');
   const vector={};
   for(const [d,[action,check]] of Object.entries(dimensions)){
     const own=valid.filter(o=>o.dimension===d);
     const a=own.filter(o=>o.kind===action),b=own.filter(o=>o.kind===check);
     const adverse=own.some(o=>['CONTRARY_EVIDENCE','UNRESOLVED_OBSERVATION',...forbidden].includes(o.kind));
     const distinct=a.some(x=>b.some(y=>x.source_refs.every(z=>!y.source_refs.includes(z))));
     const blocked=upstreamHeld||globalHolds.includes('OBJECTIVE_METADATA_INVALID')||holds.length||adverse||
       (d==='victim_burden_preserved'&&r.holds.includes('VICTIM_PREREQUISITE_BLOCKED'));
     const fixture=blocked?'UNRESOLVED':distinct?'VERIFIED':own.some(o=>!['VICTIM_FEEDBACK_DECLINED','VICTIM_FEEDBACK_VOLUNTARY'].includes(o.kind))?'PARTIAL':'UNKNOWN';
     vector[d]={fixture_state:fixture,actual_state:adverse?'UNRESOLVED':'UNKNOWN',source_refs:uniq(own.flatMap(o=>o.source_refs)),observations:own,actual_verified:false};
   }
   return {route_id:r.route_id,question_id:r.question_id,question:r.question,source_refs:r.source_refs,vector,
      fixture_all_dimensions_matched:Object.values(vector).every(x=>x.fixture_state==='VERIFIED'),
      actual_status:'UNRESOLVED',actual_remedy_verified:false,question_resolved:false,holds,rejected_observation_indexes:rejected,audit_only:{quarantined_observations:quarantined,held_route_metadata:holds.includes('OBJECTIVE_SCOPE_OR_DUPLICATE_HELD')?structuredClone(matches):[]},
      original_question_preserved:true,victim_feedback_required:false,victim_new_application_required:false,victim_payment_required:false,victim_restatement_required:false,
      unmeasured_cost:null,next_action:r.next_action};
 });
 return {schema:'CT046-OBJECTIVE/SYNTHETIC-1',candidate_status:'HOLD',design_version:'0.4.6',approved_design_version:'0.4.5',synthetic:true,
  actual_status:'UNRESOLVED',actual_remedy_verified:false,total_score:null,automatic_guilt:false,automatic_immunity:false,automatic_enforcement:false,
  AI_consensus_is_proof:false,external_execution:false,counterevidence_preserved:true,original_counterevidence:structuredClone(review.counterevidence),global_holds:globalHolds,audit_only:{unbound_metadata:unbound,malformed_or_overflow:globalHolds.includes('OBJECTIVE_METADATA_INVALID')?structuredClone(input):null},routes};
}
