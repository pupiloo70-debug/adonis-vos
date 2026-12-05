import unittest
from recursive_policy import gate, INVARIANTS
class Invariants(unittest.TestCase):
 def test_integer_not_boolean(self):
  self.assertEqual(gate('local_patch',authorized_scope=True,invariants=INVARIANTS|{'r3_final_authority':1,'private_case_data_publication':0},synthetic_only=True),'HOLD_FOR_HUMAN_REVIEW')
