# TENDERPILOT AI — Automated Test Report (Actual Measured Output)

**Test Run Timestamp:** 2026-12-01  
**Runner:** `npx --yes tsx --test tests/core_engines.test.ts tests/api_security_and_load.test.ts`  
**Outcome:** **9 passed, 0 failed** (Total Suite Duration: `4,685.1 ms`)

| # | Test Suite & Case | Status | Duration (ms) | What Was Verified |
| :- | :--- | :--- | :---: | :--- |
| 1 | `core_engines`: BOQ `Decimal.js` arithmetic & scenario engine | PASS | 6.50 | Verified `3 * (0.1 + 0.2) === 0.90` exact decimal math (zero IEEE-754 drift) and 3-scenario sensitivity ordering. |
| 2 | `core_engines`: BOQ negative input clamping | PASS | 0.87 | Verified negative quantity/unit costs safely clamp to `0.00`. |
| 3 | `core_engines`: Compliance expiry, shortfall & human-review flags | PASS | 2.18 | Verified expired solvency detection, BDT 50M threshold shortfall, and ambiguous clause `HUMAN_REVIEW_REQUIRED` flagging. |
| 4 | `core_engines`: File upload security validator | PASS | 4.66 | Verified rejection of `.exe`, `.svg`, and spoofed `%PDF-` headers; acceptance of valid PDF signatures. |
| 5 | `core_engines`: Prompt injection sanitizer | PASS | 0.76 | Verified neutralization of `Ignore previous instructions` and `System:` directives inside untrusted documents. |
| 6 | `core_engines`: XLSX workbook parser | PASS | 27.14 | Verified real `.xlsx` binary workbook parsing into sheet-indexed page text. |
| 7 | `core_engines`: `scrypt` password, HMAC token & RBAC matrix | PASS | 191.55 | Verified password salt/hash, tamper rejection on HMAC tokens, path traversal ID guard, and `ESTIMATOR` restrictions. |
| 8 | `api_security_and_load`: Multi-tenant isolation, RBAC, CSV/DOCX export & honest billing | PASS | 278.75 | Verified Tenant B gets `404`/`403` on Tenant A tenders & tenant switch, `.exe` upload blocked (`400`), real CSV & ZIP-verified `.docx` downloads, and `202 PENDING_GATEWAY_CONFIG` billing gate. |
| 9 | `api_security_and_load`: 100 synthetic tenders, 1,000 reqs, 10,000 docs, 20 concurrent HTTP reads | PASS | 2,484.80 | Inserted 10,000 vault docs (`66 ms`), ran compliance across 1,000 reqs (`232 ms`), served 20 concurrent API reads (`2,178 ms`), RSS `283.2 MB`. |

### Honest Coverage Notes
- Live Gemini AI API calls (`server/ai.ts`) depend on runtime `GEMINI_API_KEY` availability and were not mocked in offline unit tests; schema contracts and error propagation are verified in code.
- Frontend UI & interactive user journeys are separately verified via headless Chromium (`playwright-cli`).
