import unittest
from recursive_policy import report

def e(i,issue,day,state): return dict(event_id=str(i),issue_id=issue,date_kst=day,state=state)
class Cutoff(unittest.TestCase):
 def test_future_reopen(self):
  self.assertEqual(report([e(1,'A','2026-12-31','RESOLVED_LOCAL'),e(2,'A','2027-01-01','REOPENED')],'annual','2026')['open_at_cutoff'],[])
 def test_future_resolution(self):
  self.assertEqual(report([e(1,'A','2026-12-31','NOTED'),e(2,'A','2027-01-01','RESOLVED_LOCAL')],'annual','2026')['open_at_cutoff'],['A'])
 def test_future_new(self):
  self.assertEqual(report([e(1,'B','2027-01-01','NOTED')],'annual','2026')['open_at_cutoff'],[])
 def test_unsorted(self):
  with self.assertRaisesRegex(ValueError,'chronological'): report([e(2,'A','2026-12-31','RESOLVED_LOCAL'),e(1,'A','2026-12-30','NOTED')],'annual','2026')
 def test_prior_open(self):
  self.assertEqual(report([e(1,'A','2025-12-31','NOTED')],'annual','2026')['open_at_cutoff'],['A'])
 def test_month(self):
  self.assertEqual(report([e(1,'A','2026-11-30','NOTED'),e(2,'A','2026-12-01','RESOLVED_LOCAL')],'monthly','2026-11')['open_at_cutoff'],['A'])
 def test_week(self):
  self.assertEqual(report([e(1,'A','2026-12-06','NOTED'),e(2,'A','2026-12-07','RESOLVED_LOCAL')],'weekly','2026-W49')['open_at_cutoff'],['A'])
