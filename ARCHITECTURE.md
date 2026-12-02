# TENDERPILOT AI — Complete SaaS Architecture & Engineering Specification

**Version:** 1.0  
**Runtime Stack:** React 19 + TypeScript + Tailwind CSS v4 + Recharts + Node.js 22 + Express + `node:sqlite` (SQLite WAL) + `@google/genai` (`gemini-4-hydrogen`)  
**Note on Database Choice:** Firebase provisioning was declined during environment setup; per platform compatibility guidelines, the application implements an identical multi-tenant relational/document architecture backed by Node.js 22's native `node:sqlite` engine with strict tenant isolation (`tenant_id` partitioning) and HMAC-SHA256 Bearer authentication, while maintaining full portability to Cloud Firestore or PostgreSQL.

---

## 1. Multi-Tenant System Architecture

```
+-------------------------------------------------------------------+
|                     Browser Client (React SPA)                    |
|  - Memory-resident Bearer Token (no localStorage token leakage)   |
|  - Bilingual i18n (English / বাংলা)                               |
|  - Split-screen Document Viewer + Citation Highlighting           |
|  - Deterministic Decimal.js BOQ Preview + Recharts Visualizations |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON / Multipart (<=15MB)
                                  v
+-------------------------------------------------------------------+
|               Node.js Express API Gateway (Port 3000)             |
|  - Rate Limiter (per-IP & per-tenant AI quota guard)              |
|  - HMAC-SHA256 Token Verification + RBAC Permission Middleware    |
|  - Multer File Inspector (Magic Bytes, MIME, Extension, Size)     |
|  - Prompt Injection Sanitizer (Untrusted Data Delimiters)         |
+--------+--------------------+--------------------+----------------+
         |                    |                    |
         v                    v                    v
+----------------+   +------------------+   +-----------------------+
| node:sqlite DB |   | Server AI Engine |   | Document & Export     |
| (WAL Mode)     |   | @google/genai    |   | Engines               |
| - tenants      |   | gemini-4-hydrogen|   | - pdfjs-dist (pages)  |
| - users        |   | - Structured     |   | - mammoth (DOCX)      |
| - memberships  |   |   JSON schemas   |   | - xlsx (XLSX/CSV)     |
| - profiles     |   | - Multimodal OCR |   | - docx (Bid export)   |
| - documents    |   |   fallback       |   | - decimal.js (BOQ)    |
| - tenders      |   +------------------+   +-----------------------+
| - requirements |
| - compliance   |
| - boq_models   |
| - bid_proposals|
| - audit_logs   |
+----------------+
```

---

## 2. Database Schema (Multi-Tenant Relational Model)

Every tenant-scoped table carries `tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`, indexed for fast isolation queries. No API query accepts a raw `tenant_id` from the request body without verifying membership in `memberships(user_id, tenant_id)`.

| Table | Primary Key | Tenant Scoped | Purpose |
| :--- | :--- | :--- | :--- |
| `tenants` | `id` | Root | Organization workspace, subscription plan (`FREE`, `STARTER`, `PROFESSIONAL`, `BUSINESS`, `ENTERPRISE`), AI credit quota & usage counters, onboarding status. |
| `users` | `id` | Global Identity | Email, full name, scrypt password hash + salt, platform super-admin flag, language preference (`en`/`bn`), created_at. |
| `memberships` | `id` | Yes (`tenant_id`) | Maps `user_id` to `tenant_id` with RBAC `role` (`OWNER`, `ADMIN`, `BID_MANAGER`, `ESTIMATOR`, `REVIEWER`, `VIEWER`). |
| `company_profiles` | `id` | Yes (`tenant_id`) | Reusable bidding entities (multiple profiles per tenant for consultancies/JV partners): legal name, TIN, VAT/BIN, trade license no, annual turnover (3yr/5yr), liquid assets, key personnel JSON, equipment JSON, experience JSON. |
| `company_documents` | `id` | Yes (`tenant_id`) | Vault records linked to `profile_id`: category (`TRADE_LICENSE`, `TIN`, `VAT_BIN`, `AUDIT_REPORT`, `EXPERIENCE_CERT`, `SOLVENCY`, `MAL`, `PERSONNEL`, `EQUIPMENT`), issue/expiry dates, verification status, sensitivity level (`STANDARD`/`RESTRICTED`). |
| `tenders` | `id` | Yes (`tenant_id`) | Tender opportunities (manual upload or authorized public entry): e-GP/ref ID, title, procuring entity, ministry/agency, category (`WORKS`, `GOODS`, `SERVICES`, `CONSULTING`), district/location, estimated value BDT, deadline ISO, status (`DISCOVERED`, `EVALUATING`, `GO`, `NO_GO`, `PREPARING`, `SUBMITTED`, `ARCHIVED`), watchlist flag, bid/no-bid score. |
| `tender_files` | `id` | Yes (`tenant_id`) | Uploaded source documents linked to `tender_id`: filename, MIME type, byte size, sha256 hash, page count, parsed page-indexed text JSON (`[{ page, text }]`). |
| `extracted_requirements` | `id` | Yes (`tenant_id`) | AI-extracted requirements with strict citations: `category`, `requirement_text`, `threshold_value`, `source_filename`, `page_number`, `excerpt`, `confidence` (`HIGH`/`MEDIUM`/`LOW`), `verification_status` (`UNVERIFIED`/`VERIFIED`/`AMBIGUOUS_HUMAN_REVIEW`/`REJECTED`), `is_mandatory`. |
| `compliance_checks` | `id` | Yes (`tenant_id`) | Maps `requirement_id` + `profile_id` -> `status` (`MET`/`PARTIAL`/`MISSING`/`EXPIRING_SOON`/`HUMAN_REVIEW_REQUIRED`), matched `company_document_id`, gap notes, reviewer approval. |
| `boq_models` | `id` | Yes (`tenant_id`) | Deterministic BOQ models per `tender_id`: currency (`BDT`/`USD`), line items JSON, cost parameters (`overheadPct`, `contingencyPct`, `vatPct`, `aitPct`, `targetMarginPct`), computed summary JSON, scenario comparisons. |
| `bid_proposals` | `id` | Yes (`tenant_id`) | Bid assembly workspace per `tender_id` & `profile_id`: sections JSON, approval state (`DRAFT`/`IN_REVIEW`/`APPROVED`), human sign-off user & timestamp. |
| `bid_versions` | `id` | Yes (`tenant_id`) | Immutable version snapshots of proposal drafts with editor `user_id` and change note. |
| `tasks` | `id` | Yes (`tenant_id`) | Tender workflow tasks: assignee, due date, priority, status (`TODO`/`IN_PROGRESS`/`DONE`). |
| `notes` | `id` | Yes (`tenant_id`) | Internal team comments on tenders. |
| `notifications` | `id` | Yes (`tenant_id`) | Deadline alerts, document expiry warnings, review requests, read state. |
| `billing_records` | `id` | Yes (`tenant_id`) | Subscription ledger, plan changes, AI credit top-ups (records `PENDING_CONFIG` if payment gateway credentials are absent—never fabricated). |
| `audit_logs` | `id` | Yes (`tenant_id`) | Immutable trail of auth events, file uploads, AI calls, compliance approvals, exports, RBAC updates. |
| `feedback_entries` | `id` | Yes (`tenant_id`) | Pilot & customer feedback submissions for product validation. |

---

## 3. API Contracts (REST JSON + Multipart)

All `/api/*` routes (except `/api/health`, `/api/auth/register`, `/api/auth/login`, `/api/auth/demo`) require `Authorization: Bearer <token>`.

- `GET /api/health` — Liveness & DB status.
- `POST /api/auth/register` — Create user + tenant workspace + OWNER membership.
- `POST /api/auth/login` — Verify scrypt password hash, issue signed token.
- `POST /api/auth/demo` — Sign into pre-seeded Bangladesh engineering contractor workspace for evaluation.
- `GET /api/auth/me` — Current user, active tenant, role, and all tenant memberships.
- `POST /api/tenants/switch` — Switch active tenant workspace (`tenantId` validated against `memberships`).
- `PATCH /api/tenants/onboarding` — Save onboarding preferences (sector, districts, categories, language).
- `GET /api/tenders` / `POST /api/tenders` / `PATCH /api/tenders/:id` / `DELETE /api/tenders/:id`
- `POST /api/tenders/:id/files` — Multipart upload (`.pdf`, `.docx`, `.xlsx`, `.csv`, `.txt`), parses pages, stores extracted text.
- `POST /api/tenders/:id/analyze` — Server-side Gemini AI extraction with strict citation schema + BOQ item detection; deducts AI credits; returns structured requirements.
- `PATCH /api/requirements/:id` — Human verification/rejection/flagging of extracted requirements.
- `GET /api/profiles` / `POST /api/profiles` / `PATCH /api/profiles/:id`
- `GET /api/documents` / `POST /api/documents` / `PATCH /api/documents/:id` / `DELETE /api/documents/:id`
- `POST /api/tenders/:id/compliance/run` — Runs deterministic compliance matching against selected company profile + vault docs.
- `PATCH /api/compliance/:id` — Human review & approval of compliance row.
- `GET /api/tenders/:id/boq` / `PUT /api/tenders/:id/boq` — Saves BOQ inputs and recomputes deterministic Decimal.js totals + scenarios server-side.
- `GET /api/tenders/:id/boq/export?format=csv|xlsx` — Real CSV or Excel workbook download.
- `GET /api/tenders/:id/bid` / `POST /api/tenders/:id/bid/draft` / `PUT /api/tenders/:id/bid` / `POST /api/tenders/:id/bid/approve`
- `GET /api/tenders/:id/bid/export?format=docx` — Real Word `.docx` download with `[AI DRAFT - VERIFY BEFORE SUBMISSION]` watermark/header if unapproved.
- `GET/POST/PATCH /api/tasks`, `GET/POST /api/notes`, `GET/PATCH /api/notifications`
- `GET/POST/PATCH /api/team`, `GET/POST /api/billing`, `GET /api/audit-logs`, `GET /api/admin/overview` (Super Admin only), `POST /api/feedback`.

---

## 4. Security Model & RBAC Matrix

| Role | View Tenders & Vault | Upload / Edit BOQ & Drafts | Approve Compliance / Bids | Manage Team & Billing | Restricted Vault Docs |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `OWNER` | Yes | Yes | Yes | Yes | Yes |
| `ADMIN` | Yes | Yes | Yes | Yes | Yes |
| `BID_MANAGER` | Yes | Yes | Yes | No | Yes |
| `ESTIMATOR` | Yes | BOQ & Tasks Only | No | No | Masked |
| `REVIEWER` | Yes | Notes & Approvals | Yes | No | Yes |
| `VIEWER` | Read-Only | No | No | No | Masked |

---

## 5. Implementation Checklist
- [x] Stage 1: Verifiable Market Research (`MARKET_RESEARCH.md`)
- [ ] Stage 2: Database schema, security primitives & core pure-logic modules
- [ ] Stage 3: Tender discovery, watchlists & deadline alerts
- [ ] Stage 4: Multi-format parser & citation-grounded Gemini extraction + split viewer
- [ ] Stage 5: Company compliance vault, expiry tracking & deterministic matching
- [ ] Stage 6: Deterministic `Decimal.js` BOQ engine & CSV/XLSX export
- [ ] Stage 7: Human-reviewed Bid Preparation workspace & DOCX export
- [ ] Stage 8–11: Full 17-screen dark-navy / warm-white / amber bilingual SaaS UI
- [ ] Stage 12: Automated unit, security, extraction & 10,000-record load test suite
- [ ] Stage 13: Commercial validation toolkit (`COMMERCIAL_VALIDATION.md`)
