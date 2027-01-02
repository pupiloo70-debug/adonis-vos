# RSI-QA-I18N-001 browser transport diagnosis candidate

2027-01-01 KST. Research only. Original run [53065749201](https://github.com/pupiloo70-debug/adonis-vos/actions/runs/53065749201): SHA256 4/4, Python 12/12, browser 0/66, all failed with page.waitForFunction Timeout 5000ms. Original ZIP, original 66 assertions, deployed v399 source and historical status.json unchanged. The precise cause is not yet established.

The candidate compares the original intercepted HTTP test origin without charset, the same origin with explicit UTF-8, and a real loopback-only UTF-8 HTTP server. Logs record page errors, request failures, response MIME types and actual browser initialization state. The same 66 assertions run against the real loopback server only after its readiness probe succeeds. External browser requests are blocked, and no live site data or deployment is changed. No passing tests are manufactured; initialization failure blocks the 66 checks. Diagnostic probes are not counted as additional regression passes. Python test suite is unchanged. Local Python 12/12; browser executable unavailable locally (wrapper exists, binary missing). Hosted CI required.

Main, AX-01~10, CentralCore 0.2, 0.3 HOLD, total_score=null unchanged. Passing synthetic tests would not demonstrate complete seven-language live site coverage or translation quality.
