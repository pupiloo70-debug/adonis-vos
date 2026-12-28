import unittest
from dataclasses import replace
from candidate import State as S, Consent as C, Reuse, Progress, evaluate_reuse, evaluate_purpose

class ConsentTests(unittest.TestCase):
    def setUp(self):
        self.full = Reuse(public=S.YES, consent=C.GRANTED, purpose_match=S.YES,
                          recipient_match=S.YES, material_match=S.YES, validity_verified=S.YES)
    def test_public_not_consent(self):
        self.assertEqual(evaluate_reuse(Reuse(public=S.YES))["internal_voluntary_reuse_gate"], "HOLD")
    def test_matching_scope_not_approval(self):
        self.assertEqual(evaluate_reuse(self.full)["internal_voluntary_reuse_gate"], "SCOPE_MATCH_ONLY_FURTHER_REVIEW")
    def test_withdrawal(self):
        self.assertEqual(evaluate_reuse(replace(self.full, consent=C.WITHDRAWN))["internal_voluntary_reuse_gate"], "HOLD")
    def test_denial(self):
        self.assertEqual(evaluate_reuse(replace(self.full, consent=C.DENIED))["internal_voluntary_reuse_gate"], "HOLD")
    def test_expiration(self):
        self.assertEqual(evaluate_reuse(replace(self.full, consent=C.EXPIRED))["internal_voluntary_reuse_gate"], "HOLD")
    def test_scope_mismatch(self):
        for f in ("purpose_match","recipient_match","material_match","validity_verified"):
            with self.subTest(f=f):
                self.assertEqual(evaluate_reuse(replace(self.full, **{f:S.NO}))["internal_voluntary_reuse_gate"], "HOLD")
    def test_unknown_scope(self):
        self.assertEqual(evaluate_reuse(replace(self.full, validity_verified=S.UNKNOWN))["internal_voluntary_reuse_gate"], "HOLD")
    def test_adverse_attribution(self):
        out=evaluate_reuse(replace(self.full, adverse_interpretation=S.YES))
        self.assertEqual(out["third_party_interpretation"],"YES")
        self.assertFalse(out["victim_endorses_adverse_interpretation_inferred"])
        self.assertFalse(out["victim_waiver_inferred"])
    def test_counterevidence_not_suppressed(self):
        out=evaluate_reuse(Reuse(consent=C.DENIED, counterevidence_exists=S.YES))
        self.assertEqual(out["counterevidence_status_preserved"],"YES")
        self.assertFalse(out["block_independent_review"])
    def test_missing_controller_explanation(self):
        out=evaluate_reuse(Reuse(controller_explanation=S.NO))
        self.assertEqual(out["controller_explanation_status"],"NO")
        self.assertFalse(out["controller_immunity_inferred"])
    def test_no_legal_or_medical_judgment(self):
        out=evaluate_reuse(self.full)
        self.assertEqual((out["external_lawfulness"],out["causation"]),("NOT_ASSESSED","NOT_ASSESSED"))
        self.assertFalse(out["automatic_guilt"] or out["automatic_immunity"])
        self.assertIsNone(out["total_score"])
    def test_reject_invalid_input(self):
        with self.assertRaises(ValueError): evaluate_reuse(Reuse(public=True))

class PurposeTests(unittest.TestCase):
    def test_compensation_not_closure(self):
        self.assertEqual(evaluate_purpose(Progress(personal_compensation=S.YES))["purpose_status"],"OPEN")
    def test_victory_not_completion(self):
        self.assertEqual(evaluate_purpose(Progress(litigation_success=S.YES))["purpose_status"],"OPEN")
    def test_comfort_not_remedy(self):
        out=evaluate_purpose(Progress(comfort_or_reassurance=S.YES))
        self.assertIn("practical_remedy",out["pending_dimensions"])
    def test_rest_not_waiver(self):
        out=evaluate_purpose(Progress(rest_or_inactivity=S.YES))
        self.assertFalse(out["origin_standing_changed"] or out["auto_close_unresolved_questions"])
    def test_role_change_not_waiver(self):
        out=evaluate_purpose(Progress(role_changed=S.YES))
        self.assertFalse(out["origin_standing_changed"])
    def test_all_yes_requires_human_review(self):
        out=evaluate_purpose(Progress(S.YES,S.YES,S.YES,S.YES,S.YES))
        self.assertEqual(out["purpose_status"],"ALL_REPORTED_YES_HUMAN_REVIEW_REQUIRED")
        self.assertFalse(out["automatic_completion"])
    def test_unknown_preserved(self):
        out=evaluate_purpose(Progress())
        self.assertTrue(all(v=="UNKNOWN" for v in out["tracked_dimensions"].values()))
        self.assertIsNone(out["total_score"])
    def test_invalid_input(self):
        with self.assertRaises(ValueError): evaluate_purpose(Progress(truth_review="YES"))
if __name__ == "__main__": unittest.main()
