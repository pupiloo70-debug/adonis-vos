/** Explicit local synthetic integration. No default adapter, network or filing. */
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {runCt046} from './ct046-objective.mjs';
import {runRightsProtection} from './r3-rights.mjs';
import {runCt045} from './ct045-routing.mjs';
import {runIntegratedCore} from '../research/0.2-core-guard-integration.v2/core_guard.mjs';
import {normalizeP02SyntheticInput, P02_MAX_BYTES} from '../research/2026-12-04-friday-regression/candidate/src/p02-input-boundary.mjs';
import {runP02Research} from './p02-research-bridge.mjs';
import {reviewControllerAccountabilityIsolated} from '../research/0.3-integration-candidate/2026-12-11-cag-p02/candidate/src/controller-accountability-gate.mjs';
import {createLitigationSupport} from '../research/0.3-integration-candidate/2027-01-01-vls-reintegration/litigation-support.mjs';

export const VERSION = '0.3-central-synthetic/20270102.4-rights';
const schema = 'ADONIS-0.3-CONTEXT/SYNTHETIC-1';
const scope = ['case_id','track_id','subject_id'];
const hash = s => createHash('sha256').update(s).digest('hex');
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const requireThat = (ok, code) => { if (!ok) throw Error(code); };
const fields = (v, allowed) => object(v) && Object.keys(v).every(k => allowed.includes(k));
const inputKeys = ['schema','synthetic','core','review'];
const reviewKeys = [...scope,'statements','registry','citations','counterevidence','reuse','progress','gap_flags','outcome','ct045','ct046'];

function parse(raw) {
  requireThat(typeof raw === 'string' && Buffer.byteLength(raw) <= P02_MAX_BYTES, 'COMPACT_JSON_REQUIRED');
  const x = normalizeP02SyntheticInput(JSON.parse(raw));
  // Round-trip equality also blocks duplicate object keys and lossy numeric input.
  requireThat(JSON.stringify(x) === raw, 'NON_CANONICAL_JSON');
  requireThat(fields(x,inputKeys) && fields(x.core,['project','legacy_project','mapping','now'])
    && fields(x.review,reviewKeys), 'ENVELOPE_REQUIRED');
  const {project:p, legacy_project:old} = x.core, r = x.review;
  requireThat(p?.synthetic === true && old?.synthetic === true && /^SYN(?:THETIC)?-/.test(old.id)
    && scope.every(k=>typeof p[k] === 'string' && /^SYN(?:THETIC)?-/.test(p[k]) && p[k] === r[k]), 'SYNTHETIC_SCOPE_REQUIRED');
  requireThat(['counterevidence','citations','statements','gap_flags'].every(k=>Array.isArray(r[k]))
    && object(r.reuse) && object(r.progress) && ['WON','LOST','PENDING'].includes(r.outcome), 'REVIEW_FIELDS_REQUIRED');
  requireThat(old.requests?.length && p.support_reviews?.length && p.routes?.length, 'EMPTY_REVIEW');
  // A per-row override cannot silently escape the case/track, even in nested metadata.
  const pending = [x];
  while (pending.length) {
    const v = pending.pop();
    for (const [k,value] of Object.entries(v)) {
      if (scope.includes(k) || k === 'procedure_id')
        requireThat(value === p[k === 'procedure_id' ? 'track_id' : k], 'CROSS_SCOPE_INPUT');
      if (k === 'synthetic') requireThat(value === true,'SYNTHETIC_ONLY');
      if (['requested_enforcement','requested_rule_change','filing_authorized','release_authorized'].includes(k))
        requireThat(value === false,'OUT_OF_SCOPE');
      if (value && typeof value === 'object') pending.push(value);
    }
  }
  requireThat(r.statements.every(s=>object(s) && scope.every(k=>s[k]===p[k]) &&
    typeof s.review_id === 'string' && p.support_reviews.filter(v=>v.id===s.review_id).length===1),
    'STATEMENT_BINDING_REQUIRED');
  return x;
}

function pythonGates(input) {
  const raw = JSON.stringify(input);
  requireThat(Buffer.byteLength(raw)<=P02_MAX_BYTES,'GATE_SIZE_LIMIT');
  const child = spawnSync('python3',['-I','-B',fileURLToPath(new URL('./research03_gate.py',import.meta.url))],
    {input:raw,encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024,shell:false,
      env:{PATH:process.env.PATH,LANG:'C.UTF-8',LC_ALL:'C.UTF-8'}});
  requireThat(!child.error && child.status===0,'RESEARCH_GATE_FAILED');
  const out = JSON.parse(child.stdout);
  const checks = [out.reuse,out.purpose,...out.gaps.map(g=>g.result)];
  requireThat(out.schema==='VOS03-RESEARCH-GATES/1' && out.reviews.length===input.project.support_reviews.length
    && out.reviews.every((v,i)=>v.id===input.project.support_reviews[i].id && (!Object.hasOwn(v,'review_index') || v.review_index===i))
    && checks.every(v=>v.total_score===null && v.automatic_guilt===false && v.automatic_immunity===false)
    && ['HOLD','SCOPE_MATCH_ONLY_FURTHER_REVIEW'].includes(out.reuse.internal_voluntary_reuse_gate)
    && out.purpose.automatic_completion===false && out.purpose.auto_close_unresolved_questions===false
    && out.gaps.length===input.gaps.length && out.gaps.every(({id,result:g},i)=>id===input.gaps[i].id
      && g.vc_rule==='VC-06' && g.gap_alone_supports_causation_denial===false
      && g.gap_alone_supports_causation_confirmation===false && g.gap_alone_supports_victim_proof_failure===false
      && g.gap_alone_supports_immunity===false && g.preserve_unresolved_questions===true),'GATE_CONTRACT');
  return {out,receipt:{status:'SUCCEEDED',input_sha256:hash(raw),stdout_sha256:hash(child.stdout)}};
}

function linkRows(core, base, review) {
  const project = core.legacy_project;
  const routes = new Map(base.report.correction3_routes.map(v=>[v.id,v]));
  const flags = new Map();
  for (const f of review.gap_flags) {
    const key = JSON.stringify([f.request_id,f.item_id]);
    requireThat(fields(f,['request_id','item_id','states']) && object(f.states)
      && !Object.hasOwn(f.states,'availability') && !flags.has(key),'GAP_BINDING');
    flags.set(key,f.states);
  }
  const rows = base.report.legacy_rows.map(row=>{
    const {request_id,item_id,provision_status:status}=row;
    const id=JSON.stringify([request_id,item_id]);
    const route=routes.get(core.mapping.request_routes.find(m=>m.request_id===request_id).route_id);
    const request=project.requests.find(q=>q.id===request_id);
    const source_refs=[...new Set([...request.source_refs,
      ...project.supplies.filter(s=>row.supply_refs.includes(s.id)).map(s=>s.source_id)])];
    const states=flags.get(id) ?? {};
    flags.delete(id);
    // A delivery report alone never establishes availability or independent access.
    const request_state=({PARTIAL_REPORTED:'PARTIAL',FULL_REPORTED:'PROVIDED'})[status] ?? 'UNKNOWN';
    return {...row,id,source_refs,route_id:route.id,request_state,states,
      in_scope:route.scope_review.status==='IN_SCOPE'};
  });
  requireThat(!flags.size,'GAP_BINDING');
  return rows;
}

export function runReview(raw,ctLedger=new Map()) {
  const {core,review:r}=parse(raw), p=core.project;
  const base=runIntegratedCore(core);
  const receipts={...base.receipts};
  try {
    requireThat(['legacy','correction3','guard'].every(k=>receipts[k].status==='SUCCEEDED')
      && base.production_integration===false && base.total_score===null,'CORE_STAGE_FAILED');
    const rows=linkRows(core,base,r);
    const gate=pythonGates({project:p,reuse:r.reuse,progress:r.progress,
      gaps:rows.map(({id,states})=>({id,states}))});
    receipts.protection=gate.receipt;
    const protection=gate.out;
    const heldReviews = new Set();
    const heldRoutes = new Set(rows.filter(v=>!v.in_scope).map(v=>v.route_id));
    for (const [i,v] of protection.reviews.entries()) {
      const prior=base.report.support_reviews[i];
      if (prior.id!==v.id || ['INTEGRATION_REVIEW_HELD','PARTIAL_REVIEW_WITH_QUARANTINE'].includes(prior.status)
        || v.status==='REVIEW_SCOPE_HELD' || v.held_observations.length || v.remediation.held_events?.length
        || v.remediation.question_material_states?.some(s=>s.latest_event_order_ambiguous)
        || heldRoutes.has(prior.binding.route_id)) {
        heldReviews.add(v.id);
        if (prior.binding.route_id) heldRoutes.add(prior.binding.route_id);
      }
    }
    // No route may bypass its review. A missing map holds only uncovered routes.
    const boundRoutes=new Set(base.report.support_reviews.filter(v=>v.binding.status==='BOUND')
      .map(v=>v.binding.route_id));
    for (const row of rows) if (!boundRoutes.has(row.route_id)) heldRoutes.add(row.route_id);
    for (const pair of core.mapping.review_routes)
      if (heldReviews.has(pair.review_id)) heldRoutes.add(pair.route_id);
    const clean=rows.filter(v=>!heldRoutes.has(v.route_id));
    const envelope={schema,synthetic:true,case_id:p.case_id};
    const statements=r.statements.map(s=>{
      const bound=base.report.support_reviews.find(v=>v.id===s.review_id);
      const invalid=heldReviews.has(s.review_id)||heldRoutes.has(bound.binding.route_id)
        || !Array.isArray(s.source_refs)|| !s.source_refs.length
        || s.source_refs.some(ref=>!Object.hasOwn(p.sources,ref));
      // Keep the original separately, quarantine its ID and dependent statements together.
      return invalid ? {id:s.id} : s;
    });
    const context=runP02Research({...envelope,subject_id:p.subject_id,statements,remedies:[],
      records:clean.map(v=>({id:v.id,controller:v.controller_reported,item:v.item_id,
        state:v.provision_status==='NOT_PROVIDED'?'NOT_PROVIDED':'UNKNOWN',
        source_refs:[...v.source_refs],evidence_status:'CLAIM_ONLY'}))});
    const controller=reviewControllerAccountabilityIsolated(JSON.stringify({...envelope,
      controller_items:clean.map(v=>({id:v.id,case_id:p.case_id,controller_id:v.controller_reported,
        requested_material:v.item_id,request_state:v.request_state,duty_status:'UNASSESSED',
        evidence_status:'CLAIM_ONLY',source_refs:v.source_refs,obstruction_type:'NONE_REPORTED',
        explanation:null,independent_access:'UNKNOWN',legitimate_limitations:'NONE_REPORTED',response_verified:'UNKNOWN'}))}));
    const litigation=createLitigationSupport(r.registry)(JSON.stringify({synthetic:true,role:'ADVOCACY',
      outcome:r.outcome,citations:r.citations,counterevidence:r.counterevidence,
      issues:clean.map(v=>({id:v.id,controller:v.controller_reported,question:v.question,
        access:v.provision_status==='NOT_PROVIDED'?'NOT_PROVIDED':'UNKNOWN',fact_status:'REPORTED',correction:'PENDING'}))}));
    requireThat([context,controller,litigation].every(v=>v.total_score===null)
      && litigation.filing_authorized===false && litigation.real_citation_authorized===false
      && controller.decision_boundaries.automatic_guilt===false && context.decision_boundaries.auto_causality===false,
      'REVIEW_CONTRACT');
    const excluded=new Set(context.isolation_report.held.filter(v=>v.collection==='records').map(v=>v.id));
    const allowed=new Set(controller.entries.map(v=>v.id));
    const eligible=new Set(litigation.rows.map(v=>v.id));
    const usable=clean.filter(v=>!excluded.has(v.id)&&allowed.has(v.id)&&eligible.has(v.id));
    // CT support is always invoked on the actual opt-in path, including held rows.
    // No direct execution/closure; synthetic route metadata is not source authentication.
    const ctInput={project:p,rows,usable,review:r,now:core.now};
    const ct045=runCt045({...ctInput,ledger:ctLedger});
    receipts.ct045={status:'SUCCEEDED',review_status:ct045.status,input_sha256:hash(JSON.stringify(ctInput)),output_sha256:hash(JSON.stringify(ct045))};
    const objectiveInput={project:p,review:r,ct045,usable};
    const ct046=runCt046(objectiveInput);
    receipts.ct046={status:"SUCCEEDED",review_status:ct046.candidate_status,input_sha256:hash(JSON.stringify(objectiveInput)),output_sha256:hash(JSON.stringify(ct046))};
    const blocked=litigation.citations.results.filter(v=>v.status!=='SYNTHETIC_MATCH_ONLY');
    const originalChecks=base.audit_only.correction3_execution;
    const partial=originalChecks.input_gaps.length>0 || originalChecks.results.some(v=>v.use_in_current_case==='HOLD_FOR_SCOPE_REVIEW')
      || base.status!=='LOCAL_INTEGRATION_SUCCEEDED'||heldReviews.size>0||usable.length!==rows.length
      || context.isolation_report.held.length>0 || blocked.length>0
      || litigation.citations.registry_status==='REGISTRY_UNAVAILABLE'
      || (litigation.held_counterevidence?.length??0)>0;
    const hold=protection.reuse.internal_voluntary_reuse_gate==='HOLD';
    const draft=hold||!usable.length ? null : [
      '합성 자료 검토용 초안 · 원문과 반대자료 대조 및 사람의 검토 필요',
      ...usable.map(v=>[
        '['+v.request_id+' / '+v.item_id+'] '+v.question,
        '자료 관리 주체(입력 기준) '+v.controller_reported+' · 근거 참조 '+(v.source_refs.join(', ')||'미연결'),
        ({PARTIAL_REPORTED:'일부 제공으로 보고됐습니다. 미제공 부분과 그 사유를 밝혀 주시기 바랍니다.',
          NOT_PROVIDED:'제공 기록이 확인되지 않습니다. 보유·이관·폐기 여부와 대체 검증 경로를 밝혀 주시기 바랍니다.',
          FULL_REPORTED:'전부 제공으로 보고됐습니다. 요청 범위와 실제 제공 자료가 일치하는지 검토해 주시기 바랍니다.'
        })[v.provision_status] ?? '자료의 제공 범위와 원자료 대체 여부를 확인해 주시기 바랍니다.'
      ].join('\n')),
      '반대자료 '+litigation.counterevidence.length+'건 및 검토 보류 '+(litigation.held_counterevidence?.length??0)+'건과 검토자 이견을 별도 대조해 주시기 바랍니다. 자료 공백만으로 인과성이나 책임을 판단할 수 없습니다.'
    ].join('\n\n');
    const rightsInput={protection,ct045,ct046,draft,usable};
    const rights=runRightsProtection(rightsInput);
    receipts.rights={status:'SUCCEEDED',review_status:rights.status,input_sha256:hash(JSON.stringify(rightsInput)),output_sha256:hash(JSON.stringify(rights))};
    return {schema:'ADONIS-VOS-CENTRAL-03/SYNTHETIC-1',version:VERSION,
      status:hold?'REUSE_HELD':partial?'REVIEW_WITH_QUARANTINE':'REVIEW_OPEN',
      synthetic:true,review_only:true,production_integration:false,release_authorized:false,
      filing_authorized:false,external_api_calls:0,total_score:null,automatic_guilt:false,automatic_immunity:false,
      source_authenticated:false,dispatch:'NOT_SENT',receipts,rows,held_routes:[...heldRoutes],held_reviews:[...heldReviews],
      context,controller,litigation,protection,ct045,ct046,rights,blocked_citations:blocked,draft,
      audit_only:{prior_report:base.report,original_statements:r.statements,original_citations:r.citations,original_counterevidence:r.counterevidence,
        correction3_checks:base.audit_only.correction3_execution.results,
        correction3_gaps:base.audit_only.correction3_execution.input_gaps}};
  } catch(error) {
    error.stageReceipts=receipts;
    throw error;
  }
}
