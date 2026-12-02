# TENDERPILOT AI — Installation & Deployment Guide

## Prerequisites
- **Node.js:** `v22.x` (uses built-in `node:sqlite` engine; no external database daemon required for single-node deployment).
- **Gemini API Key:** Required server-side for AI document extraction and grounded bid drafting (`GEMINI_API_KEY`).

## Local Installation
```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env (or AI Studio Settings > Secrets)
npm run dev
```
The server starts on `http://localhost:3000` with Express API routes and Vite frontend middleware.

## Production Build & Start
```bash
npm run build
npm run start
```
`"start": "NODE_ENV=production tsx server.ts"` serves the compiled `dist/` bundle alongside `/api/*`.

## Automated Verification
```bash
npx --yes tsx --test tests/core_engines.test.ts tests/api_security_and_load.test.ts
npm run lint
npm run build
```

## Production Readiness Checklist
- [x] Server-side `GEMINI_API_KEY` isolation (never exposed to browser bundle).
- [x] Multi-tenant `tenant_id` partitioning & RBAC role checks on every route.
- [x] Deterministic `Decimal.js` BOQ costing & XLSX/CSV/DOCX exports.
- [x] Honest billing gate (`PENDING_GATEWAY_CONFIG` when gateway credentials absent).
- [ ] Configure `SESSION_SECRET` & `STRIPE_SECRET_KEY` / SSLCommerz credentials for live production billing.
- [ ] Attach external object storage (GCS/S3) + ClamAV scanning for archival binary PDFs in multi-instance Cloud Run scaling.
