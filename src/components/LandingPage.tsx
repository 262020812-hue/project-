import React, { Suspense, lazy, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  FileSearch,
  Globe,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import type { LanguageCode } from '../types/domain';
import {
  ExpandCollapse,
  FadeReveal,
  StaggerGroup,
  StaggerItem,
  StatusLabel,
} from './ui';
import {
  ArchitecturalGridPattern,
  BlueprintCornerAccent,
  TopographicDivider,
} from './visuals/FffuelSvgPatterns';
import heroInfrastructureImg from '../assets/images/hero_dhaka_infrastructure_1796209274733.jpg';
import docAnalysisDeskImg from '../assets/images/doc_analysis_desk_1796209274960.jpg';
import civilEngineeringSiteImg from '../assets/images/civil_engineering_site_1796209275168.jpg';
import avatarBidDirectorImg from '../assets/images/avatar_bid_director_1796209274158.jpg';
import avatarProcurementLeadImg from '../assets/images/avatar_procurement_lead_1796209274110.jpg';

const HeroTender3DScene = lazy(() =>
  import('./visuals/HeroTender3DScene').then((m) => ({ default: m.HeroTender3DScene }))
);

interface LandingPageProps {
  language: LanguageCode;
  onToggleLanguage: () => void;
  onLaunchDemo: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  demoLoading: boolean;
}

const PREVIEW_TABS = [
  {
    id: 'analysis',
    label: '12-Area Document Analysis',
    eyebrow: 'Sample Extraction · e-GP/LGED-1042',
    title: 'Citation-grounded eligibility, security, and deadline breakdown',
    rows: [
      {
        area: 'Financial Turnover',
        detail: 'Minimum average annual construction turnover of BDT 12.0 Cr over best 3 of 5 years.',
        source: 'ITT-TDS_Section2.pdf · Page 4',
        status: 'Found & Verified',
        tone: 'success' as const,
      },
      {
        area: 'Bid Security Validity',
        detail: 'Pay Order / Bank Guarantee of BDT 22,50,000 valid 28 days beyond bid validity.',
        source: 'ITT-TDS_Section2.pdf · Page 7',
        status: 'Needs Manual Review',
        tone: 'warning' as const,
      },
      {
        area: 'Technical Personnel',
        detail: 'Project Manager (B.Sc. Civil, 10+ yrs RHD/LGED highway works experience).',
        source: 'PCC_Schedule.pdf · Page 14',
        status: 'Found & Verified',
        tone: 'success' as const,
      },
    ],
  },
  {
    id: 'compliance',
    label: 'Compliance Vault Matrix',
    eyebrow: 'Automated Gap Detection',
    title: 'Cross-check statutory certificates against tender clauses',
    rows: [
      {
        area: 'Updated Trade License (2025–26)',
        detail: 'Matched DNCC Trade License #TRAD/DNCC/041928 — valid through June 2026.',
        source: 'Vault: DNCC_Trade_2026.pdf',
        status: 'Supported by Evidence',
        tone: 'success' as const,
      },
      {
        area: 'Liquid Assets / Credit Line',
        detail: 'Profile declares BDT 3.2 Cr liquid assets + BDT 2.0 Cr bank credit line.',
        source: 'Requirement: BDT 4.5 Cr',
        status: 'Supported by Evidence',
        tone: 'success' as const,
      },
      {
        area: 'Specific Bridge Completion Cert.',
        detail:
          'Certificate #LGED-2023-89 expiry & similar-nature scope flagged for legal review.',
        source: 'Human Verification Gate',
        status: 'Requires Human Review',
        tone: 'warning' as const,
      },
    ],
  },
  {
    id: 'boq',
    label: 'Decimal.js BOQ Engine',
    eyebrow: 'Zero Float Drift · VAT & AIT Built-In',
    title: 'Exact multi-scenario pricing before submitting to e-GP',
    rows: [
      {
        area: 'Competitive Scenario (6% Markup)',
        detail: 'Direct Cost ৳6,42,10,000 + Overhead/Cont. + 7.5% VAT + 5.0% AIT.',
        source: 'Net Profit: ৳42,18,500',
        status: '৳8,11,42,800',
        tone: 'navy' as const,
      },
      {
        area: 'Baseline Bid Target (10% Markup)',
        detail: 'Recommended baseline margin preserving contingency buffer across 28 line items.',
        source: 'Net Profit: ৳70,30,833',
        status: '৳8,42,04,700',
        tone: 'accent' as const,
      },
      {
        area: 'Conservative Margin (14% Markup)',
        detail: 'High-risk escalation hedge for volatile bitumen & reinforcement steel schedules.',
        source: 'Net Profit: ৳98,43,167',
        status: '৳8,72,66,600',
        tone: 'navy' as const,
      },
    ],
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: UploadCloud,
    title: 'Upload Tender Package',
    description:
      'Drop e-TD PDFs (including scanned pages with OCR fallback), DOCX instructions, or Excel/CSV BOQ schedules.',
  },
  {
    step: '02',
    icon: FileSearch,
    title: 'Inspect 12 Structured Areas',
    description:
      'Gemini extracts eligibility, technical, financial, security, and deadline rules with exact source filenames and page citations.',
  },
  {
    step: '03',
    icon: ShieldCheck,
    title: 'Run Compliance Vault Match',
    description:
      'Detect missing Trade Licenses, expiring bank solvency certificates, and ambiguous clauses flagged for human sign-off.',
  },
  {
    step: '04',
    icon: Calculator,
    title: 'Price BOQ & Export Bid',
    description:
      'Calculate exact Decimal.js VAT/AIT totals, draft grounded technical sections from company evidence, and export DOCX/XLSX.',
  },
];

const FAQS = [
  {
    q: 'Does TenderPilot AI submit bids automatically to the Bangladesh e-GP portal?',
    a: 'No. TenderPilot AI respects BPPA e-GP terms of service and enforces mandatory human governance. It prepares verified checklists, Decimal.js cost schedules, and Word/Excel/PDF bid packages for your authorized team to review and submit manually.',
  },
  {
    q: 'How does TenderPilot prevent AI hallucinations on eligibility numbers or past experience?',
    a: 'Every extracted requirement stores its source filename, page number, and verbatim quote—plus explicit "Not found in document" indicators when data is absent. AI proposal drafts only reference verified company profile and vault document IDs.',
  },
  {
    q: 'Can we upload scanned PDFs or multi-sheet Excel BOQ workbooks?',
    a: 'Yes. PDFs up to 15 MB are parsed page-by-page with multimodal OCR fallback for scanned annexures, and Excel (.xlsx/.xls) or CSV schedules can be uploaded directly into both Document Analysis and the BOQ Costing Engine.',
  },
  {
    q: 'How are sensitive statutory documents and company financial data protected?',
    a: 'All workspaces are strictly tenant-isolated with role-based access control (RBAC). Sensitive records such as Bank Solvency certificates and Audit Reports are automatically masked for Estimator and Viewer roles and logged in an immutable audit trail.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  language,
  onToggleLanguage,
  onLaunchDemo,
  onOpenAuth,
  demoLoading,
}) => {
  const t = TRANSLATIONS[language];
  const [previewTab, setPreviewTab] = useState<'analysis' | 'compliance' | 'boq'>('analysis');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const activePreview = PREVIEW_TABS.find((p) => p.id === previewTab) ?? PREVIEW_TABS[0];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0B192C]">
      {/* Strict 3-Zone Top Bar Contract: Logo Left · Flat Nav Center · Single Action CTA Right */}
      <header className="border-b border-[#0B192C]/10 bg-[#FAF9F6]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0"
          >
            {t.brand}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#0B192C]/75">
            <a
              href="#capabilities"
              className="hover:text-[#0B192C] transition-colors whitespace-nowrap shrink-0"
            >
              {t.navCapabilities}
            </a>
            <a
              href="#workflow"
              className="hover:text-[#0B192C] transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#ppr2025"
              className="hover:text-[#0B192C] transition-colors whitespace-nowrap shrink-0"
            >
              {t.navPpr}
            </a>
            <a
              href="#pricing"
              className="hover:text-[#0B192C] transition-colors whitespace-nowrap shrink-0"
            >
              {t.navPricing}
            </a>
            <a
              href="#faq"
              className="hover:text-[#0B192C] transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#13263E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.openWorkspace}
          </button>
        </div>
      </header>

      {/* Hero Split with Three.js Procedural 3D Tender Folio Architecture */}
      <section
        id="top"
        className="bg-[#0B192C] text-[#FAF9F6] border-b border-[#0B192C] relative overflow-hidden"
      >
        <div className="absolute inset-0 pointer-events-none">
          <ArchitecturalGridPattern tone="dark" />
        </div>

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <p className="text-xs font-mono font-medium tracking-wide text-[#FDBA74]">
                BPPA e-GP · PPR-2025 Compliance · Contractor SaaS
              </p>
              <button
                type="button"
                onClick={onToggleLanguage}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#FAF9F6]/80 hover:text-white border border-white/15 rounded-md transition-colors whitespace-nowrap cursor-pointer bg-[#13263E]"
                aria-label="Switch language"
              >
                <Globe className="w-3 h-3 text-[#FDBA74]" />
                <span>{t.langToggle}</span>
              </button>
            </div>

            <h1
              className="font-display font-bold tracking-tight text-[#FAF9F6] leading-[1.08] mb-5"
              style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.3rem)', textWrap: 'balance' }}
            >
              {t.heroHeadline}
            </h1>
            <p className="text-base lg:text-lg text-[#FAF9F6]/80 leading-relaxed max-w-xl mb-8">
              {t.heroSubhead}
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onLaunchDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#D95D16] hover:bg-[#c25010] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <span>{demoLoading ? 'Opening Demo Workspace...' : t.heroCtaPrimary}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-6 py-3.5 border border-[#FAF9F6]/25 hover:border-[#FAF9F6]/55 text-[#FAF9F6] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.heroCtaSecondary}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-white/15 bg-[#081220] flex flex-col">
              <div className="h-[340px] sm:h-[390px] relative bg-[#081220]">
                <Suspense
                  fallback={
                    <img
                      src={heroInfrastructureImg}
                      alt="Bangladesh infrastructure engineering expressway and bridge project"
                      className="w-full h-full object-cover"
                    />
                  }
                >
                  <HeroTender3DScene className="h-full" />
                </Suspense>
              </div>
              <div className="bg-[#13263E] border-t border-white/10 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-mono text-[#FDBA74]">
                  e-GP · LGED · RHD · PWD · BWDB · BPDB
                </p>
                <p className="text-xs text-[#FAF9F6]/75">
                  3D Tender Folio · Compliance Vault · Decimal.js BOQ
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Verifiable Ecosystem Context Strip */}
        <div className="relative z-10 border-t border-white/10 bg-[#081220]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">~1,600</p>
              <p className="text-xs text-[#FAF9F6]/65 mt-1">
                Public procuring agencies operating in Bangladesh (BPPA)
              </p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">Sept 28, 2025</p>
              <p className="text-xs text-[#FAF9F6]/65 mt-1">
                Public Procurement Rules 2025 (PPR-2025) effective date
              </p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">Page + Excerpt</p>
              <p className="text-xs text-[#FAF9F6]/65 mt-1">
                Every AI-extracted TDS rule tied to source filename & page
              </p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">Decimal.js</p>
              <p className="text-xs text-[#FAF9F6]/65 mt-1">
                Deterministic BOQ costing with transparent VAT/AIT formulas
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Product Interface Preview */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <FadeReveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#D95D16] mb-2">
                Interactive Workspace Preview
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C]">
                Inspect how TenderPilot structures dense e-TD specifications.
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Product workspace preview modules"
              className="inline-flex flex-wrap gap-1 p-1 bg-[#0B192C]/6 border border-[#0B192C]/10 rounded-lg"
            >
              {PREVIEW_TABS.map((tab) => {
                const active = previewTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPreviewTab(tab.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#0B192C] text-white'
                        : 'text-[#0B192C]/70 hover:text-[#0B192C] hover:bg-white/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#0B192C]/12 rounded-xl overflow-hidden shadow-[0_8px_30px_rgba(11,25,44,0.06)] relative">
            <BlueprintCornerAccent className="absolute top-12 right-3 opacity-50" />
            <div className="bg-[#0B192C] text-white px-5 py-3 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-[#FDBA74] shrink-0" />
                <span className="font-mono text-white/80 truncate">{activePreview.eyebrow}</span>
              </div>
              <button
                type="button"
                onClick={onLaunchDemo}
                className="text-xs font-semibold text-[#FDBA74] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Live Sandbox</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <h3 className="font-display text-lg font-bold text-[#0B192C]">
                {activePreview.title}
              </h3>
              <div className="divide-y divide-[#0B192C]/10 border border-[#0B192C]/10 rounded-xl overflow-hidden">
                {activePreview.rows.map((row) => (
                  <div
                    key={row.area}
                    className="p-4 bg-[#FAF9F6]/60 hover:bg-[#FAF9F6] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-[#0B192C]">{row.area}</p>
                      <p className="text-xs text-[#0B192C]/70 leading-relaxed">{row.detail}</p>
                    </div>
                    <div className="sm:text-right shrink-0 space-y-0.5">
                      <StatusLabel tone={row.tone} className="font-mono tabular-nums">
                        {row.status}
                      </StatusLabel>
                      <p className="text-[11px] font-mono text-[#0B192C]/55">{row.source}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </FadeReveal>
      </section>

      <TopographicDivider />

      {/* Capabilities Asymmetric Grid */}
      <section id="capabilities" className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16">
        <FadeReveal className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#D95D16] mb-2">Core Platform Capabilities</p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B192C]">
            Built to eliminate technical disqualifications and spreadsheet costing errors.
          </h2>
        </FadeReveal>

        <StaggerGroup className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <StaggerItem className="lg:col-span-2">
            <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-2 hover:border-[#0B192C]/25 transition-colors">
              <div className="p-7 flex flex-col justify-between">
                <div>
                  <FileSearch className="w-5 h-5 text-[#D95D16] mb-4" />
                  <h3 className="font-display text-xl font-bold text-[#0B192C] mb-3">
                    01. Citation-Grounded e-TD Extraction
                  </h3>
                  <p className="text-sm text-[#0B192C]/75 leading-relaxed">
                    Upload PDF, DOCX, XLSX, or CSV tender packages. TenderPilot extracts eligibility
                    criteria, Bank Guarantee validity margins, financial thresholds, and BOQ items
                    side-by-side with exact page numbers and verbatim quotes.
                  </p>
                </div>
                <p className="text-xs font-mono text-[#0B192C]/55 mt-6">
                  12 intelligence areas · Source page · Human verification
                </p>
              </div>
              <div className="min-h-[240px] bg-[#13263E]">
                <img
                  src={docAnalysisDeskImg}
                  alt="Tender specification binders and digital drafting workspace"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </StaggerItem>

          <StaggerItem>
            <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl p-7 flex flex-col justify-between hover:border-[#0B192C]/25 transition-colors">
              <div>
                <ShieldCheck className="w-5 h-5 text-[#D95D16] mb-4" />
                <h3 className="font-display text-xl font-bold text-[#0B192C] mb-3">
                  02. Compliance Vault & Expiry Guard
                </h3>
                <p className="text-sm text-[#0B192C]/75 leading-relaxed">
                  Store Trade Licenses, e-TIN, VAT/BIN, audited financials, Bank Solvency letters,
                  and RHD/LGED completion certificates. Automatically detect missing documents,
                  expiring dates, and ambiguous clauses flagged for human legal review.
                </p>
              </div>
              <p className="text-xs font-mono text-[#0B192C]/55 mt-6">
                Multi-company profiles · RBAC masking · Audit trail
              </p>
            </div>
          </StaggerItem>

          <StaggerItem>
            <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl p-7 flex flex-col justify-between hover:border-[#0B192C]/25 transition-colors">
              <div>
                <Calculator className="w-5 h-5 text-[#D95D16] mb-4" />
                <h3 className="font-display text-xl font-bold text-[#0B192C] mb-3">
                  03. Deterministic BOQ Financial Engine
                </h3>
                <p className="text-sm text-[#0B192C]/75 leading-relaxed">
                  Model material, labour, equipment, transport, overhead, contingency, VAT, and AIT
                  with exact decimal arithmetic. Compare Competitive, Baseline, and Conservative
                  margin scenarios and export directly to Excel or CSV.
                </p>
              </div>
              <p className="text-xs font-mono text-[#0B192C]/55 mt-6">
                Zero LLM arithmetic · Decimal.js · XLSX / CSV export
              </p>
            </div>
          </StaggerItem>

          <StaggerItem className="lg:col-span-2">
            <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-2 hover:border-[#0B192C]/25 transition-colors">
              <div className="min-h-[240px] bg-[#13263E]">
                <img
                  src={civilEngineeringSiteImg}
                  alt="Civil engineering construction site team reviewing blueprints"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 flex flex-col justify-between">
                <div>
                  <CheckCircle2 className="w-5 h-5 text-[#D95D16] mb-4" />
                  <h3 className="font-display text-xl font-bold text-[#0B192C] mb-3">
                    04. Human-Reviewed Bid Assembly
                  </h3>
                  <p className="text-sm text-[#0B192C]/75 leading-relaxed">
                    Generate technical methodology and compliance cover drafts strictly from verified
                    company records—never inventing past projects or staff CVs. Track version history,
                    assign team reviews, and export Word (.docx) packages.
                  </p>
                </div>
                <p className="text-xs font-mono text-[#0B192C]/55 mt-6">
                  Version snapshots · Mandatory sign-off · DOCX export
                </p>
              </div>
            </div>
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* How TenderPilot Works */}
      <section id="workflow" className="border-t border-[#0B192C]/10 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 lg:py-20">
          <FadeReveal className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#D95D16] mb-2">End-to-End Bid Workflow</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B192C]">
              From raw e-TD specification to audit-ready bid package in four structured stages.
            </h2>
          </FadeReveal>

          <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.step}>
                  <div className="h-full rounded-xl border border-[#0B192C]/12 bg-[#FAF9F6] p-6 flex flex-col justify-between hover:border-[#0B192C]/25 transition-colors">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-mono text-xs font-bold text-[#D95D16]">
                          STEP {item.step}
                        </span>
                        <Icon className="w-4 h-4 text-[#0B192C]/65" />
                      </div>
                      <h3 className="font-display text-base font-bold text-[#0B192C] mb-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#0B192C]/70 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        </div>
      </section>

      {/* Trust, Governance & Competitive Matrix */}
      <section id="ppr2025" className="border-y border-[#0B192C]/10 bg-[#FAF9F6]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-12">
          <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <StaggerItem>
              <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl p-6 space-y-2">
                <Lock className="w-5 h-5 text-[#D95D16]" />
                <h3 className="font-display text-base font-bold text-[#0B192C]">
                  Multi-Tenant RBAC & Document Masking
                </h3>
                <p className="text-xs text-[#0B192C]/70 leading-relaxed">
                  Restrict sensitive solvency letters and audit reports from Estimator or Viewer roles
                  automatically with server-side tenant isolation.
                </p>
              </div>
            </StaggerItem>
            <StaggerItem>
              <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl p-6 space-y-2">
                <FileCheck2 className="w-5 h-5 text-[#D95D16]" />
                <h3 className="font-display text-base font-bold text-[#0B192C]">
                  Untrusted Document Prompt Defense
                </h3>
                <p className="text-xs text-[#0B192C]/70 leading-relaxed">
                  Uploaded tender documents are sanitized before LLM analysis and strictly
                  grounded—missing fields display “Not found in document” rather than guessing.
                </p>
              </div>
            </StaggerItem>
            <StaggerItem>
              <div className="h-full bg-white border border-[#0B192C]/12 rounded-xl p-6 space-y-2">
                <Layers className="w-5 h-5 text-[#D95D16]" />
                <h3 className="font-display text-base font-bold text-[#0B192C]">
                  Immutable Audit & Version Ledger
                </h3>
                <p className="text-xs text-[#0B192C]/70 leading-relaxed">
                  Every file upload, compliance override, proposal edit, and human approval sign-off
                  is timestamped in your organization’s audit log.
                </p>
              </div>
            </StaggerItem>
          </StaggerGroup>

          <FadeReveal>
            <div className="max-w-2xl mb-8">
              <p className="text-xs font-semibold text-[#D95D16] mb-2">Competitive Positioning</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B192C]">
                Bridging local alert portals and global enterprise bid suites.
              </h2>
            </div>

            <div className="overflow-x-auto bg-white border border-[#0B192C]/12 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#0B192C] text-white">
                    <th className="py-3.5 px-5 font-semibold">Capability</th>
                    <th className="py-3.5 px-5 font-semibold">
                      Local Alert Portals (e.g. BDTender)
                    </th>
                    <th className="py-3.5 px-5 font-semibold">Western Enterprise Suites</th>
                    <th className="py-3.5 px-5 font-semibold text-[#FDBA74]">TenderPilot AI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B192C]/10">
                  <tr>
                    <td className="py-3.5 px-5 font-medium">
                      e-TD PDF / DOCX Requirement Extraction with Page Citations
                    </td>
                    <td className="py-3.5 px-5 text-[#0B192C]/65">Not supported (alerts only)</td>
                    <td className="py-3.5 px-5 text-[#0B192C]/65">General RFP Q&A focus</td>
                    <td className="py-3.5 px-5 font-medium text-[#15803D]">
                      Included (filename, page, excerpt)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium">
                      PPR-2025 Statutory Vault (Trade License, e-TIN, VAT/BIN, BG Margin)
                    </td>
                    <td className="py-3.5 px-5 text-[#0B192C]/65">Not supported</td>
                    <td className="py-3.5 px-5 text-[#0B192C]/65">
                      Not localized for Bangladesh
                    </td>
                    <td className="py-3.5 px-5 font-medium text-[#15803D]">
                      Included + expiry alerts
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium">
                      Deterministic BOQ Costing & Scenario Margin Calculator
                    </td>
                    <td className="py-3.5 px-5 text-[#0B192C]/65">Not supported</td>
                    <td className="py-3.5 px-5 text-[#0B192C]/65">Limited or separate module</td>
                    <td className="py-3.5 px-5 font-medium text-[#15803D]">
                      Decimal.js + CSV/XLSX export
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium">Commercial Entry Pricing</td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#0B192C]/75">
                      ৳1,050/mo – ৳9,999/yr
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#0B192C]/75">
                      ~$15,000 – $30,000+/yr
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums font-semibold text-[#0B192C]">
                      ৳0 – ৳18,000/mo (Pilot Hypothesis)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </FadeReveal>
        </div>
      </section>

      {/* Commercial Pricing Hypothesis */}
      <section id="pricing" className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <FadeReveal className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#D95D16] mb-2">Proposed SaaS Plans</p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B192C]">
            Transparent workspace tiers for SMEs, active contractors, and consultancies.
          </h2>
          <p className="text-sm text-[#0B192C]/70 mt-2">
            Commercial pricing tiers represent initial market hypotheses undergoing pilot validation.
            No automated card billing occurs without configured payment credentials.
          </p>
        </FadeReveal>

        <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {[
            { name: 'FREE', audience: 'Evaluation', price: '৳0', limits: '1 profile · 2 seats · 10 AI credits' },
            { name: 'STARTER', audience: 'Emerging SMEs', price: '৳2,500/mo', limits: '1 profile · 3 seats · 40 AI credits' },
            { name: 'PROFESSIONAL', audience: 'Active Contractors', price: '৳7,500/mo', limits: '3 profiles · 8 seats · 150 AI credits', featured: true },
            { name: 'BUSINESS', audience: 'Consultancies & JV', price: '৳18,000/mo', limits: '15 profiles · 20 seats · 500 AI credits' },
            { name: 'ENTERPRISE', audience: 'Conglomerates', price: 'Custom', limits: '100+ profiles · Dedicated quota' },
          ].map((plan) => (
            <StaggerItem key={plan.name}>
              <div
                className={`h-full rounded-xl p-6 border flex flex-col justify-between transition-colors ${
                  plan.featured
                    ? 'bg-[#0B192C] text-white border-[#0B192C] shadow-lg'
                    : 'bg-white text-[#0B192C] border-[#0B192C]/12 hover:border-[#0B192C]/25'
                }`}
              >
                <div>
                  <p
                    className={`text-xs font-semibold ${
                      plan.featured ? 'text-[#FDBA74]' : 'text-[#D95D16]'
                    }`}
                  >
                    {plan.name}
                  </p>
                  <p className={`text-xs mt-1 ${plan.featured ? 'text-white/70' : 'text-[#0B192C]/65'}`}>
                    For {plan.audience}
                  </p>
                  <p className="font-mono text-2xl font-bold mt-4 tabular-nums">{plan.price}</p>
                  <p
                    className={`text-xs mt-3 leading-relaxed ${
                      plan.featured ? 'text-white/80' : 'text-[#0B192C]/70'
                    }`}
                  >
                    {plan.limits}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className={`mt-6 w-full py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    plan.featured
                      ? 'bg-[#D95D16] hover:bg-[#c25010] text-white'
                      : 'bg-[#0B192C]/5 hover:bg-[#0B192C]/10 text-[#0B192C]'
                  }`}
                >
                  Start Workspace
                </button>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      {/* Pilot & Validation Advisory */}
      <section id="validation" className="border-t border-[#0B192C]/10 bg-white">
        <FadeReveal className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold text-[#D95D16] mb-2">Design Partner Pilot Program</p>
            <h2 className="font-display text-2xl font-bold text-[#0B192C] mb-4">
              Built with strict human-in-the-loop governance for high-stakes tenders.
            </h2>
            <p className="text-sm text-[#0B192C]/75 leading-relaxed mb-6">
              TenderPilot AI never fabricates company credentials or submits bids autonomously. Every
              compliance match surfaces its matched vault document and flags subjective clauses for
              your bid director and legal team.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onLaunchDemo}
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#0B192C] hover:bg-[#13263E] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <span>Inspect Live Reference Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-5 py-3 border border-[#0B192C]/20 hover:bg-[#FAF9F6] text-[#0B192C] text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Create Organization Account
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-[#0B192C]/10 rounded-xl p-4 bg-[#FAF9F6]">
              <img
                src={avatarBidDirectorImg}
                alt="Bid Director Persona"
                className="w-16 h-16 rounded-lg object-cover mb-3"
              />
              <p className="text-sm font-semibold text-[#0B192C]">Bid Directors</p>
              <p className="text-xs text-[#0B192C]/65 mt-1">
                Go/No-Go triage, turnover & BG validity verification.
              </p>
            </div>
            <div className="border border-[#0B192C]/10 rounded-xl p-4 bg-[#FAF9F6]">
              <img
                src={avatarProcurementLeadImg}
                alt="Procurement Compliance Lead Persona"
                className="w-16 h-16 rounded-lg object-cover mb-3"
              />
              <p className="text-sm font-semibold text-[#0B192C]">Compliance & Estimators</p>
              <p className="text-xs text-[#0B192C]/65 mt-1">
                Statutory vault tracking & Decimal.js BOQ costing.
              </p>
            </div>
          </div>
        </FadeReveal>
      </section>

      {/* FAQ Accordion with smooth ExpandCollapse */}
      <section id="faq" className="border-t border-[#0B192C]/10 bg-[#FAF9F6]">
        <FadeReveal className="max-w-[960px] mx-auto px-4 sm:px-6 py-16">
          <div className="mb-8">
            <p className="text-xs font-semibold text-[#D95D16] mb-2">Frequently Asked Questions</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C]">
              Governance, security, and e-GP workflow details
            </h2>
          </div>
          <div className="bg-white border border-[#0B192C]/12 rounded-xl divide-y divide-[#0B192C]/10">
            {FAQS.map((item, idx) => {
              const open = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaqIdx(open ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-[#FAF9F6]/60 transition-colors"
                  >
                    <span className="font-display text-sm font-bold text-[#0B192C]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#0B192C]/60 shrink-0 transition-transform duration-200 ${
                        open ? 'rotate-180 text-[#D95D16]' : ''
                      }`}
                    />
                  </button>
                  <ExpandCollapse open={open}>
                    <div className="px-6 pb-5 text-xs sm:text-sm text-[#0B192C]/75 leading-relaxed">
                      {item.a}
                    </div>
                  </ExpandCollapse>
                </div>
              );
            })}
          </div>
        </FadeReveal>
      </section>

      <footer className="border-t border-[#0B192C]/10 bg-white py-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#0B192C]/65">
          <div>
            <span className="font-display font-bold text-[#0B192C]">TenderPilot AI</span> ·
            Procurement Intelligence & Bid Preparation Platform
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#capabilities" className="hover:text-[#0B192C]">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-[#0B192C]">
              Workflow
            </a>
            <a href="#ppr2025" className="hover:text-[#0B192C]">
              PPR-2025
            </a>
            <a href="#pricing" className="hover:text-[#0B192C]">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#0B192C]">
              FAQ
            </a>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-1 text-[#0B192C]/75 hover:text-[#D95D16] font-medium cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t.langToggle}</span>
            </button>
          </div>
          <span>Compliant with manual e-GP workflow · Human sign-off enforced</span>
        </div>
      </footer>
    </div>
  );
};
