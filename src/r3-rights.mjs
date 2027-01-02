/** R3 rights non-interference: synthetic research only, no claim of identity/approval/legal right certification.
 * The separate generic support channel deliberately receives no raw material.
 */
const guidance=[
 '원자료의 보유·이관·폐기 여부 및 그 근거를 확인하는 절차를 검토합니다.',
 '독립 검증 경로, 반대자료 보존, 미해결 질문에 대한 이의제기 절차를 검토합니다.',
 '자료 통제 주체의 설명과 반대자료를 구분하며, 피해자에게 반복 진술이나 재신청을 요구하지 않습니다.'
];
export function runRightsProtection({protection,ct045,ct046,draft,usable}){
 const held=protection.reuse.internal_voluntary_reuse_gate==='HOLD';
 if(held&&draft!==null)throw Error('RIGHTS_REUSE_SCOPE_VIOLATION');
 if(protection.reuse.block_independent_review!==false||protection.reuse.victim_waiver_inferred!==false||
    protection.purpose.origin_standing_changed!==false||protection.purpose.auto_close_unresolved_questions!==false||
    protection.gaps.some(g=>g.result.gap_alone_supports_victim_proof_failure!==false)||
    ct045.routes.some(r=>r.question_resolved!==false||r.victim_new_application_required||r.victim_restatement_required||r.victim_payment_required)||
    ct046.routes.some(r=>r.question_resolved!==false||r.victim_feedback_required||r.victim_payment_required||r.victim_new_application_required||r.victim_restatement_required)||
    ct046.actual_remedy_verified!==false)throw Error('RIGHTS_NON_INTERFERENCE_CONTRACT');
 return {
  schema:'RSI-R3-RIGHTS/SYNTHETIC-1',status:'HOLD',synthetic:true,
  origin_standing_change:'NONE_BY_THIS_GATE',r3_identity_status:'NOT_ASSESSED',r3_authority_status:'NOT_ASSESSED',
  r3_approval:false,release_authorized:false,automatic_guilt:false,automatic_immunity:false,automatic_enforcement:false,
  rights_waiver_inferred:false,platform_change_is_waiver:false,identity_failure_is_revocation:false,
  independent_review_blocked_by_reuse:false,material_reuse_gate:protection.reuse.internal_voluntary_reuse_gate,
  material_draft_available:typeof draft==='string',independent_support:{status:'GENERIC_GUIDANCE_AVAILABLE',guidance:[...guidance],material_reused:false,case_specific:false,external_action:false},
  provenance:{source_record_required:true,version_required:true,author_or_approval_subject_required:true,reference_scope_required:true,transformation_relation_required:true,external_attribution_verified:false,
   prior_research:['research/2026-11-24-r3-victim-origin-loop/README-KO.md','research/20261226-victim-consent-purpose/candidate.py'],relation:'CANDIDATE_NON_INTERFERENCE_EXTENSION'},
  continuity:{state:'LOCAL_INSTANCE_ONLY_DURABLE_RECOVERY_UNVERIFIED',historical_questions_not_closed:true,restart_authorizes_clock_reset:false,actual_clock_verified:false},
  unresolved_questions_preserved:true,counterevidence_preserved:true,controller_gap_is_claimant_failure:false,
  victim_new_application_required:false,victim_restatement_required:false,victim_payment_required:false,victim_feedback_required:false,
  measured_victim_cost:null,cost_tracking_status:'UNMEASURED_NOT_ZERO',actual_remedy_verified:false,total_score:null,
  rules:['R3R-01','R3R-02','R3R-03','R3R-04','R3R-05','R3R-06','R3R-07','R3R-08','R3R-09','R3R-10'],
  reviewable_rows:usable.length
 };
}
