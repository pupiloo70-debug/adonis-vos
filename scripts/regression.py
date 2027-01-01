"""Run the supported synthetic suites once each, in isolated processes."""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
R = ROOT / 'research'

# Paths are relative to research/. Counts are floors, never success substitutes.
PYTHON = [
    ('0.3', '.', 40),
    ('0.3-local-correction.3', '.', 132),
    ('0.3-local-correction.4/guard-candidate-v0.2', '.', 68),
    ('2026-11-23-adaptive-conflict-buffer', '.', 14),
    ('2026-11-24-r3-victim-origin-loop', '.', 16),
    ('2026-11-28-p05-p02-correction-candidate/candidate', '.', 82),
    ('2026-12-01-recursive-technical-improvement', '.', 13),
    ('2026-12-04-friday-regression/candidate/rti', '.', 21),
    ('20261226-victim-consent-purpose', 'tests', 38),
]
NODE = [
    '0.2-core-guard-integration.v2/review-identity.test.mjs',
    '0.2-core-guard-integration.v2/verification/independent-identity.test.mjs',
    '0.3-local-correction.3/bridge.test.mjs',
    '2026-11-18-context-core-integration/integration.test.mjs',
    '2026-11-18-context-core-integration/p02/*.test.mjs',
    '2026-11-18-typed-dependency-local/candidate/*.test.mjs',
    '2026-12-02-p02-ld-local-research/candidate/tests/*.test.mjs',
    '2026-12-04-friday-regression/candidate/tests/*.test.mjs',
    '0.3-integration-candidate/2026-12-11-cag-p02/candidate/tests/*.test.mjs',
    '0.3-integration-candidate/2026-12-13-vls-p02/candidate/*.test.mjs',
]
# Isolate same-named Python modules. Never silently succeed on an empty suite.
DISCOVER = """
import unittest, sys
def cases(s):
    for t in s:
        if isinstance(t, unittest.TestSuite): yield from cases(t)
        else: yield t
suite = unittest.defaultTestLoader.discover(sys.argv[1], pattern=sys.argv[2])
ids = [t.id() for t in cases(suite)]
if len(set(ids)) != len(ids): raise SystemExit('Duplicate test ID')
result = unittest.TextTestRunner(verbosity=2).run(suite)
if result.testsRun < int(sys.argv[3]) or result.skipped or result.expectedFailures or not result.wasSuccessful():
    raise SystemExit('Incomplete or failed suite')
"""

def check(args, cwd=ROOT):
    print('Running', cwd.relative_to(ROOT), args[0], *args[4:] if args[0] == sys.executable else args[1:], flush=True)
    subprocess.run(args, cwd=cwd, check=True)

def run_python():
    for name, start, minimum in PYTHON:
        directory = R / name
        if start == 'tests':
            for file in ('test_candidate.py', 'test_vc06.py'):
                if not (directory / start / file).is_file():
                    raise SystemExit('Missing required suite: ' + file)
        # This archive also contains test_flawed.py, an intentionally failing control.
        pattern = 'test_victim_origin_trace.py' if 'victim-origin-loop' in name else 'test*.py'
        check([sys.executable, '-B', '-c', DISCOVER, start, pattern, str(minimum)], directory)

def run_node():
    files = []
    for pattern in NODE:
        found = sorted(R.glob(pattern))
        if not found:
            raise SystemExit('Missing suite: ' + pattern)
        files.extend(found)
    if len(files) != len(set(files)):
        raise SystemExit('Duplicate Node suite')
    # Historical shell stubs exit before reading stdin, racing Node's pipe writer.
    # In disposable copies only, drain stdin before the same mock response.
    # Keep original imports, production code, assertions and archives intact.
    with tempfile.TemporaryDirectory() as tmp:
        for v in ('v1', 'v2'):
            src = R / ('0.2-core-guard-integration.' + v)
            mirror = Path(tmp) / v
            mirror.mkdir()
            for name in ('core_guard.mjs', 'synthetic-input.json'):
                (mirror / name).symlink_to(src / name)
            code = (src / 'integration.test.mjs').read_text()
            marker = r"#!/bin/sh\n"
            if code.count(marker) != 1:
                raise SystemExit('Recheck legacy shell fixture: ' + v)
            dest = mirror / 'integration.test.mjs'
            dest.write_text(code.replace(marker, marker + r"/bin/cat >/dev/null\n"))
            files.append(dest)
        check(['node', '--test', '--test-concurrency=2', *map(str, files)])

if __name__ == '__main__':
    if sys.argv[1:] == ['python']:
        run_python()
    elif sys.argv[1:] == ['node']:
        run_node()
    else:
        raise SystemExit('usage: regression.py python|node')
