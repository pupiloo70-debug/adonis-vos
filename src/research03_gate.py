"""Isolated stdin bridge to the existing synthetic review candidates."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'research'
sys.path[:0] = [str(root / '20261226-victim-consent-purpose'),
                str(root / '2026-11-28-p05-p02-correction-candidate/candidate')]
import candidate as vc
from correction4_guard import evaluate


def model(cls, fields):
    if not isinstance(fields, dict):
        raise ValueError('OBJECT_REQUIRED')
    return cls(**{k: cls.__dataclass_fields__[k].type(v) for k, v in fields.items()})


def main():
    limit = 2 * 1024 * 1024
    raw = sys.stdin.buffer.read(limit + 1)
    if len(raw) > limit:
        raise ValueError('LIMIT')
    x = json.loads(raw)
    if x['project'].get('synthetic') is not True:
        raise ValueError('SYNTHETIC_ONLY')
    guard = evaluate(x['project'])
    if (guard['external_execution'] is not False or guard['total_score'] is not None
            or guard['release_or_R3_approval_changed'] is not False
            or guard['legal_or_medical_finding'] is not False):
        raise ValueError('GUARD_CONTRACT')
    print(json.dumps({
        'schema': 'VOS03-RESEARCH-GATES/1',
        'reviews': guard['reviews'],
        'reuse': vc.evaluate_reuse(model(vc.Reuse, x['reuse'])),
        'purpose': vc.evaluate_purpose(model(vc.Progress, x['progress'])),
        'gaps': [{'id': g['id'], 'result': vc.evaluate_evidence_gap(
            model(vc.EvidenceGap, g['states']))} for g in x['gaps']],
    }, allow_nan=False))


if __name__ == '__main__':
    main()
