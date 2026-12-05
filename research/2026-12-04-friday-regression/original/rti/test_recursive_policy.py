import unittest
from recursive_policy import *
class TestPolicy(unittest.TestCase):
 def gate(self,a,**kw):
  return gate(a,**({'authorized_scope':True,'invariants':INVARIANTS,'synthetic_only':True}|kw))
 def test_local(self): self.assertEqual(self.gate('local_patch'),'ALLOW_LOCAL_RESEARCH')
 def test_forbidden(self):
  for a in LIMITS: self.assertEqual(self.gate(a),'HOLD_FOR_HUMAN_REVIEW')
 def test_score(self): self.assertEqual(self.gate('local_patch',invariants=INVARIANTS|{'score':1}),'HOLD_FOR_HUMAN_REVIEW')
 def test_private(self): self.assertEqual(self.gate('local_patch',synthetic_only=False),'HOLD_UNVERIFIED_SCOPE')
 def test_risk(self): self.assertEqual(self.gate('local_patch',unresolved_risk=True),'HOLD_FOR_HUMAN_REVIEW')
 def test_unverified(self): self.assertEqual(self.gate('local_patch',authorized_scope=False),'HOLD_UNVERIFIED_SCOPE')
 def test_no_skip(self):
  with self.assertRaises(ValueError): transition('DISCOVERED','RESOLVED_LOCAL')
 def test_independent(self):
  with self.assertRaises(ValueError): transition('AWAITING_INDEPENDENT_REVIEW','RESOLVED_LOCAL',evidence={'independent_receipt':'self'})
 def test_failure_loop(self): self.assertEqual(transition('TESTED','RETEST_REQUIRED'),'RETEST_REQUIRED')
 def test_resolution(self): self.assertEqual(transition('AWAITING_INDEPENDENT_REVIEW','RESOLVED_LOCAL',evidence={'independent_receipt':'synthetic-reference','independent_verified':True,'same_case_pass':True,'regression_pass':True,'conflict_pass':True,'no_material_conflict':True}),'RESOLVED_LOCAL')
 def test_reopen(self): self.assertEqual(transition('RESOLVED_LOCAL','REOPENED'),'REOPENED')
 def test_period(self): self.assertEqual(period_key('2026-12-01','weekly'),'2026-W49')
 def test_report(self):
  e=[{'event_id':'1','issue_id':'A','date_kst':'2026-11-30','state':'NOTED'},{'event_id':'2','issue_id':'A','date_kst':'2026-12-01','state':'RESOLVED_LOCAL'}]
  self.assertEqual(report(e,'monthly','2026-12')['open_at_cutoff'],[])
  self.assertEqual(report(e,'annual','2026')['unique_issues_in_period'],1)
  with self.assertRaises(ValueError): report(e+e,'annual','2026')
if __name__=='__main__': unittest.main()
