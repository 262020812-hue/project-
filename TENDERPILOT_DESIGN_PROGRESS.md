# TENDERPILOT AI — Enterprise UI/UX Transformation & Design Progress

## 1. Executive Summary
TenderPilot AI has been upgraded from an initial functional MVP into a unified enterprise SaaS product tailored to Bangladesh's public procurement ecosystem (BPPA e-GP and PPR-2025), while preserving every server API, authentication flow, SQLite data model, Gemini AI extraction pipeline, `Decimal.js` calculation engine, compliance matcher, and DOCX/XLSX/CSV/MD/Print export capability.

---

## 2. Pages Audited (Phase 1)
All 15+ routes, views, and authentication states were audited prior to redesign:
1. `LandingPage` (`/src/components/LandingPage.tsx`)
2. `AuthScreen` & `OnboardingScreen` (`/src/components/AuthOnboarding.tsx`)
3. Application Shell & Navigation (`/src/App.tsx`)
4. `DashboardView` (`/src/components/DashboardView.tsx`)
5. `TendersDiscoveryView` & `TenderDetailView` (`/src/components/TendersView.tsx`)
6. `DocumentAnalysisView` (`/src/components/DocumentAnalysisView.tsx`)
7. `ComplianceView` (`/src/components/ComplianceView.tsx`)
8. `BOQCalculatorView` (`/src/components/BOQCalculatorView.tsx`)
9. `BidWorkspaceView` (`/src/components/BidWorkspaceView.tsx`)
10. `CompanyProfileView` & `DocumentVaultView` (`/src/components/CompanyVaultView.tsx`)
11. `TenderReportView` (`/src/components/TenderReportView.tsx`)
12. `TeamManagementView`, `NotificationsView`, `BillingView`, `AdminAuditView`, `SettingsView` (`/src/components/OperationsViews.tsx`)

### Key Issues Found During Audit & Browser Verification
- Inconsistent raw Tailwind button, input, select, card, and modal styles across screens.
- Missing visual distinction between active/inactive controls, status labels, and loading/empty states.
- `TenderDetailView` failed to sync decision form state (`status`, `score`, `rationale`) when switching active tenders from the top bar switcher.
- Document analysis previously showed flat lists rather than a cohesive **12-area structured procurement intelligence breakdown** with readiness tracking and inline evidence expansion.
- Company Profile experience, personnel, and machinery sections lacked interactive creation modals in the UI despite `PATCH /api/profiles/:id` backend support.
- Round 1 browser verification caught 5 missing `/src/assets/images/*` assets on `LandingPage.tsx`, an inline search bar that compressed too tightly at `768px` tablet width, wrapped `<Select>` placement in `BidWorkspaceView`, and overlapping count logic between `Manual Verification` and `Supported` badges in `ComplianceView`. All were resolved and re-verified in Round 2.

---

## 3. Design System & Shared Components Created
- **Design Tokens & Global Styles (`/src/index.css`)**:
  - Brand Navy (`#0B192C`), Warm Off-White Canvas (`#FAF9F6`), Crisp Hairline Surfaces (`border-[#0B192C]/12`), Accent Orange (`#D95D16`), and Semantic Status Colors (`#15803D`, `#B45309`, `#B91C1C`).
  - Typography: `Plus Jakarta Sans` (display/headings), `DM Sans` (UI/body), `JetBrains Mono` (tabular numerals, e-GP IDs, currency totals), and `Noto Sans Bengali`.
  - Accessible `:focus-visible` outlines (`#D95D16`), `tabular-nums`, `prefers-reduced-motion` guard, and `@media print` controls.
- **Shared Component Primitives (`/src/components/ui/`)**:
  - `Button.tsx` (`primary`, `accent`, `secondary`, `ghost`, `danger`, `success`; sizes `xs/sm/md/lg`; loading spinner; `whitespace-nowrap`).
  - `FormControls.tsx` (`Field`, `Input`, `Select`, `Textarea` with labels, validation error text, hints, compact mode, mono mode, and icon slots).
  - `Surface.tsx` (`Card`, `PageHeader`, `SectionHeader`, `MetricCard`, `StatusLabel`, `AlertBanner`, `EmptyState`, `Skeleton`, `ProgressBar`).
  - `Overlay.tsx` (`Modal`, `Drawer`, `Tabs` with `Escape` key dismissal and ARIA dialog roles).
  - `Toast.tsx` (`ToastProvider`, `useToast` non-blocking feedback notifications).
  - `DataTable.tsx` (sortable table component with directional sort indicators and empty state handling).
- **Pure Intelligence Module (`/src/core/analysisIntelligence.ts`)**:
  - Deterministic grouping of tender metadata, BOQ summary, and extracted clauses into **12 procurement intelligence areas** (Overview, Eligibility, Technical, Financial, Experience, Mandatory Docs, Bid Security, Performance Security, Deadlines, Submission, Evaluation, BOQ & Financial) with explicit `"Not found in document"` indicators and checklist readiness computation.

---

## 4. Pages & Workflows Redesigned
- **Application Shell (`/src/App.tsx`)**: Collapsible desktop sidebar (`w-64` / `w-[68px]`) grouped into 4 operational sections, live AI credit usage bar, responsive mobile drawer, breadcrumbs, Global Quick Search (`Ctrl+K` / `Cmd+K`), Active Tender Switcher, Multi-Org Switcher, EN/BN Language Toggle, Notifications Popover, and User Account Menu.
- **Landing Page (`/src/components/LandingPage.tsx`)**: Interactive 3-tab Product Workspace Preview (`12-Area Document Analysis`, `Compliance Vault Matrix`, `Decimal.js BOQ Engine`), 4-stage bid workflow, 3 trust & governance cards, competitive positioning table, SaaS tier hypothesis cards, interactive FAQ accordion, and 5 freshly generated & bundled architectural/persona visual assets (`/src/assets/images/*`).
- **Auth & Onboarding (`/src/components/AuthOnboarding.tsx`)**: Unified login, registration, one-click demo launch, and workspace preference setup.
- **Dashboard (`/src/components/DashboardView.tsx`)**: Executive `PageHeader`, 4 `MetricCard`s, Recharts Pipeline Stage Breakdown bar chart, deadline alerts, recent analyzed files, recent tenant audit events, and vault expiry guard.
- **Document Analysis (`/src/components/DocumentAnalysisView.tsx`)**: Preserved drag-and-drop zone (`data-testid="tender-upload-dropzone"`), 15 MB client/server validation, live XHR progress bar, file deletion, and Gemini extraction; added Checklist Readiness progress bar, 12-area filter strip, search/status filters, expandable verbatim evidence excerpts, BOQ navigation deep-link, and toggleable sticky Source Page Inspector.
- **Compliance Matrix (`/src/components/ComplianceView.tsx`)**: Mutually exclusive KPI breakdown (`Supported`, `Missing / Expiring`, `Manual Verification`, `Not Found`), filter `Tabs`, search, secondary `"Legal Sign-off Advised"` tags, and slide-over Human Review / Override `Drawer`.
- **BOQ Financial Engine (`/src/components/BOQCalculatorView.tsx`)**: `MetricCard` KPI strip, transparent Decimal.js VAT/AIT/overhead formula card, Recharts Cost Structure chart, inline editable spreadsheet table (`min={0}`), Scenario Sensitivity table, and CSV/XLSX import & export.
- **Bid Preparation Studio (`/src/components/BidWorkspaceView.tsx`)**: Sticky Proposal Outline Navigator + Grounding Profile Snapshot on left, focus/show-all section editor on right, Version History `Drawer` with snapshot restore, and DOCX/Print exports.
- **Company Profiles & Document Vault (`/src/components/CompanyVaultView.tsx`)**: 5-tab Company Profile workspace (`Identity & Statutory`, `Financial Capacity`, `Experience`, `Key Personnel`, `Machinery & Equipment`) with full creation modals (`New Profile`, `Add Project`, `Add Personnel`, `Add Equipment`); sortable `DataTable` Document Vault with category/expiry filter tabs, upload modal with progress bar, verification toggles, and authorized downloads.
- **Discovery, Detail, Report & Operations (`/src/components/TendersView.tsx`, `/src/components/TenderReportView.tsx`, `/src/components/OperationsViews.tsx`)**: Modal tender registration, sortable discovery pipeline, tender-switch state sync fix in `TenderDetailView`, structured 7-section printable/exportable `TenderReportView`, and unified `TeamManagementView`, `NotificationsView`, `BillingView` (honest invoice/pilot mode), `AdminAuditView`, and `SettingsView`.

---

## 5. Final Verification & QA Executed (Post-Edit Verified)
- **Unit & Integration Tests (`npx --yes tsx --test tests/*.test.ts`)**: **12 / 12 passed (0 fail)** — covers multi-tenant isolation, RBAC masking, scrypt + HMAC security primitives, password reset token lifecycle & replay rejection, 100-tender / 10,000-doc scale benchmark, `Decimal.js` BOQ math & clamping, compliance gap/expiry/ambiguity detection, file upload validation, prompt injection sanitizer, XLSX parsing, 12-area analysis intelligence, and document search/excerpt highlighter (`src/core/documentHighlight.ts`).
- **TypeScript Static Typecheck (`npm run lint` / `tsc --noEmit`)**: **Passed with 0 errors**.
- **Production Bundle (`npm run build`)**: **Succeeded**.
- **Headless Chromium Visual & Functional QA (`playwright-cli`)**:
  - **Round 1 Audit**: Captured desktop (`1440x900`) and mobile (`390x844`, `360x800`) across Landing, Password Recovery, Dashboard, Split-View Document Analysis, Compliance Matrix, BOQ Calculator, and Bid Preparation. Identified sparse page number mismatch (`Pg 22/4` on non-contiguous `samplePages [1, 14, 16, 22]`), Recharts mount animation zero-height bars inside `ViewTransitionShell`, and tight tracking on small `.font-display` labels.
  - **Round 2 Re-Verification**: Confirmed Recharts pipeline bars render visibly at full height, sparse document pages display cleanly (`Pg 22 (4/4)` / `Pg 16 (3/4)`), in-document search highlights `<mark>`, and mobile Landing (`390x844`) renders the procedural Three.js 3D tender folio with zero overflow. Caught a `360x800` header `<select>` overlap against the `বাংলা` toggle and duplicate native search clear button.
  - **Round 3 Final Verification**: Confirmed `360x800` header alignment (`selectRight: 213 <= langLeft: 221`, `overflowX: false`), single clear control inside document search, and `0` browser console errors across all checks.

---

## 6. Key Additions Delivered in Final Polish Pass
- **Procedural Three.js Hero (`src/components/visuals/HeroTender3DScene.tsx`) & Subtle SVG Geometry (`src/components/visuals/FffuelSvgPatterns.tsx`)**: Layered tender folio with brushed aluminum binding, procedural CanvasTexture typography, orange spline telemetry ribbon, RoomEnvironment PMREM lighting, software-WebGL (`isSoftwareGl`) safe on-demand rendering, `dispose()` cleanup, and graceful image fallback.
- **Strict 3-Zone Landing Header & Unboxed Status System (`src/components/LandingPage.tsx`, `src/components/ui/Surface.tsx`)**: Single Zone-3 primary CTA (`Open Workspace`), utility language toggle relocated to hero/footer, `StatusLabel` refactored to dot + uppercase label without pill borders, and Framer Motion (`MotionConfig reducedMotion="user"`, `FadeReveal`, `StaggerGroup`, `ExpandCollapse`) wrappers.
- **Honest Password Recovery Flow (`server.ts`, `server/db.ts`, `src/components/AuthOnboarding.tsx`)**: Rate-limited `/api/auth/forgot-password` & `/api/auth/reset-password` backed by SHA-256 single-use expiring tokens in `password_resets`, returning explicit local-development notice when SMTP is unconfigured.
- **Split-View Document Analysis Workstation (`src/components/DocumentAnalysisView.tsx`, `src/core/documentHighlight.ts`)**: Sticky left document preview with sparse-page navigation, `75%–150%` zoom, in-document search with prev/next match cycling & cross-page jumper, synced citation highlights, and semantic verification labels (`Found & Verified`, `Needs Manual Review`, `Not Found`).

---

## 7. Known Limitations & Next Steps
- Payment gateway credentials (`SSLCommerz` / `Stripe`) and `SMTP_HOST` email relay are intentionally not bundled; billing operates transparently in Invoice / Pilot Request mode (`PENDING_GATEWAY_CONFIG`), and password reset issues short-lived recovery tokens visibly in local development until SMTP is configured.
- Local development uses SQLite (`data/tenderpilot.db`) and HMAC-signed HttpOnly cookies; production deployment requires persistent volume or external database storage plus dedicated `SESSION_SECRET` and `GEMINI_API_KEY`.

