export type PlanTier = 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';

export type WorkspaceRole =
  | 'OWNER'
  | 'ADMIN'
  | 'BID_MANAGER'
  | 'ESTIMATOR'
  | 'REVIEWER'
  | 'VIEWER';

export type LanguageCode = 'en' | 'bn';

export type TenderCategory = 'WORKS' | 'GOODS' | 'SERVICES' | 'CONSULTING';

export type TenderStatus =
  | 'DISCOVERED'
  | 'EVALUATING'
  | 'GO'
  | 'NO_GO'
  | 'PREPARING'
  | 'SUBMITTED'
  | 'ARCHIVED';

export type RequirementCategory =
  | 'ELIGIBILITY'
  | 'EXPERIENCE'
  | 'FINANCIAL'
  | 'TECHNICAL'
  | 'REQUIRED_DOCUMENT'
  | 'SECURITY'
  | 'EVALUATION'
  | 'BOQ'
  | 'SUBMISSION';

export type VerificationStatus =
  | 'UNVERIFIED'
  | 'VERIFIED'
  | 'AMBIGUOUS_HUMAN_REVIEW'
  | 'REJECTED';

export type ChecklistStatus =
  | 'PENDING'
  | 'AVAILABLE'
  | 'MISSING'
  | 'NEEDS_REVIEW';

export type DocumentCategory =
  | 'TRADE_LICENSE'
  | 'TIN'
  | 'VAT_BIN'
  | 'AUDIT_REPORT'
  | 'EXPERIENCE_CERT'
  | 'SOLVENCY'
  | 'BANK_GUARANTEE'
  | 'MAL'
  | 'PERSONNEL'
  | 'EQUIPMENT'
  | 'OTHER';

export type ComplianceStatus =
  | 'MET'
  | 'PARTIAL'
  | 'MISSING'
  | 'EXPIRING_SOON'
  | 'HUMAN_REVIEW_REQUIRED';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: PlanTier;
  aiCreditsLimit: number;
  aiCreditsUsed: number;
  maxProfiles: number;
  maxSeats: number;
  onboardingCompleted: boolean;
  preferredCategories: TenderCategory[];
  preferredDistricts: string[];
  createdAt: string;
}

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  language: LanguageCode;
  createdAt: string;
}

export interface TenantMembership {
  id: string;
  tenantId: string;
  tenantName: string;
  plan: PlanTier;
  userId: string;
  email: string;
  fullName: string;
  role: WorkspaceRole;
  createdAt: string;
}

export interface CompanyExperienceRecord {
  id: string;
  projectTitle: string;
  clientEntity: string;
  contractValueBdt: number;
  completionDate: string;
  category: TenderCategory;
  certificateRef: string;
}

export interface CompanyPersonnelRecord {
  id: string;
  name: string;
  designation: string;
  qualification: string;
  yearsExperience: number;
}

export interface CompanyEquipmentRecord {
  id: string;
  name: string;
  modelOrCapacity: string;
  quantity: number;
  ownership: 'OWNED' | 'LEASED';
}

export interface CompanyProfile {
  id: string;
  tenantId: string;
  companyName: string;
  businessCategory: string;
  registrationType: string;
  eGpId: string;
  tinNumber: string;
  vatBinNumber: string;
  tradeLicenseNo: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
  yearsExperience: number;
  avgAnnualTurnoverBdt: number;
  liquidAssetsBdt: number;
  creditLineBdt: number;
  experiences: CompanyExperienceRecord[];
  personnel: CompanyPersonnelRecord[];
  equipment: CompanyEquipmentRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface CompanyDocument {
  id: string;
  tenantId: string;
  profileId: string;
  title: string;
  category: DocumentCategory;
  documentNumber: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string | null;
  sensitivity: 'STANDARD' | 'RESTRICTED';
  verified: boolean;
  fileName: string;
  notes: string;
  createdAt: string;
}

export interface Tender {
  id: string;
  tenantId: string;
  tenderRef: string;
  sourceType: 'MANUAL_UPLOAD' | 'PUBLIC_REFERENCE';
  sourceNote: string;
  title: string;
  procuringEntity: string;
  ministryOrAgency: string;
  category: TenderCategory;
  procurementMethod: string;
  district: string;
  estimatedValueBdt: number | null;
  tenderSecurityBdt: number | null;
  performanceSecurityPct: number | null;
  publicationDate: string;
  submissionDeadline: string;
  status: TenderStatus;
  watchlisted: boolean;
  bidNoBidScore: number | null;
  bidNoBidRationale: string;
  summary: string;
  analysisMetadata?: Record<string, string | number | null>;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedDocumentPage {
  page: number;
  text: string;
}

export interface TenderFile {
  id: string;
  tenantId: string;
  tenderId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number;
  pages: ParsedDocumentPage[];
  ocrUsed: boolean;
  uploadedBy: string;
  createdAt: string;
}

export interface ExtractedRequirement {
  id: string;
  tenantId: string;
  tenderId: string;
  category: RequirementCategory;
  requirementText: string;
  thresholdValue: string;
  numericThresholdBdt: number | null;
  requiredDocCategory: DocumentCategory | null;
  isMandatory: boolean;
  sourceFilename: string;
  pageNumber: number;
  excerpt: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  verificationStatus: VerificationStatus;
  checklistStatus?: ChecklistStatus;
  checklistNote?: string;
  createdAt: string;
}

export interface ComplianceCheck {
  id: string;
  tenantId: string;
  tenderId: string;
  profileId: string;
  requirementId: string;
  requirementText: string;
  category: RequirementCategory;
  status: ComplianceStatus;
  matchedDocumentId: string | null;
  matchedDocumentTitle: string | null;
  sourceReference?: string;
  availableEvidence?: string;
  missingEvidence?: string;
  recommendedAction?: string;
  gapSummary: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  requiresHumanReview: boolean;
  reviewedBy: string | null;
  reviewedAt: string | null;
  humanNote: string;
}

export interface BOQLineItem {
  id: string;
  itemNo: string;
  description: string;
  unit: string;
  quantity: number;
  materialUnitCost: number;
  labourUnitCost: number;
  equipmentUnitCost: number;
  transportUnitCost: number;
  supplierQuoteRef?: string;
}

export interface BOQAssumptions {
  currency: 'BDT' | 'USD';
  overheadPct: number;
  contingencyPct: number;
  vatPct: number;
  aitPct: number;
  profitMarginPct: number;
}

export interface BOQComputedLineItem extends BOQLineItem {
  directUnitCost: string;
  directTotalCost: string;
  quotedUnitRate: string;
  quotedLineTotal: string;
}

export interface BOQScenarioResult {
  name: string;
  profitMarginPct: string;
  overheadPct: string;
  contingencyPct: string;
  quotedBidTotal: string;
  netProfitAmount: string;
  effectiveMarginOnBidPct: string;
}

export interface BOQComputedSummary {
  currency: 'BDT' | 'USD';
  totalMaterialCost: string;
  totalLabourCost: string;
  totalEquipmentCost: string;
  totalTransportCost: string;
  totalDirectCost: string;
  overheadAmount: string;
  contingencyAmount: string;
  baseCostWithOverhead: string;
  profitAmount: string;
  netBidBeforeTaxes: string;
  vatAmount: string;
  aitAmount: string;
  finalQuotedBidPrice: string;
  grossMarginPct: string;
  lines: BOQComputedLineItem[];
  scenarios: BOQScenarioResult[];
  formulas: string[];
}

export interface BidSection {
  id: string;
  title: string;
  content: string;
  groundedSources: string[];
  isAiDraft: boolean;
  requiresHumanReview: boolean;
  lastEditedBy: string;
  updatedAt: string;
}

export interface BidProposal {
  id: string;
  tenantId: string;
  tenderId: string;
  profileId: string;
  title: string;
  approvalStatus: 'DRAFT' | 'IN_REVIEW' | 'APPROVED_FOR_EXPORT';
  approvedBy: string | null;
  approvedAt: string | null;
  sections: BidSection[];
  updatedAt: string;
}

export interface BidVersion {
  id: string;
  proposalId: string;
  versionNumber: number;
  changeNote: string;
  editorName: string;
  snapshotSections: BidSection[];
  createdAt: string;
}

export interface WorkspaceTask {
  id: string;
  tenantId: string;
  tenderId: string;
  title: string;
  assigneeName: string;
  dueDate: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  createdAt: string;
}

export interface TenderNote {
  id: string;
  tenantId: string;
  tenderId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface WorkspaceNotification {
  id: string;
  tenantId: string;
  type: 'DEADLINE' | 'EXPIRY' | 'COMPLIANCE' | 'REVIEW' | 'SYSTEM';
  title: string;
  message: string;
  relatedId: string | null;
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  actorUserId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  createdAt: string;
}

export interface BillingRecord {
  id: string;
  tenantId: string;
  plan: PlanTier;
  amountBdt: number;
  status: 'ACTIVE_FREE' | 'PENDING_GATEWAY_CONFIG' | 'INVOICE_REQUESTED';
  note: string;
  createdAt: string;
}
