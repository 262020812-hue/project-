import { computeBOQSummary } from '../src/core/boqEngine';
import { evaluateComplianceMatrix } from '../src/core/complianceEngine';
import { hashPassword } from '../src/core/security';
import type {
  BOQAssumptions,
  BOQLineItem,
  CompanyDocument,
  CompanyProfile,
  ExtractedRequirement,
} from '../src/types/domain';
import { db } from './db';

function addDaysIso(daysFromNow: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString();
}

export function ensureSeedData(): void {
  const existing = db.prepare(`SELECT id FROM tenants WHERE id = ?`).get('tenant_padma_demo');
  if (existing) return;

  const now = new Date().toISOString();

  // 1. Primary Evaluation Tenant (Padma Engineering & Supply Consortium)
  db.prepare(
    `INSERT INTO tenants (id, name, slug, plan, ai_credits_limit, ai_credits_used, max_profiles, max_seats, onboarding_completed, preferred_categories, preferred_districts, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'tenant_padma_demo',
    'Padma Engineering & Supply Consortium',
    'padma-engineering',
    'PROFESSIONAL',
    150,
    14,
    3,
    8,
    1,
    JSON.stringify(['WORKS', 'GOODS', 'SERVICES']),
    JSON.stringify(['Dhaka', 'Gazipur', 'Chattogram']),
    now
  );

  // 2. Secondary Isolated Tenant (for strict cross-tenant isolation verification)
  db.prepare(
    `INSERT INTO tenants (id, name, slug, plan, ai_credits_limit, ai_credits_used, max_profiles, max_seats, onboarding_completed, preferred_categories, preferred_districts, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'tenant_bengal_iso',
    'Bengal Grid Technologies Ltd.',
    'bengal-grid',
    'STARTER',
    40,
    2,
    1,
    3,
    1,
    JSON.stringify(['GOODS', 'SERVICES']),
    JSON.stringify(['Dhaka', 'Sylhet']),
    now
  );

  // Users
  const demoPassHash = hashPassword('TenderPilotDemo#2026');
  const isoPassHash = hashPassword('BengalGridIso#2026');

  db.prepare(
    `INSERT INTO users (id, email, full_name, password_hash, is_super_admin, language, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('usr_padma_owner', 'pilot-demo@tenderpilot.bd', 'Tariqul Islam, PEng', demoPassHash, 1, 'en', now);

  db.prepare(
    `INSERT INTO users (id, email, full_name, password_hash, is_super_admin, language, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('usr_padma_est', 'estimator@padma-eng.bd', 'Nusrat Jahan Chowdhury', demoPassHash, 0, 'en', now);

  db.prepare(
    `INSERT INTO users (id, email, full_name, password_hash, is_super_admin, language, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('usr_bengal_owner', 'admin@bengalgrid.bd', 'Mahmudul Hasan', isoPassHash, 0, 'en', now);

  // Memberships
  db.prepare(
    `INSERT INTO memberships (id, tenant_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run('mem_1', 'tenant_padma_demo', 'usr_padma_owner', 'OWNER', now);
  db.prepare(
    `INSERT INTO memberships (id, tenant_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run('mem_2', 'tenant_padma_demo', 'usr_padma_est', 'ESTIMATOR', now);
  db.prepare(
    `INSERT INTO memberships (id, tenant_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run('mem_3', 'tenant_bengal_iso', 'usr_bengal_owner', 'OWNER', now);

  // Company Profiles (2 profiles inside Padma tenant + 1 inside Bengal tenant)
  const padmaCivilProfile: CompanyProfile = {
    id: 'prof_padma_civil',
    tenantId: 'tenant_padma_demo',
    companyName: 'Padma Civil & Infrastructure Ltd.',
    businessCategory: 'Civil & Infrastructure Works',
    registrationType: 'Private Limited Company (RJSC) · Class-A Contractor',
    eGpId: 'eGP-BD-049281',
    tinNumber: '592847103942',
    vatBinNumber: '001849203-0102',
    tradeLicenseNo: 'TRAD/DSCC/048291/2026',
    address: 'House 42, Road 11, Banani, Dhaka-1213, Bangladesh',
    contactEmail: 'tenders@padmacivil.bd',
    contactPhone: '+880 1711-004921',
    yearsExperience: 14,
    avgAnnualTurnoverBdt: 385000000, // 38.5 Crore BDT
    liquidAssetsBdt: 52000000, // 5.2 Crore BDT
    creditLineBdt: 40000000, // 4.0 Crore BDT
    experiences: [
      {
        id: 'exp_1',
        projectTitle: 'Periodic Maintenance & Widening of Tongi–Kaliganj Regional Highway (14.2 km)',
        clientEntity: 'Roads and Highways Department (RHD), Gazipur Road Division',
        contractValueBdt: 148000000,
        completionDate: '2025-11-20',
        category: 'WORKS',
        certificateRef: 'RHD/GAZ/CC-2025/118',
      },
      {
        id: 'exp_2',
        projectTitle: 'Construction of 4-Storied Upazila Complex Extension & Drainage Works',
        clientEntity: 'Local Government Engineering Department (LGED), Savar',
        contractValueBdt: 76500000,
        completionDate: '2025-04-12',
        category: 'WORKS',
        certificateRef: 'LGED/DHK/SAV/2025-44',
      },
    ],
    personnel: [
      {
        id: 'per_1',
        name: 'Engr. Tariqul Islam (FIEB)',
        designation: 'Project Manager / Team Leader',
        qualification: 'B.Sc. in Civil Engineering (BUET)',
        yearsExperience: 16,
      },
      {
        id: 'per_2',
        name: 'Engr. Farhana Akter',
        designation: 'Quality Control & Materials Engineer',
        qualification: 'B.Sc. in Civil Engineering (KUET)',
        yearsExperience: 9,
      },
    ],
    equipment: [
      {
        id: 'eq_1',
        name: 'Asphalt Batching Plant (80 TPH)',
        modelOrCapacity: 'Ammann 80TPH',
        quantity: 1,
        ownership: 'OWNED',
      },
      {
        id: 'eq_2',
        name: 'Hydraulic Excavator & Vibro Roller Fleet',
        modelOrCapacity: 'CAT 320D / Hamm HD90',
        quantity: 4,
        ownership: 'OWNED',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const padmaElectroProfile: CompanyProfile = {
    id: 'prof_padma_electro',
    tenantId: 'tenant_padma_demo',
    companyName: 'Padma Electro-Mechanical Systems',
    businessCategory: 'Electro-Mechanical & Equipment Supply',
    registrationType: 'JV / Equipment Supply Division',
    eGpId: 'eGP-BD-077410',
    tinNumber: '884120394811',
    vatBinNumber: '002910442-0201',
    tradeLicenseNo: 'TRAD/DNCC/091223/2026',
    address: 'Plot 19, Tejgaon Industrial Area, Dhaka-1208',
    contactEmail: 'electro@padmacivil.bd',
    contactPhone: '+880 1711-007741',
    yearsExperience: 9,
    avgAnnualTurnoverBdt: 165000000,
    liquidAssetsBdt: 28000000,
    creditLineBdt: 25000000,
    experiences: [
      {
        id: 'exp_3',
        projectTitle: 'Supply & Commissioning of 33/11kV Distribution Switchgear Panels',
        clientEntity: 'Bangladesh Rural Electrification Board (BREB)',
        contractValueBdt: 64000000,
        completionDate: '2025-08-30',
        category: 'GOODS',
        certificateRef: 'BREB/PD/2025-882',
      },
    ],
    personnel: [
      {
        id: 'per_3',
        name: 'Engr. Kamrul Hasan',
        designation: 'Lead Electrical Testing Engineer',
        qualification: 'B.Sc. in EEE (RUET)',
        yearsExperience: 11,
      },
    ],
    equipment: [
      {
        id: 'eq_3',
        name: 'Primary Injection & Relay Test Kit',
        modelOrCapacity: 'Omicron CPC 100',
        quantity: 2,
        ownership: 'OWNED',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const insertProfile = db.prepare(
    `INSERT INTO company_profiles (id, tenant_id, company_name, business_category, registration_type, egp_id, tin_number, vat_bin_number, trade_license_no, address, contact_email, contact_phone, years_experience, avg_annual_turnover_bdt, liquid_assets_bdt, credit_line_bdt, experiences_json, personnel_json, equipment_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const p of [padmaCivilProfile, padmaElectroProfile]) {
    insertProfile.run(
      p.id,
      p.tenantId,
      p.companyName,
      p.businessCategory,
      p.registrationType,
      p.eGpId,
      p.tinNumber,
      p.vatBinNumber,
      p.tradeLicenseNo,
      p.address,
      p.contactEmail,
      p.contactPhone,
      p.yearsExperience,
      p.avgAnnualTurnoverBdt,
      p.liquidAssetsBdt,
      p.creditLineBdt,
      JSON.stringify(p.experiences),
      JSON.stringify(p.personnel),
      JSON.stringify(p.equipment),
      p.createdAt,
      p.updatedAt
    );
  }

  insertProfile.run(
    'prof_bengal_secret',
    'tenant_bengal_iso',
    'Bengal Grid Technologies Ltd.',
    'IT & Electrical Supply',
    'Private Limited Company',
    'eGP-BD-991002',
    '111222333444',
    '009988776-0101',
    'TRAD/DNCC/991002',
    'Uttara Sector 7, Dhaka',
    'info@bengalgrid.bd',
    '+880 1711-991002',
    6,
    95000000,
    18000000,
    15000000,
    '[]',
    '[]',
    '[]',
    now,
    now
  );

  // Company Vault Documents
  const seedDocs: CompanyDocument[] = [
    {
      id: 'doc_trade_lic',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'DSCC Trade License (FY 2026–2027)',
      category: 'TRADE_LICENSE',
      documentNumber: 'TRAD/DSCC/048291/2026',
      issuingAuthority: 'Dhaka South City Corporation',
      issueDate: '2026-07-01',
      expiryDate: addDaysIso(210).slice(0, 10),
      sensitivity: 'STANDARD',
      verified: true,
      fileName: 'DSCC_Trade_License_2026.pdf',
      notes: 'Renewed for Civil & Road Construction category.',
      createdAt: now,
    },
    {
      id: 'doc_tin',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'e-TIN & Income Tax Clearance Certificate (AY 2025-26)',
      category: 'TIN',
      documentNumber: 'NBR-TIN-592847103942',
      issuingAuthority: 'National Board of Revenue (NBR)',
      issueDate: '2026-01-15',
      expiryDate: addDaysIso(16).slice(0, 10), // Expiring soon to trigger compliance warning!
      sensitivity: 'RESTRICTED',
      verified: true,
      fileName: 'NBR_Tax_Clearance_Padma.pdf',
      notes: 'Renewal application submitted; monitor 16-day expiry window.',
      createdAt: now,
    },
    {
      id: 'doc_vat',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'VAT Registration Certificate (BIN)',
      category: 'VAT_BIN',
      documentNumber: '001849203-0102',
      issuingAuthority: 'Customs, Excise & VAT Commissionerate, Dhaka North',
      issueDate: '2024-03-10',
      expiryDate: null,
      sensitivity: 'STANDARD',
      verified: true,
      fileName: 'VAT_BIN_Certificate.pdf',
      notes: 'Active 13-digit BIN verified on NBR portal.',
      createdAt: now,
    },
    {
      id: 'doc_audit',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'Audited Financial Statements (FY 2022–2025)',
      category: 'AUDIT_REPORT',
      documentNumber: 'ICAB-DVC-2509184721',
      issuingAuthority: 'Rahman & Associates Chartered Accountants (DVC Verified)',
      issueDate: '2025-11-10',
      expiryDate: null,
      sensitivity: 'RESTRICTED',
      verified: true,
      fileName: 'Audited_Financials_FY22_25.pdf',
      notes: 'Includes ICAB DVC verification code for 3-year turnover.',
      createdAt: now,
    },
    {
      id: 'doc_solvency',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'Bank Solvency & Credit Line Commitment Letter',
      category: 'SOLVENCY',
      documentNumber: 'BRAC-CORP-SOL-2026-441',
      issuingAuthority: 'BRAC Bank PLC, Gulshan Corporate Branch',
      issueDate: '2026-10-01',
      expiryDate: addDaysIso(-4).slice(0, 10), // Expired 4 days ago! Demonstrates real detection!
      sensitivity: 'RESTRICTED',
      verified: true,
      fileName: 'BRAC_Solvency_Oct2026.pdf',
      notes: 'Requires fresh tender-specific solvency certificate before e-GP upload.',
      createdAt: now,
    },
    {
      id: 'doc_exp_rhd',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'RHD Completion Certificate — Tongi–Kaliganj Highway',
      category: 'EXPERIENCE_CERT',
      documentNumber: 'RHD/GAZ/CC-2025/118',
      issuingAuthority: 'Executive Engineer, RHD Gazipur Road Division',
      issueDate: '2025-11-28',
      expiryDate: null,
      sensitivity: 'STANDARD',
      verified: true,
      fileName: 'RHD_Completion_Cert_148M.pdf',
      notes: 'Verified similar-nature highway widening & asphalt work BDT 14.80 Cr.',
      createdAt: now,
    },
    {
      id: 'doc_personnel',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'Key Personnel CVs & IEB Membership Bundle',
      category: 'PERSONNEL',
      documentNumber: 'IEB-F-09421',
      issuingAuthority: 'Institution of Engineers, Bangladesh (IEB)',
      issueDate: '2026-02-01',
      expiryDate: addDaysIso(120).slice(0, 10),
      sensitivity: 'STANDARD',
      verified: true,
      fileName: 'Key_Engineering_Staff_CVs.pdf',
      notes: 'Signed CVs with undertaking for Project Manager & QC Engineer.',
      createdAt: now,
    },
    {
      id: 'doc_equip',
      tenantId: 'tenant_padma_demo',
      profileId: 'prof_padma_civil',
      title: 'Equipment Ownership & Asphalt Plant Registration',
      category: 'EQUIPMENT',
      documentNumber: 'PADMA-EQP-2026-09',
      issuingAuthority: 'Internal Asset Register & BRTA Fitness Docs',
      issueDate: '2026-06-15',
      expiryDate: addDaysIso(180).slice(0, 10),
      sensitivity: 'STANDARD',
      verified: true,
      fileName: 'Equipment_Ownership_Schedule.pdf',
      notes: 'Includes 80 TPH Asphalt Plant & 4 heavy earthmoving units.',
      createdAt: now,
    },
  ];

  const insertDoc = db.prepare(
    `INSERT INTO company_documents (id, tenant_id, profile_id, title, category, document_number, issuing_authority, issue_date, expiry_date, sensitivity, verified, file_name, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const d of seedDocs) {
    insertDoc.run(
      d.id,
      d.tenantId,
      d.profileId,
      d.title,
      d.category,
      d.documentNumber,
      d.issuingAuthority,
      d.issueDate,
      d.expiryDate,
      d.sensitivity,
      d.verified ? 1 : 0,
      d.fileName,
      d.notes,
      d.createdAt
    );
  }

  // Reference Public Tenders (Clearly labeled PUBLIC_REFERENCE sample packages for workflow testing)
  const seedTenders = [
    {
      id: 'tnd_rhd_gazipur',
      tenantId: 'tenant_padma_demo',
      tenderRef: 'e-GP/REF-984210 (Sample PPR-2025)',
      sourceType: 'PUBLIC_REFERENCE',
      sourceNote: 'Reference public tender package modeled on RHD OTM e-TD structure for evaluation.',
      title: 'Rehabilitation & Asphalt Overlay of Joydebpur–Bhowal Regional Road (Ch. 0+000 to 11+500)',
      procuringEntity: 'Executive Engineer, Gazipur Road Division',
      ministryOrAgency: 'Roads and Highways Department (RHD)',
      category: 'WORKS',
      procurementMethod: 'OTM (National Competitive Tendering)',
      district: 'Gazipur',
      estimatedValueBdt: 185000000,
      tenderSecurityBdt: 4500000,
      performanceSecurityPct: 10,
      publicationDate: addDaysIso(-7).slice(0, 10),
      submissionDeadline: addDaysIso(14),
      status: 'PREPARING',
      watchlisted: 1,
      bidNoBidScore: 86,
      bidNoBidRationale:
        'Strong experience alignment (RHD 14.8 Cr completion cert); requires fresh Bank Solvency & Tender Security validity check (+28 days beyond tender validity).',
      summary:
        '11.5 km regional road rehabilitation including DBST/BC wearing course, roadside RCC drain construction, and thermoplastic road markings under PPR-2025 OTM rules.',
    },
    {
      id: 'tnd_lged_savar',
      tenantId: 'tenant_padma_demo',
      tenderRef: 'e-GP/REF-991405 (Sample PPR-2025)',
      sourceType: 'PUBLIC_REFERENCE',
      sourceNote: 'Reference public tender package modeled on LGED primary infrastructure e-TD.',
      title: 'Construction of 4-Storied Primary School Building & Flood Shelter (Package: PEDP4-DHK-22)',
      procuringEntity: 'Executive Engineer, LGED Dhaka District',
      ministryOrAgency: 'Local Government Engineering Department (LGED)',
      category: 'WORKS',
      procurementMethod: 'OTM (e-GP)',
      district: 'Dhaka',
      estimatedValueBdt: 68000000,
      tenderSecurityBdt: 1700000,
      performanceSecurityPct: 10,
      publicationDate: addDaysIso(-3).slice(0, 10),
      submissionDeadline: addDaysIso(21),
      status: 'EVALUATING',
      watchlisted: 1,
      bidNoBidScore: 78,
      bidNoBidRationale: 'Within turnover and experience limits; confirm QC Engineer availability.',
      summary:
        'RCC frame 4-storied school cum flood shelter with solar microgrid, deep tube well, and sanitation block in Savar Upazila.',
    },
    {
      id: 'tnd_bpdb_substation',
      tenantId: 'tenant_padma_demo',
      tenderRef: 'e-GP/REF-995112 (Sample PPR-2025)',
      sourceType: 'PUBLIC_REFERENCE',
      sourceNote: 'Reference public tender package modeled on BPDB electrical goods & installation.',
      title: 'Supply, Installation & Testing of 33/11kV GIS Switchgear & Protection Relays',
      procuringEntity: 'Superintending Engineer, Procurement Circle',
      ministryOrAgency: 'Bangladesh Power Development Board (BPDB)',
      category: 'GOODS',
      procurementMethod: 'OSTETM (One Stage Two Envelope)',
      district: 'Chattogram',
      estimatedValueBdt: 112000000,
      tenderSecurityBdt: 2800000,
      performanceSecurityPct: 10,
      publicationDate: addDaysIso(-5).slice(0, 10),
      submissionDeadline: addDaysIso(19),
      status: 'GO',
      watchlisted: 0,
      bidNoBidScore: 71,
      bidNoBidRationale: 'Requires OEM Manufacturer Authorization Letter (MAL) before technical envelope lock.',
      summary:
        'Turnkey supply and commissioning of 33kV indoor GIS bays, numeric protection relays, and SCADA RTU interface.',
    },
    {
      id: 'tnd_dghs_diagnostic',
      tenantId: 'tenant_padma_demo',
      tenderRef: 'e-GP/REF-998044 (Sample PPR-2025)',
      sourceType: 'PUBLIC_REFERENCE',
      sourceNote: 'Reference public tender package modeled on CMSD/DGHS medical equipment procurement.',
      title: 'Procurement of Digital X-Ray & Automated Hematology Analyzers for District Hospitals',
      procuringEntity: 'Director, Central Medical Stores Depot (CMSD)',
      ministryOrAgency: 'Directorate General of Health Services (DGHS)',
      category: 'GOODS',
      procurementMethod: 'ICT (International Competitive Tendering)',
      district: 'Dhaka',
      estimatedValueBdt: 94000000,
      tenderSecurityBdt: 2200000,
      performanceSecurityPct: 10,
      publicationDate: addDaysIso(-2).slice(0, 10),
      submissionDeadline: addDaysIso(28),
      status: 'DISCOVERED',
      watchlisted: 0,
      bidNoBidScore: null,
      bidNoBidRationale: '',
      summary:
        'Supply, installation, 3-year comprehensive maintenance, and biomedical operator training across 6 district hospitals.',
    },
    {
      id: 'tnd_wasa_scada',
      tenantId: 'tenant_padma_demo',
      tenderRef: 'e-GP/REF-999310 (Sample PPR-2025)',
      sourceType: 'PUBLIC_REFERENCE',
      sourceNote: 'Reference public tender package modeled on municipal IT/SCADA services.',
      title: 'Consultancy & Implementation of DMA Water Network Telemetry & Billing Integration',
      procuringEntity: 'Project Director, Dhaka Water Supply Network Improvement',
      ministryOrAgency: 'Dhaka WASA',
      category: 'SERVICES',
      procurementMethod: 'QCBS (Quality and Cost Based Selection)',
      district: 'Dhaka',
      estimatedValueBdt: 42000000,
      tenderSecurityBdt: 850000,
      performanceSecurityPct: 5,
      publicationDate: addDaysIso(-1).slice(0, 10),
      submissionDeadline: addDaysIso(32),
      status: 'DISCOVERED',
      watchlisted: 0,
      bidNoBidScore: null,
      bidNoBidRationale: '',
      summary:
        'Design and rollout of District Metered Area (DMA) pressure/flow telemetry sensors with automated anomaly dashboard.',
    },
  ];

  const insertTender = db.prepare(
    `INSERT INTO tenders (id, tenant_id, tender_ref, source_type, source_note, title, procuring_entity, ministry_or_agency, category, procurement_method, district, estimated_value_bdt, tender_security_bdt, performance_security_pct, publication_date, submission_deadline, status, watchlisted, bid_no_bid_score, bid_no_bid_rationale, summary, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const t of seedTenders) {
    insertTender.run(
      t.id,
      t.tenantId,
      t.tenderRef,
      t.sourceType,
      t.sourceNote,
      t.title,
      t.procuringEntity,
      t.ministryOrAgency,
      t.category,
      t.procurementMethod,
      t.district,
      t.estimatedValueBdt,
      t.tenderSecurityBdt,
      t.performanceSecurityPct,
      t.publicationDate,
      t.submissionDeadline,
      t.status,
      t.watchlisted,
      t.bidNoBidScore,
      t.bidNoBidRationale,
      t.summary,
      now,
      now
    );
  }

  // Isolated tender inside Bengal Grid tenant (never visible to Padma tenant)
  insertTender.run(
    'tnd_bengal_private',
    'tenant_bengal_iso',
    'e-GP/ISO-001',
    'MANUAL_UPLOAD',
    'Tenant-isolated record for Bengal Grid Technologies Ltd.',
    'Confidential Substation Relay Upgrade — Sylhet Zone',
    'BPDB Sylhet Division',
    'BPDB',
    'GOODS',
    'OTM',
    'Sylhet',
    55000000,
    1200000,
    10,
    now.slice(0, 10),
    addDaysIso(15),
    'EVALUATING',
    1,
    80,
    'Private tenant evaluation.',
    'Tenant isolation canary tender.',
    now,
    now
  );

  // Sample Tender File with page-indexed content for tnd_rhd_gazipur
  const samplePages = [
    {
      page: 1,
      text: 'GOVERNMENT OF THE PEOPLE\'S REPUBLIC OF BANGLADESH. Roads and Highways Department (RHD). Invitation for Tenders (IFT) under Public Procurement Rules 2025 (PPR-2025). Tender Ref: e-GP/REF-984210. Package: Rehabilitation & Asphalt Overlay of Joydebpur-Bhowal Regional Road (Ch. 0+000 to 11+500). Procuring Entity: Executive Engineer, Gazipur Road Division. Estimated Cost: BDT 185,000,000.',
    },
    {
      page: 14,
      text: 'Section 2: Tender Data Sheet (TDS) - Eligibility & Statutory Requirements. ITT 5.1: Tenderer must submit valid up-to-date Trade License, e-TIN Certificate with latest Income Tax Return Acknowledgement / Clearance, and 13-digit VAT Registration (BIN) Certificate. ITT 14.1: Tender Security (Bank Guarantee / Pay Order) of BDT 4,500,000 must remain valid for 28 days beyond the Tender Validity Period (120 + 28 = 148 days).',
    },
    {
      page: 16,
      text: 'Section 2: Tender Data Sheet (TDS) - Financial & Specific Experience Criteria. ITT 15.1(a): Minimum Average Annual Construction Turnover over the last 5 years shall be BDT 220,000,000 supported by audited financial statements. ITT 15.1(b): Minimum liquid assets or working capital or credit line(s) shall be BDT 65,000,000 substantiated by an unconditional Bank Solvency / Credit Commitment Certificate. ITT 16.1: Satisfactory completion of at least one (1) contract of similar nature highway asphalt work with minimum value BDT 120,000,000 within the last 5 years.',
    },
    {
      page: 22,
      text: 'Section 4: Technical Specifications & Key Personnel. Clause 4.2: Tenderer shall deploy 1 Project Manager (B.Sc. Civil Engineering, min 12 years experience) and 1 Quality Control Engineer (B.Sc. Civil, min 7 years experience), plus owned or assured access to an 80 TPH Asphalt Batching Plant. Clause 4.8: Performance Security of 10% of Contract Price shall be furnished within 14 days of NOA. Submission Instructions: All documents must be digitally signed and encrypted on eprocure.gov.bd prior to 14:00 BST on deadline date.',
    },
  ];

  db.prepare(
    `INSERT INTO tender_files (id, tenant_id, tender_id, filename, mime_type, size_bytes, sha256, page_count, pages_json, ocr_used, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'file_rhd_etd',
    'tenant_padma_demo',
    'tnd_rhd_gazipur',
    'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
    'application/pdf',
    428190,
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    samplePages.length,
    JSON.stringify(samplePages),
    0,
    'Tariqul Islam, PEng',
    now
  );

  // Extracted Requirements (grounded with filename, page number, verbatim excerpt)
  const seedRequirements: ExtractedRequirement[] = [
    {
      id: 'req_1',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'REQUIRED_DOCUMENT',
      requirementText: 'Valid up-to-date Trade License for Civil/Road Construction',
      thresholdValue: 'Active at submission date',
      numericThresholdBdt: null,
      requiredDocCategory: 'TRADE_LICENSE',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 14,
      excerpt: 'ITT 5.1: Tenderer must submit valid up-to-date Trade License, e-TIN Certificate...',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
    {
      id: 'req_2',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'REQUIRED_DOCUMENT',
      requirementText: 'e-TIN Certificate with latest Income Tax Clearance',
      thresholdValue: 'Current Assessment Year',
      numericThresholdBdt: null,
      requiredDocCategory: 'TIN',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 14,
      excerpt: '...e-TIN Certificate with latest Income Tax Return Acknowledgement / Clearance...',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
    {
      id: 'req_3',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'REQUIRED_DOCUMENT',
      requirementText: '13-Digit VAT Registration (BIN) Certificate',
      thresholdValue: 'Valid NBR BIN',
      numericThresholdBdt: null,
      requiredDocCategory: 'VAT_BIN',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 14,
      excerpt: '...and 13-digit VAT Registration (BIN) Certificate.',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
    {
      id: 'req_4',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'SECURITY',
      requirementText: 'Tender Security (Bank Guarantee / Pay Order) BDT 4,500,000 valid 148 days',
      thresholdValue: 'BDT 4,500,000 (120 + 28 days)',
      numericThresholdBdt: 4500000,
      requiredDocCategory: 'BANK_GUARANTEE',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 14,
      excerpt:
        'ITT 14.1: Tender Security (Bank Guarantee / Pay Order) of BDT 4,500,000 must remain valid for 28 days beyond the Tender Validity Period (120 + 28 = 148 days).',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
    {
      id: 'req_5',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'FINANCIAL',
      requirementText: 'Minimum Average Annual Construction Turnover over last 5 years: BDT 220,000,000',
      thresholdValue: 'BDT 220,000,000',
      numericThresholdBdt: 220000000,
      requiredDocCategory: 'AUDIT_REPORT',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 16,
      excerpt:
        'ITT 15.1(a): Minimum Average Annual Construction Turnover over the last 5 years shall be BDT 220,000,000 supported by audited financial statements.',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
    {
      id: 'req_6',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'FINANCIAL',
      requirementText: 'Minimum Liquid Assets / Credit Line of BDT 65,000,000 substantiated by Bank Solvency',
      thresholdValue: 'BDT 65,000,000',
      numericThresholdBdt: 65000000,
      requiredDocCategory: 'SOLVENCY',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 16,
      excerpt:
        'ITT 15.1(b): Minimum liquid assets or working capital or credit line(s) shall be BDT 65,000,000 substantiated by an unconditional Bank Solvency / Credit Commitment Certificate.',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
    {
      id: 'req_7',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'EXPERIENCE',
      requirementText: 'At least 1 similar nature highway asphalt contract >= BDT 120,000,000 in last 5 years',
      thresholdValue: 'BDT 120,000,000',
      numericThresholdBdt: 120000000,
      requiredDocCategory: 'EXPERIENCE_CERT',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 16,
      excerpt:
        'ITT 16.1: Satisfactory completion of at least one (1) contract of similar nature highway asphalt work with minimum value BDT 120,000,000 within the last 5 years.',
      confidence: 'MEDIUM',
      verificationStatus: 'AMBIGUOUS_HUMAN_REVIEW',
      createdAt: now,
    },
    {
      id: 'req_8',
      tenantId: 'tenant_padma_demo',
      tenderId: 'tnd_rhd_gazipur',
      category: 'TECHNICAL',
      requirementText: 'Key Personnel (PM >= 12 yrs, QC Engr >= 7 yrs) & 80 TPH Asphalt Batching Plant',
      thresholdValue: '1 PM + 1 QC + 80 TPH Plant',
      numericThresholdBdt: null,
      requiredDocCategory: 'EQUIPMENT',
      isMandatory: true,
      sourceFilename: 'RHD_Gazipur_eTD_PPR2025_Extract.pdf',
      pageNumber: 22,
      excerpt:
        'Clause 4.2: Tenderer shall deploy 1 Project Manager (B.Sc. Civil Engineering, min 12 years experience)... plus owned or assured access to an 80 TPH Asphalt Batching Plant.',
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: now,
    },
  ];

  const insertReq = db.prepare(
    `INSERT INTO extracted_requirements (id, tenant_id, tender_id, category, requirement_text, threshold_value, numeric_threshold_bdt, required_doc_category, is_mandatory, source_filename, page_number, excerpt, confidence, verification_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of seedRequirements) {
    insertReq.run(
      r.id,
      r.tenantId,
      r.tenderId,
      r.category,
      r.requirementText,
      r.thresholdValue,
      r.numericThresholdBdt,
      r.requiredDocCategory,
      r.isMandatory ? 1 : 0,
      r.sourceFilename,
      r.pageNumber,
      r.excerpt,
      r.confidence,
      r.verificationStatus,
      r.createdAt
    );
  }

  // Initial Compliance Matrix run
  const complianceRows = evaluateComplianceMatrix({
    tenantId: 'tenant_padma_demo',
    tenderId: 'tnd_rhd_gazipur',
    submissionDeadline: seedTenders[0].submissionDeadline,
    requirements: seedRequirements,
    profile: padmaCivilProfile,
    documents: seedDocs,
    referenceNowIso: now,
  });

  const insertComp = db.prepare(
    `INSERT INTO compliance_checks (id, tenant_id, tender_id, profile_id, requirement_id, requirement_text, category, status, matched_document_id, matched_document_title, gap_summary, risk_level, requires_human_review, reviewed_by, reviewed_at, human_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  complianceRows.forEach((c, idx) => {
    insertComp.run(
      `chk_${idx + 1}`,
      c.tenantId,
      c.tenderId,
      c.profileId,
      c.requirementId,
      c.requirementText,
      c.category,
      c.status,
      c.matchedDocumentId,
      c.matchedDocumentTitle,
      c.gapSummary,
      c.riskLevel,
      c.requiresHumanReview ? 1 : 0,
      c.reviewedBy,
      c.reviewedAt,
      c.humanNote
    );
  });

  // Initial Deterministic BOQ Model for tnd_rhd_gazipur
  const seedBoqItems: BOQLineItem[] = [
    {
      id: 'boq_1',
      itemNo: '1.01',
      description: 'Scarifying Existing Bituminous Pavement & Sub-base Preparation',
      unit: 'sqm',
      quantity: 82500,
      materialUnitCost: 110,
      labourUnitCost: 45,
      equipmentUnitCost: 85,
      transportUnitCost: 25,
      supplierQuoteRef: 'RHD-SoR-2025 / Local Quarry Quote #12',
    },
    {
      id: 'boq_2',
      itemNo: '2.04',
      description: 'Dense Bituminous Wearing Course (50mm compacted thickness, 60/70 Bitumen)',
      unit: 'sqm',
      quantity: 82500,
      materialUnitCost: 890,
      labourUnitCost: 95,
      equipmentUnitCost: 185,
      transportUnitCost: 75,
      supplierQuoteRef: 'Eastern Refinery Bitumen + Sylhet Stone Quote',
    },
    {
      id: 'boq_3',
      itemNo: '3.02',
      description: 'RCC Roadside Drain Construction (M25 Grade Concrete, 60 Grade Rebar)',
      unit: 'rm',
      quantity: 4200,
      materialUnitCost: 4850,
      labourUnitCost: 1150,
      equipmentUnitCost: 420,
      transportUnitCost: 380,
      supplierQuoteRef: 'BSRM Steel + Crown Cement Quote #44',
    },
    {
      id: 'boq_4',
      itemNo: '4.01',
      description: 'Thermoplastic Reflectorized Road Marking & Kilometer Posts',
      unit: 'sqm',
      quantity: 3100,
      materialUnitCost: 760,
      labourUnitCost: 190,
      equipmentUnitCost: 110,
      transportUnitCost: 45,
      supplierQuoteRef: 'Dhaka Road Safety Supply Quote',
    },
  ];

  const seedAssumptions: BOQAssumptions = {
    currency: 'BDT',
    overheadPct: 6.5,
    contingencyPct: 3.0,
    vatPct: 7.5,
    aitPct: 5.0,
    profitMarginPct: 10.0,
  };

  const boqSummary = computeBOQSummary(seedBoqItems, seedAssumptions);
  db.prepare(
    `INSERT INTO boq_models (id, tenant_id, tender_id, assumptions_json, items_json, summary_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'boq_rhd_gazipur',
    'tenant_padma_demo',
    'tnd_rhd_gazipur',
    JSON.stringify(seedAssumptions),
    JSON.stringify(seedBoqItems),
    JSON.stringify(boqSummary),
    now
  );

  // Initial Bid Proposal (explicitly marked DRAFT requiring human review)
  const seedSections = [
    {
      id: 'sec_exec',
      title: '01. Transmittal & Executive Compliance Summary',
      content:
        '[DRAFT - HUMAN REVIEW REQUIRED]\n\nPadma Civil & Infrastructure Ltd. (e-GP ID: eGP-BD-049281) submits this technical and financial preparation package in response to RHD Gazipur Road Division Tender Ref: e-GP/REF-984210. Our verified average annual construction turnover stands at BDT 385,000,000 (ICAB DVC: ICAB-DVC-2509184721), exceeding the ITT 15.1(a) threshold of BDT 220,000,000.\n\nACTION REQUIRED BEFORE SUBMISSION: Obtain updated unconditional Bank Solvency / Credit Commitment letter replacing expired BRAC-CORP-SOL-2026-441 and verify 148-day Tender Security validity.',
      groundedSources: ['prof_padma_civil', 'doc_audit', 'doc_trade_lic'],
      isAiDraft: true,
      requiresHumanReview: true,
      lastEditedBy: 'Tariqul Islam, PEng',
      updatedAt: now,
    },
    {
      id: 'sec_exp',
      title: '02. Relevant Similar-Nature Experience',
      content:
        '[DRAFT - HUMAN REVIEW REQUIRED]\n\nPer ITT 16.1, we enclose RHD Completion Certificate Ref: RHD/GAZ/CC-2025/118 for "Periodic Maintenance & Widening of Tongi–Kaliganj Regional Highway (14.2 km)", executed for RHD Gazipur Road Division at a contract value of BDT 148,000,000 (completed 2025-11-20), exceeding the BDT 120,000,000 single-contract requirement.',
      groundedSources: ['exp_1', 'doc_exp_rhd'],
      isAiDraft: true,
      requiresHumanReview: true,
      lastEditedBy: 'Tariqul Islam, PEng',
      updatedAt: now,
    },
    {
      id: 'sec_method',
      title: '03. Construction Methodology & Plant Mobilization',
      content:
        '[DRAFT - HUMAN REVIEW REQUIRED]\n\nMobilization will deploy our owned Ammann 80 TPH Asphalt Batching Plant and 4 units of CAT 320D / Hamm HD90 compaction equipment under Project Manager Engr. Tariqul Islam (16 yrs experience) and QC Engineer Engr. Farhana Akter (9 yrs experience). Quality testing will adhere strictly to RHD Standard Specifications for Bituminous Works.',
      groundedSources: ['per_1', 'per_2', 'eq_1', 'eq_2', 'doc_equip'],
      isAiDraft: true,
      requiresHumanReview: true,
      lastEditedBy: 'Tariqul Islam, PEng',
      updatedAt: now,
    },
  ];

  db.prepare(
    `INSERT INTO bid_proposals (id, tenant_id, tender_id, profile_id, title, approval_status, approved_by, approved_at, sections_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'bid_rhd_gazipur',
    'tenant_padma_demo',
    'tnd_rhd_gazipur',
    'prof_padma_civil',
    'Technical & Bid Assembly — RHD Joydebpur–Bhowal Road Rehabilitation',
    'IN_REVIEW',
    null,
    null,
    JSON.stringify(seedSections),
    now
  );

  db.prepare(
    `INSERT INTO bid_versions (id, tenant_id, proposal_id, version_number, change_note, editor_name, snapshot_sections_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'ver_1',
    'tenant_padma_demo',
    'bid_rhd_gazipur',
    1,
    'Initial compliance-grounded draft assembly',
    'Tariqul Islam, PEng',
    JSON.stringify(seedSections),
    now
  );

  // Tasks, Notes, Notifications, Billing, Audit Logs
  const insertTask = db.prepare(
    `INSERT INTO tasks (id, tenant_id, tender_id, title, assignee_name, due_date, priority, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertTask.run(
    'tsk_1',
    'tenant_padma_demo',
    'tnd_rhd_gazipur',
    'Obtain fresh BRAC Bank Solvency & BDT 4.5M Tender Security (148-day validity)',
    'Tariqul Islam, PEng',
    addDaysIso(5).slice(0, 10),
    'HIGH',
    'IN_PROGRESS',
    now
  );
  insertTask.run(
    'tsk_2',
    'tenant_padma_demo',
    'tnd_rhd_gazipur',
    'Cross-check bitumen escalation rates with Eastern Refinery supplier quote',
    'Nusrat Jahan Chowdhury',
    addDaysIso(7).slice(0, 10),
    'MEDIUM',
    'TODO',
    now
  );

  db.prepare(
    `INSERT INTO notes (id, tenant_id, tender_id, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    'nte_1',
    'tenant_padma_demo',
    'tnd_rhd_gazipur',
    'Tariqul Islam, PEng',
    'Confirmed in pre-bid check: RHD requires 148 days BG validity (120 tender validity + 28 days buffer). Do not issue 120-day BG.',
    now
  );

  const insertNotif = db.prepare(
    `INSERT INTO notifications (id, tenant_id, type, title, message, related_id, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertNotif.run(
    'ntf_1',
    'tenant_padma_demo',
    'EXPIRY',
    'Bank Solvency Certificate Expired',
    'BRAC_Solvency_Oct2026.pdf expired 4 days ago. Replace before RHD Gazipur submission.',
    'doc_solvency',
    0,
    now
  );
  insertNotif.run(
    'ntf_2',
    'tenant_padma_demo',
    'EXPIRY',
    'Income Tax Clearance Expiring in 16 Days',
    'NBR-TIN-592847103942 requires renewal prior to upcoming LGED & BPDB bids.',
    'doc_tin',
    0,
    now
  );
  insertNotif.run(
    'ntf_3',
    'tenant_padma_demo',
    'DEADLINE',
    'RHD Gazipur Submission in 14 Days',
    'Ensure digital e-Token and Bank Guarantee scan are uploaded 24h before deadline.',
    'tnd_rhd_gazipur',
    0,
    now
  );

  db.prepare(
    `INSERT INTO billing_records (id, tenant_id, plan, amount_bdt, status, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'bil_1',
    'tenant_padma_demo',
    'PROFESSIONAL',
    7500,
    'INVOICE_REQUESTED',
    'Pilot evaluation workspace provisioned on Professional tier (no automated card charge executed).',
    now
  );

  db.prepare(
    `INSERT INTO audit_logs (id, tenant_id, actor_user_id, actor_email, action, resource_type, resource_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'aud_1',
    'tenant_padma_demo',
    'usr_padma_owner',
    'pilot-demo@tenderpilot.bd',
    'WORKSPACE_INITIALIZED',
    'TENANT',
    'tenant_padma_demo',
    'Initialized multi-tenant workspace with PPR-2025 compliance vault and deterministic BOQ model.',
    now
  );
}
