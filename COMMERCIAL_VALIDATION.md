# TENDERPILOT AI — Commercial Validation Toolkit

**Status:** Validation Framework Prepared (Zero fabricated customer claims; zero fake pilot results)

---

## 1. Customer Discovery & 20-Customer Interview Plan

### Target Cohort Breakdown (20 Interviews)
1. **8 Civil & Infrastructure Contractors** (LGED / RHD / PWD / BWDB Class-A & Class-B contractors in Dhaka, Chattogram, Rajshahi, Sylhet).
2. **6 Equipment, Electrical & IT Suppliers** (Bidding on BPDB, REB, DGHS, university, and bank tenders).
3. **4 Engineering & Procurement Consultancy Firms** (Managing multi-client e-GP submissions and JVCA bids).
4. **2 Tendering Entity / Procurement Officers** (Evaluating bidder responsiveness defects under PPR-2025).

### Structured Customer Interview Questionnaire
1. *Current Workflow:* Walk me through the last e-GP tender your team bid on—from discovery to final digital token submission. How many hours did each step take?
2. *Discovery & Filtering:* Which portals or newspapers do you pay for today (e.g., BDTender, TenderBD, direct e-GP), and what percentage of alerts turn out irrelevant?
3. *Disqualification Pain:* In the last 12 months, have you or a peer been declared non-responsive during technical evaluation? What exact clause or missing document caused it (e.g., BG validity margin, e-TIN/VAT mismatch, turnover calculation)?
4. *BOQ Costing:* How do you build your item-wise cost sheet and compare against official Schedules of Rates (SoR) and supplier quotes? Where do spreadsheet mistakes happen?
5. *Compliance Vault:* How do you track expiry dates for Trade Licenses, ISO certificates, solvency certificates, and completion certificates across directors/partners?
6. *Bilingual Needs:* What ratio of your tender documents and completion certificates arrive in Bangla vs. English vs. scanned PDFs?
7. *Trust & AI Boundaries:* Under what conditions would you trust an AI tool to extract TDS requirements? (Probe: page citations, side-by-side PDF viewer, human sign-off).
8. *Willingness-to-Pay (Van Westendorp Price Sensitivity):*
   - At what monthly price (in BDT) would TenderPilot AI feel **too cheap** to trust with confidential BOQ/financial data?
   - At what price would it feel like a **bargain**?
   - At what price would it feel **expensive, yet worth considering**?
   - At what price would it be **too expensive**?

---

## 2. 5-Business Design Partner Pilot Program

### Selection Criteria
- Active e-GP bidder submitting $\ge 3$ tenders per month.
- Willingness to assign 1 Bid Coordinator + 1 Estimator for weekly 20-minute feedback sessions over 6 weeks.
- Agreement on NDA & tenant data isolation terms.

### Pilot Onboarding Workflow (6-Week Cadence)
1. **Week 1 (Vault Setup):** Import 1–3 company profiles, upload statutory licenses (Trade License, TIN, VAT/BIN, audited financials, 5 recent completion certificates), configure expiry reminders.
2. **Week 2 (Shadow Bid #1):** Upload a live 50–150 page e-TD PDF; verify extracted TDS rules, security margins, and BOQ items side-by-side against human reading.
3. **Week 3–4 (Costing & Compliance Matrix):** Run compliance gap check and Decimal.js BOQ scenario comparison; export Excel/CSV and DOCX technical draft.
4. **Week 5–6 (Retention & Value Audit):** Measure time saved per bid, critical gaps caught before submission, and collect Van Westendorp pricing commitment.

---

## 3. Pricing Experiment & Metrics Framework

### Hypotheses to Test
- **Experiment A (Tiered BDT SaaS vs. Per-Tender Pack):** Compare ৳7,500/mo Professional subscription against a pay-per-tender pack (৳1,500/tender) for seasonal contractors.
- **Experiment B (Consultancy Multi-Profile Seat):** Test ৳18,000/mo Business plan with 15 company profiles for procurement consultants.

### Core Product & Retention Metrics (Tracked Real-Time via `audit_logs` & `ai_usage_logs`)
- **Activation Rate:** % of new workspaces completing Company Profile + first AI Tender Analysis within 48 hours.
- **Time-to-Compliance-Matrix:** Median seconds from file upload to verified compliance matrix.
- **Citation Verification Ratio:** % of AI-extracted requirements marked `VERIFIED` vs. `REJECTED` by human reviewers (accuracy feedback loop).
- **W4 / W8 Retention:** % of pilot businesses analyzing $\ge 2$ tenders in Week 4 and Week 8.
- **NPS & Willingness-to-Pay Conversion:** Post-bid survey embedded in the TenderPilot AI Feedback panel.
