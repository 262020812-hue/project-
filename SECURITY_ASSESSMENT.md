# TENDERPILOT AI — Security Assessment & Threat Model

**Assessment Date:** 2026-12-01  
**Scope:** Multi-tenant API (`server.ts`), `node:sqlite` Data Partitioning (`server/db.ts`), Document Parser (`src/core/documentParser.ts`), Gemini AI Extraction (`server/ai.ts`), and Auth/RBAC (`src/core/security.ts`).

---

## 1. Verified Safeguards Implemented

1. **Zero-Trust Multi-Tenant Isolation:**
   - Every tenant-owned database table enforces `tenant_id` foreign keys and `WHERE tenant_id = ?` scoping derived strictly from the server-verified HMAC-SHA256 Bearer token (`req.authCtx.tenantId`), never from client-supplied request body parameters.
   - Workspace switching (`/api/tenants/switch`) verifies active membership in `memberships(user_id, tenant_id)` before re-issuing a scoped token.
2. **Server-Side API Key & Secret Boundaries:**
   - `GEMINI_API_KEY` is accessed strictly inside `server/ai.ts` on the Node.js server; never bundled into Vite client code (`VITE_*` variables contain no secrets).
   - Session Bearer tokens are stored strictly in React memory (`src/api/client.ts`), avoiding `localStorage`/`sessionStorage` token theft risks.
3. **Password & Session Cryptography:**
   - Passwords hashed with per-user 16-byte random salt + `crypto.scryptSync` (64-byte derived key) and verified via `crypto.timingSafeEqual`.
   - Auth tokens signed with HMAC-SHA256 (`process.env.SESSION_SECRET` or ephemeral `crypto.randomBytes(32)` fallback).
4. **Role-Based Access Control (RBAC) & Document Sensitivity Masking:**
   - 6 granular roles (`OWNER`, `ADMIN`, `BID_MANAGER`, `ESTIMATOR`, `REVIEWER`, `VIEWER`).
   - `ESTIMATOR` and `VIEWER` roles receive masked identifiers for `RESTRICTED` vault documents (e.g., e-TIN, Bank Solvency, Audited Financials) and cannot approve compliance checks or bid proposals.
5. **Untrusted Document & Prompt Injection Defense:**
   - `validateUploadedFile` checks file size ($\le 15\text{ MB}$), allowlisted extensions (`.pdf`, `.docx`, `.xlsx`, `.xls`, `.csv`, `.txt`), blocks executables/scripts/SVGs, and verifies binary magic signatures (`%PDF-`, `PK\x03\x04`).
   - `sanitizeUntrustedDocumentText` neutralizes common prompt-injection directives (`ignore previous instructions`, `system:`, `<|im_start|>`) and isolates document text inside explicit `<<<UNTRUSTED_TENDER_DOCUMENT_DATA>>>` boundaries with strict system instructions.
6. **Rate Limiting & Audit Trails:**
   - Per-IP sliding-window rate limits applied to authentication (`/api/auth/*`) and AI routes (`/api/tenders/:id/analyze`, `/api/tenders/:id/bid/draft`), backed by tenant AI credit caps.
   - Immutable `audit_logs` table records registrations, logins, file uploads, AI analyses, compliance runs, team invitations, and human bid approvals.

---

## 2. Residual Risks & Production Hardening Recommendations

- **Antivirus / Malware Scanning:** File magic bytes and extensions are validated, and documents are parsed in memory without execution; before commercial launch at scale, wire uploaded buffers through an external ClamAV / cloud malware scanning microservice prior to archival storage.
- **Persistent Secret & Object Storage:** Configure a persistent `SESSION_SECRET` environment variable across multi-instance Cloud Run deployments and offload raw PDF binaries to encrypted S3/GCS buckets with signed URLs.
- **External Payment Gateway:** Commercial card/MFS billing (Stripe / SSLCommerz) is intentionally gated behind `STRIPE_SECRET_KEY`; when unconfigured, plan requests log cleanly as `PENDING_GATEWAY_CONFIG` without fabricating charges.
