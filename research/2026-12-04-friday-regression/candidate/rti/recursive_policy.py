"""Synthetic reference model; no external I/O, execution, deployment or approval authority."""
from datetime import date
from collections import Counter
from calendar import monthrange

INVARIANTS = {'core':'0.2','ruleset':'0.4.5','0.4.6':'ON_HOLD','score':None,'total_score':None,'r3_final_authority':True,'private_case_data_publication':False}
ALLOWED = frozenset({'local_patch','synthetic_test','error_note','local_report','chunk_review'})
LIMITS = frozenset({'purpose_change','axiom_change','permission_expansion','core_integration','deployment','publication','external_transfer','original_deletion','new_cost','coercive_execution'})

def gate(action, *, authorized_scope, invariants, synthetic_only, unresolved_risk=False):
    if (action in LIMITS or type(invariants) is not dict or invariants != INVARIANTS
            or any(type(invariants[k]) is not type(v) for k, v in INVARIANTS.items()) or unresolved_risk):
        return 'HOLD_FOR_HUMAN_REVIEW'
    if action not in ALLOWED or authorized_scope is not True or synthetic_only is not True:
        return 'HOLD_UNVERIFIED_SCOPE'
    return 'ALLOW_LOCAL_RESEARCH'

TRANSITIONS = {
 'DISCOVERED': {'NOTED'}, 'NOTED': {'AUTHORIZED','HOLD'},
 'AUTHORIZED': {'PATCHED','HOLD'}, 'PATCHED': {'TESTED','HOLD'},
 'TESTED': {'RETEST_REQUIRED','AWAITING_INDEPENDENT_REVIEW','HOLD'},
 'RETEST_REQUIRED': {'PATCHED','HOLD'},
 'AWAITING_INDEPENDENT_REVIEW': {'RESOLVED_LOCAL','RETEST_REQUIRED','HOLD'},
 'HOLD': {'NOTED'}, 'RESOLVED_LOCAL': {'REOPENED'}, 'REOPENED': {'NOTED'} }

def transition(state, target, *, evidence=None):
    e = evidence or {}
    if target not in TRANSITIONS.get(state,set()): raise ValueError('invalid transition')
    required = {'NOTED':('error_note',), 'AUTHORIZED':('scope_verified',), 'PATCHED':('patch_hash','baseline_hash'), 'TESTED':('execution_log','environment','input_hash','output_hash'), 'AWAITING_INDEPENDENT_REVIEW':('same_case_pass','regression_pass','conflict_pass'), 'RESOLVED_LOCAL':('independent_receipt','independent_verified','same_case_pass','regression_pass','conflict_pass','no_material_conflict')}
    for key in required.get(target,()):
        if not e.get(key): raise ValueError('missing evidence: '+key)
    if target=='AUTHORIZED' and e.get('scope_verified') is not True: raise ValueError('scope not verified')
    if target in {'AWAITING_INDEPENDENT_REVIEW','RESOLVED_LOCAL'}:
        for key in ('same_case_pass','regression_pass','conflict_pass'):
            if e.get(key) is not True: raise ValueError('test not verified')
    if target=='RESOLVED_LOCAL' and (e.get('independent_verified') is not True or e.get('no_material_conflict') is not True): raise ValueError('independent review incomplete')
    return target

def period_key(day, kind):
    d=date.fromisoformat(day)
    if kind=='weekly':
        y,w,_=d.isocalendar(); return f'{y}-W{w:02}'
    if kind=='monthly': return d.strftime('%Y-%m')
    if kind=='annual': return str(d.year)
    raise ValueError('invalid period')

def report(events, kind, period):
    # Input is an append-only event snapshot, already validated by its custodian.
    # Derive a calendar cutoff in KST from the requested reporting period.
    if kind == 'annual': cutoff = date(int(period), 12, 31)
    elif kind == 'monthly':
        y, m = map(int, period.split('-')); cutoff = date(y, m, monthrange(y, m)[1])
    elif kind == 'weekly':
        y, w = map(int, period.split('-W')); cutoff = date.fromisocalendar(y, w, 7)
    else: raise ValueError('invalid period')
    if period_key(cutoff.isoformat(), kind) != period: raise ValueError('invalid period')
    ids=set(); selected=[]; latest={}; last_day=None
    for e in events:
        if e['event_id'] in ids: raise ValueError('duplicate event id')
        ids.add(e['event_id'])
        day = date.fromisoformat(e['date_kst'])
        if last_day is not None and day < last_day: raise ValueError('non-chronological snapshot')
        last_day = day
        if day > cutoff: continue
        if period_key(e['date_kst'],kind)==period: selected.append(e)
        # preserve input ledger order within a date; upstream integrity remains required
        latest[e['issue_id']]=e['state']
    return {'period':period,'kind':kind,'event_counts':dict(Counter(e['state'] for e in selected)), 'unique_issues_in_period':len({e['issue_id'] for e in selected}), 'open_at_cutoff':sorted(k for k,v in latest.items() if v!='RESOLVED_LOCAL'), 'event_ids':[e['event_id'] for e in selected], 'score':None,'deployment_approved':False}
