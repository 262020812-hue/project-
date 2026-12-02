import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.TENDERPILOT_DB_PATH
  ? path.resolve(process.env.TENDERPILOT_DB_PATH)
  : path.join(DATA_DIR, 'tenderpilot.db');

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    plan TEXT NOT NULL DEFAULT 'FREE',
    ai_credits_limit INTEGER NOT NULL DEFAULT 10,
    ai_credits_used INTEGER NOT NULL DEFAULT 0,
    max_profiles INTEGER NOT NULL DEFAULT 1,
    max_seats INTEGER NOT NULL DEFAULT 2,
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    preferred_categories TEXT NOT NULL DEFAULT '["WORKS","GOODS"]',
    preferred_districts TEXT NOT NULL DEFAULT '["Dhaka","Chattogram"]',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_super_admin INTEGER NOT NULL DEFAULT 0,
    language TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memberships (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(tenant_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS company_profiles (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_name TEXT NOT NULL,
    registration_type TEXT NOT NULL,
    egp_id TEXT NOT NULL DEFAULT '',
    tin_number TEXT NOT NULL DEFAULT '',
    vat_bin_number TEXT NOT NULL DEFAULT '',
    trade_license_no TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    avg_annual_turnover_bdt REAL NOT NULL DEFAULT 0,
    liquid_assets_bdt REAL NOT NULL DEFAULT 0,
    credit_line_bdt REAL NOT NULL DEFAULT 0,
    experiences_json TEXT NOT NULL DEFAULT '[]',
    personnel_json TEXT NOT NULL DEFAULT '[]',
    equipment_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS company_documents (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    document_number TEXT NOT NULL,
    issuing_authority TEXT NOT NULL,
    issue_date TEXT NOT NULL,
    expiry_date TEXT,
    sensitivity TEXT NOT NULL DEFAULT 'STANDARD',
    verified INTEGER NOT NULL DEFAULT 0,
    file_name TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tenders (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_ref TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'MANUAL_UPLOAD',
    source_note TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    procuring_entity TEXT NOT NULL,
    ministry_or_agency TEXT NOT NULL,
    category TEXT NOT NULL,
    procurement_method TEXT NOT NULL DEFAULT 'OTM (e-GP)',
    district TEXT NOT NULL DEFAULT 'Dhaka',
    estimated_value_bdt REAL,
    tender_security_bdt REAL,
    performance_security_pct REAL DEFAULT 10,
    publication_date TEXT NOT NULL,
    submission_deadline TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'DISCOVERED',
    watchlisted INTEGER NOT NULL DEFAULT 0,
    bid_no_bid_score INTEGER,
    bid_no_bid_rationale TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tender_files (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    page_count INTEGER NOT NULL,
    pages_json TEXT NOT NULL,
    ocr_used INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS extracted_requirements (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    requirement_text TEXT NOT NULL,
    threshold_value TEXT NOT NULL DEFAULT '',
    numeric_threshold_bdt REAL,
    required_doc_category TEXT,
    is_mandatory INTEGER NOT NULL DEFAULT 1,
    source_filename TEXT NOT NULL,
    page_number INTEGER NOT NULL,
    excerpt TEXT NOT NULL,
    confidence TEXT NOT NULL DEFAULT 'MEDIUM',
    verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS compliance_checks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
    requirement_id TEXT NOT NULL REFERENCES extracted_requirements(id) ON DELETE CASCADE,
    requirement_text TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL,
    matched_document_id TEXT,
    matched_document_title TEXT,
    gap_summary TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    requires_human_review INTEGER NOT NULL DEFAULT 1,
    reviewed_by TEXT,
    reviewed_at TEXT,
    human_note TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS boq_models (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    assumptions_json TEXT NOT NULL,
    items_json TEXT NOT NULL,
    summary_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(tenant_id, tender_id)
  );

  CREATE TABLE IF NOT EXISTS bid_proposals (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'DRAFT',
    approved_by TEXT,
    approved_at TEXT,
    sections_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(tenant_id, tender_id)
  );

  CREATE TABLE IF NOT EXISTS bid_versions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    proposal_id TEXT NOT NULL REFERENCES bid_proposals(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    change_note TEXT NOT NULL,
    editor_name TEXT NOT NULL,
    snapshot_sections_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    assignee_name TEXT NOT NULL,
    due_date TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'MEDIUM',
    status TEXT NOT NULL DEFAULT 'TODO',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    related_id TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_records (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    plan TEXT NOT NULL,
    amount_bdt REAL NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    actor_user_id TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS feedback_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL,
    category TEXT NOT NULL,
    rating INTEGER NOT NULL,
    wtp_bdt INTEGER,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tenders_tenant ON tenders(tenant_id, status);
  CREATE INDEX IF NOT EXISTS idx_docs_tenant ON company_documents(tenant_id, profile_id);
  CREATE INDEX IF NOT EXISTS idx_req_tenant ON extracted_requirements(tenant_id, tender_id);
  CREATE INDEX IF NOT EXISTS idx_comp_tenant ON compliance_checks(tenant_id, tender_id);
  CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_logs(tenant_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_pw_resets_user ON password_resets(user_id, expires_at);
`);

const MIGRATIONS = [
  "ALTER TABLE company_profiles ADD COLUMN business_category TEXT NOT NULL DEFAULT 'Civil & Infrastructure'",
  "ALTER TABLE company_profiles ADD COLUMN contact_email TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE company_profiles ADD COLUMN contact_phone TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE company_profiles ADD COLUMN years_experience INTEGER NOT NULL DEFAULT 5",
  "ALTER TABLE company_documents ADD COLUMN storage_path TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE tender_files ADD COLUMN storage_path TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE extracted_requirements ADD COLUMN checklist_status TEXT NOT NULL DEFAULT 'PENDING'",
  "ALTER TABLE extracted_requirements ADD COLUMN checklist_note TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE compliance_checks ADD COLUMN source_reference TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE compliance_checks ADD COLUMN available_evidence TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE compliance_checks ADD COLUMN missing_evidence TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE compliance_checks ADD COLUMN recommended_action TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE tenders ADD COLUMN analysis_metadata_json TEXT NOT NULL DEFAULT ''",
];

for (const sql of MIGRATIONS) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}

export function writeAuditLog(params: {
  id: string;
  tenantId: string;
  actorUserId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
}) {
  db.prepare(
    `INSERT INTO audit_logs (id, tenant_id, actor_user_id, actor_email, action, resource_type, resource_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.id,
    params.tenantId,
    params.actorUserId,
    params.actorEmail,
    params.action,
    params.resourceType,
    params.resourceId,
    params.details,
    new Date().toISOString()
  );
}
