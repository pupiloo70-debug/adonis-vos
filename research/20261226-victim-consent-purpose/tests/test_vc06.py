"""VC-06 synthetic counterexamples; not a reproduction of LP728 evidence."""
import unittest
from dataclasses import replace
from candidate import Availability as A, State as S, EvidenceGap, evaluate_evidence_gap

class VC06Tests(unittest.TestCase):
    def setUp(self):
        self.gap = EvidenceGap(availability=A.REPORTED_MISSING,
                               gap_used_to_deny_causation=S.YES)
    def test_gap_denial_flag(self):
        out = evaluate_evidence_gap(self.gap)
        self.assertIn("GAP_AS_ADVERSE_BASIS_REVIEW", out["review_flags"])
        for field in ("gap_alone_supports_causation_denial", "gap_alone_supports_victim_proof_failure",
                      "gap_alone_supports_immunity"):
            self.assertFalse(out[field])
    def test_reported_missing_not_verified_destruction(self):
        out = evaluate_evidence_gap(self.gap)
        self.assertEqual(out["input_states"]["availability"], "REPORTED_MISSING")
        self.assertEqual(out["responsibility"], "NOT_ASSESSED")
    def test_confirmed_loss_not_proof_of_causation_or_malice(self):
        out = evaluate_evidence_gap(replace(self.gap, availability=A.VERIFIED_DESTROYED))
        self.assertFalse(out["gap_alone_supports_causation_confirmation"])
        self.assertEqual((out["causation"],out["intent_or_malice"]),("NOT_ASSESSED","NOT_ASSESSED"))
        self.assertFalse(out["automatic_guilt"])
    def test_restriction_not_destruction(self):
        out = evaluate_evidence_gap(replace(self.gap, availability=A.ACCESS_RESTRICTED))
        self.assertEqual(out["input_states"]["availability"],"ACCESS_RESTRICTED")
        self.assertIn("GAP_AS_ADVERSE_BASIS_REVIEW",out["review_flags"])
    def test_later_rule_without_verified_basis(self):
        out = evaluate_evidence_gap(replace(self.gap, later_rule_applied_to_earlier_material=S.YES))
        self.assertIn("LATER_RULE_APPLICATION_REVIEW",out["review_flags"])
        self.assertIn("RETENTION_OR_TRANSITION_BASIS_UNRESOLVED",out["review_flags"])
        self.assertEqual(out["legal_retroactivity"],"NOT_ASSESSED")
    def test_later_rule_verified_transition_still_no_legal_verdict(self):
        out = evaluate_evidence_gap(replace(self.gap, later_rule_applied_to_earlier_material=S.YES,
              original_retention_rule_verified=S.YES,transition_basis_verified=S.YES))
        self.assertNotIn("RETENTION_OR_TRANSITION_BASIS_UNRESOLVED",out["review_flags"])
        self.assertEqual(out["legal_retroactivity"],"NOT_ASSESSED")
    def test_unknown_application_preserved(self):
        out = evaluate_evidence_gap(self.gap)
        self.assertIn("RULE_APPLICATION_UNRESOLVED",out["review_flags"])
        self.assertEqual(out["input_states"]["later_rule_applied_to_earlier_material"],"UNKNOWN")
    def test_no_disposal_date_disclosed(self):
        out = evaluate_evidence_gap(replace(self.gap, disposal_date_disclosed=S.NO))
        self.assertIn("DISPOSAL_DATE_DISCLOSURE_UNRESOLVED",out["review_flags"])
        self.assertEqual(out["intent_or_malice"],"NOT_ASSESSED")
    def test_disclosure_not_verification(self):
        out = evaluate_evidence_gap(replace(self.gap, disposal_date_disclosed=S.YES))
        self.assertNotIn("DISPOSAL_DATE_DISCLOSURE_UNRESOLVED",out["review_flags"])
        self.assertIn("DISPOSAL_DATE_VERIFICATION_UNRESOLVED",out["review_flags"])
    def test_date_verified_not_disclosed(self):
        out = evaluate_evidence_gap(replace(self.gap, disposal_date_verified=S.YES,disposal_date_disclosed=S.NO))
        self.assertIn("DATE_VERIFIED_BUT_NOT_DISCLOSED_CHECK_SCOPE",out["review_flags"])
    def test_relevant_finding_not_reviewed(self):
        out = evaluate_evidence_gap(replace(self.gap, relevant_finding_review_requested=S.YES,
                                           relevant_finding_reviewed=S.NO))
        self.assertIn("RELEVANT_FINDING_REVIEW_OPEN",out["review_flags"])
        self.assertTrue(out["preserve_unresolved_questions"])
    def test_relevant_finding_reviewed_negative_control(self):
        out = evaluate_evidence_gap(replace(self.gap, relevant_finding_review_requested=S.YES,
                                           relevant_finding_reviewed=S.YES))
        self.assertNotIn("RELEVANT_FINDING_REVIEW_OPEN",out["review_flags"])
    def test_independent_evidence_not_blocked(self):
        out = evaluate_evidence_gap(replace(self.gap, independent_basis_identified=S.YES,
                         independent_basis_verified=S.YES,counterevidence_exists=S.YES))
        self.assertEqual(out["independent_basis_status"],"REPORTED_VERIFIED_REVIEW_ONLY")
        self.assertEqual(out["preserve_counterevidence_status"],"YES")
        self.assertFalse(out["block_independent_review"])
        self.assertEqual(out["causation"],"NOT_ASSESSED")
    def test_inconsistent_independent_basis(self):
        out = evaluate_evidence_gap(replace(self.gap, independent_basis_verified=S.YES,
                                           independent_basis_identified=S.NO))
        self.assertIn("INDEPENDENT_BASIS_METADATA_INCONSISTENT",out["review_flags"])
        self.assertEqual(out["independent_basis_status"],"NOT_VERIFIED")
    def test_controller_not_verified_no_auto_immunity(self):
        out = evaluate_evidence_gap(replace(self.gap, controller_responsibility_verified=S.NO))
        self.assertIn("CONTROLLER_RESPONSIBILITY_UNRESOLVED",out["review_flags"])
        self.assertFalse(out["automatic_immunity"])
    def test_clear_available_negative_control(self):
        out = evaluate_evidence_gap(EvidenceGap(availability=A.AVAILABLE,
                 later_rule_applied_to_earlier_material=S.NO,gap_used_to_deny_causation=S.NO))
        self.assertEqual(out["review_flags"],[])
        self.assertEqual(out["review_status"],"NO_FLAG_FROM_SUPPLIED_METADATA")
        self.assertEqual(out["causation"],"NOT_ASSESSED")
    def test_unknown_use_not_observed_abuse(self):
        out = evaluate_evidence_gap(EvidenceGap())
        self.assertIn("GAP_USE_UNRESOLVED",out["review_flags"])
        self.assertNotIn("GAP_AS_ADVERSE_BASIS_REVIEW",out["review_flags"])
    def test_reject_invalid_type_and_no_score(self):
        with self.assertRaises(ValueError):
            evaluate_evidence_gap(EvidenceGap(availability="VERIFIED_DESTROYED"))
        self.assertIsNone(evaluate_evidence_gap(self.gap)["total_score"])

if __name__ == "__main__": unittest.main()
