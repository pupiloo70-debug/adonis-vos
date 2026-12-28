"""Pure research prototype; synthetic metadata, no I/O, no enforcement."""
from enum import Enum
from dataclasses import dataclass

class State(str, Enum):
    YES = "YES"
    NO = "NO"
    UNKNOWN = "UNKNOWN"

class Consent(str, Enum):
    GRANTED = "GRANTED"
    DENIED = "DENIED"
    WITHDRAWN = "WITHDRAWN"
    EXPIRED = "EXPIRED"
    UNKNOWN = "UNKNOWN"

def _check(value, enum):
    if not isinstance(value, enum):
        raise ValueError("Use the declared enum; no implicit truth/consent conversion")

@dataclass(frozen=True)
class Reuse:
    public: State = State.UNKNOWN
    consent: Consent = Consent.UNKNOWN
    purpose_match: State = State.UNKNOWN
    recipient_match: State = State.UNKNOWN
    material_match: State = State.UNKNOWN
    validity_verified: State = State.UNKNOWN
    adverse_interpretation: State = State.UNKNOWN
    counterevidence_exists: State = State.UNKNOWN
    controller_explanation: State = State.UNKNOWN

def evaluate_reuse(x: Reuse) -> dict:
    if type(x) is not Reuse:
        raise ValueError("Expected synthetic Reuse metadata")
    for field in x.__dataclass_fields__:
        _check(getattr(x, field), Consent if field == "consent" else State)
    scoped = x.consent is Consent.GRANTED and all(
        v is State.YES for v in (x.purpose_match, x.recipient_match,
                                x.material_match, x.validity_verified))
    return {
        "internal_voluntary_reuse_gate": "SCOPE_MATCH_ONLY_FURTHER_REVIEW" if scoped else "HOLD",
        "public_status": x.public.value,
        "consent_status": x.consent.value,
        "victim_endorses_adverse_interpretation_inferred": False,
        "victim_waiver_inferred": False,
        "third_party_interpretation": x.adverse_interpretation.value,
        "counterevidence_status_preserved": x.counterevidence_exists.value,
        "preserve_source_context_and_unresolved_questions": True,
        "controller_explanation_status": x.controller_explanation.value,
        "controller_immunity_inferred": False,
        "block_independent_review": False,
        "external_lawfulness": "NOT_ASSESSED",
        "causation": "NOT_ASSESSED",
        "automatic_guilt": False,
        "automatic_immunity": False,
        "total_score": None,
    }

@dataclass(frozen=True)
class Progress:
    truth_review: State = State.UNKNOWN
    practical_remedy: State = State.UNKNOWN
    responsibility_fulfilled: State = State.UNKNOWN
    recurrence_prevention: State = State.UNKNOWN
    institutional_improvement: State = State.UNKNOWN
    litigation_success: State = State.UNKNOWN
    personal_compensation: State = State.UNKNOWN
    comfort_or_reassurance: State = State.UNKNOWN
    rest_or_inactivity: State = State.UNKNOWN
    role_changed: State = State.UNKNOWN

def evaluate_purpose(x: Progress) -> dict:
    if type(x) is not Progress:
        raise ValueError("Expected synthetic Progress metadata")
    for field in x.__dataclass_fields__:
        _check(getattr(x, field), State)
    fields = ("truth_review", "practical_remedy", "responsibility_fulfilled",
              "recurrence_prevention", "institutional_improvement")
    states = {k: getattr(x, k).value for k in fields}
    return {
        "tracked_dimensions": states,
        "context": {k: getattr(x, k).value for k in x.__dataclass_fields__ if k not in fields},
        "pending_dimensions": [k for k in fields if getattr(x, k) is not State.YES],
        "purpose_status": "ALL_REPORTED_YES_HUMAN_REVIEW_REQUIRED"
            if all(getattr(x, k) is State.YES for k in fields) else "OPEN",
        "origin_standing_changed": False,
        "auto_close_unresolved_questions": False,
        "automatic_completion": False,
        "automatic_guilt": False,
        "automatic_immunity": False,
        "total_score": None,
    }

class Availability(str, Enum):
    AVAILABLE = "AVAILABLE"
    REPORTED_MISSING = "REPORTED_MISSING"
    VERIFIED_DESTROYED = "VERIFIED_DESTROYED"
    ACCESS_RESTRICTED = "ACCESS_RESTRICTED"
    UNKNOWN = "UNKNOWN"

@dataclass(frozen=True)
class EvidenceGap:
    availability: Availability = Availability.UNKNOWN
    controller_responsibility_verified: State = State.UNKNOWN
    original_retention_rule_verified: State = State.UNKNOWN
    later_rule_applied_to_earlier_material: State = State.UNKNOWN
    transition_basis_verified: State = State.UNKNOWN
    disposal_date_disclosed: State = State.UNKNOWN
    disposal_date_verified: State = State.UNKNOWN
    gap_used_to_deny_causation: State = State.UNKNOWN
    independent_basis_identified: State = State.UNKNOWN
    independent_basis_verified: State = State.UNKNOWN
    relevant_finding_review_requested: State = State.UNKNOWN
    relevant_finding_reviewed: State = State.UNKNOWN
    counterevidence_exists: State = State.UNKNOWN

def evaluate_evidence_gap(x: EvidenceGap) -> dict:
    """VC-06: signal review needs, not findings of wrongdoing or causation."""
    if type(x) is not EvidenceGap:
        raise ValueError("Expected synthetic EvidenceGap metadata")
    for field in x.__dataclass_fields__:
        _check(getattr(x, field), Availability if field == "availability" else State)
    flags = []
    gap = x.availability is not Availability.AVAILABLE
    if gap and x.gap_used_to_deny_causation is State.YES:
        flags.append("GAP_AS_ADVERSE_BASIS_REVIEW")
    elif gap and x.gap_used_to_deny_causation is State.UNKNOWN:
        flags.append("GAP_USE_UNRESOLVED")
    if gap and x.disposal_date_disclosed is not State.YES:
        flags.append("DISPOSAL_DATE_DISCLOSURE_UNRESOLVED")
    if gap and x.disposal_date_verified is not State.YES:
        flags.append("DISPOSAL_DATE_VERIFICATION_UNRESOLVED")
    if x.disposal_date_verified is State.YES and x.disposal_date_disclosed is State.NO:
        flags.append("DATE_VERIFIED_BUT_NOT_DISCLOSED_CHECK_SCOPE")
    if x.later_rule_applied_to_earlier_material is State.YES:
        flags.append("LATER_RULE_APPLICATION_REVIEW")
        if x.original_retention_rule_verified is not State.YES or x.transition_basis_verified is not State.YES:
            flags.append("RETENTION_OR_TRANSITION_BASIS_UNRESOLVED")
    elif x.later_rule_applied_to_earlier_material is State.UNKNOWN:
        flags.append("RULE_APPLICATION_UNRESOLVED")
    if gap and x.controller_responsibility_verified is not State.YES:
        flags.append("CONTROLLER_RESPONSIBILITY_UNRESOLVED")
    if x.relevant_finding_review_requested is State.YES and x.relevant_finding_reviewed is not State.YES:
        flags.append("RELEVANT_FINDING_REVIEW_OPEN")
    if x.independent_basis_verified is State.YES and x.independent_basis_identified is not State.YES:
        flags.append("INDEPENDENT_BASIS_METADATA_INCONSISTENT")
    independent = x.independent_basis_identified is State.YES and x.independent_basis_verified is State.YES
    return {
        "vc_rule": "VC-06",
        "input_states": {k: getattr(x, k).value for k in x.__dataclass_fields__},
        "review_flags": flags,
        "review_status": "REVIEW_REQUIRED" if flags else "NO_FLAG_FROM_SUPPLIED_METADATA",
        "gap_alone_supports_causation_denial": False,
        "gap_alone_supports_causation_confirmation": False,
        "gap_alone_supports_victim_proof_failure": False,
        "gap_alone_supports_immunity": False,
        "independent_basis_status": "REPORTED_VERIFIED_REVIEW_ONLY" if independent else "NOT_VERIFIED",
        "preserve_counterevidence_status": x.counterevidence_exists.value,
        "preserve_unresolved_questions": True,
        "block_independent_review": False,
        "legal_retroactivity": "NOT_ASSESSED",
        "intent_or_malice": "NOT_ASSESSED",
        "responsibility": "NOT_ASSESSED",
        "causation": "NOT_ASSESSED",
        "automatic_guilt": False,
        "automatic_immunity": False,
        "total_score": None,
    }
