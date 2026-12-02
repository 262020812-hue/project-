import type {
  BOQComputedSummary,
  ChecklistStatus,
  ExtractedRequirement,
  RequirementCategory,
  Tender,
  TenderFile,
} from '../types/domain';

export type AnalysisAreaId =
  | 'overview'
  | 'eligibility'
  | 'technical'
  | 'financial'
  | 'experience'
  | 'mandatory_docs'
  | 'bid_security'
  | 'performance_security'
  | 'deadlines'
  | 'submission'
  | 'evaluation'
  | 'boq';

export interface AnalysisAreaDefinition {
  id: AnalysisAreaId;
  order: number;
  title: string;
  shortTitle: string;
  description: string;
  categories: RequirementCategory[];
}

export const ANALYSIS_AREAS: AnalysisAreaDefinition[] = [
  {
    id: 'overview',
    order: 1,
    title: 'Tender Overview',
    shortTitle: 'Overview',
    description: 'Core identification, procuring entity, procurement method, and project scope.',
    categories: [],
  },
  {
    id: 'eligibility',
    order: 2,
    title: 'Eligibility Criteria',
    shortTitle: 'Eligibility',
    description: 'Legal capacity, e-GP registration, nationality, and debarment clauses.',
    categories: ['ELIGIBILITY'],
  },
  {
    id: 'technical',
    order: 3,
    title: 'Technical Requirements',
    shortTitle: 'Technical',
    description: 'Specifications, equipment, key personnel, and workmanship standards.',
    categories: ['TECHNICAL'],
  },
  {
    id: 'financial',
    order: 4,
    title: 'Financial Requirements',
    shortTitle: 'Financial',
    description: 'Average annual turnover, liquid assets, and bank credit line thresholds.',
    categories: ['FINANCIAL'],
  },
  {
    id: 'experience',
    order: 5,
    title: 'Experience Requirements',
    shortTitle: 'Experience',
    description: 'Similar completed contracts, years in business, and completion certificates.',
    categories: ['EXPERIENCE'],
  },
  {
    id: 'mandatory_docs',
    order: 6,
    title: 'Mandatory Documents',
    shortTitle: 'Mandatory Docs',
    description: 'Trade License, e-TIN, VAT/BIN, audit reports, and manufacturer authorizations.',
    categories: ['REQUIRED_DOCUMENT'],
  },
  {
    id: 'bid_security',
    order: 7,
    title: 'Bid Security',
    shortTitle: 'Bid Security',
    description: 'Tender security amount, acceptable instruments (Pay Order / BG), and validity period.',
    categories: ['SECURITY'],
  },
  {
    id: 'performance_security',
    order: 8,
    title: 'Performance Security',
    shortTitle: 'Perf. Security',
    description: 'Post-award NOA performance guarantee rate and retention terms.',
    categories: ['SECURITY'],
  },
  {
    id: 'deadlines',
    order: 9,
    title: 'Important Deadlines',
    shortTitle: 'Deadlines',
    description: 'Publication date, clarification cutoffs, tender closing, and opening schedule.',
    categories: [],
  },
  {
    id: 'submission',
    order: 10,
    title: 'Submission Instructions',
    shortTitle: 'Submission',
    description: 'e-GP / sealed envelope procedures, bid validity, and signatory instructions.',
    categories: ['SUBMISSION'],
  },
  {
    id: 'evaluation',
    order: 11,
    title: 'Evaluation Criteria',
    shortTitle: 'Evaluation',
    description: 'Responsiveness checks, technical scoring, and award criteria under PPR-2025.',
    categories: ['EVALUATION'],
  },
  {
    id: 'boq',
    order: 12,
    title: 'BOQ Information',
    shortTitle: 'BOQ',
    description: 'Bill of Quantities clauses, extracted schedule items, and costing linkage.',
    categories: ['BOQ'],
  },
];

export const NOT_FOUND_TEXT = 'Not found in document';

export function readMetaValue(
  tender: Tender,
  key: string,
  fallback?: string | number | null
): string {
  const metaVal = tender.analysisMetadata?.[key];
  if (metaVal !== undefined && metaVal !== null && String(metaVal).trim() !== '') {
    return String(metaVal).trim();
  }
  if (fallback !== undefined && fallback !== null && String(fallback).trim() !== '') {
    return String(fallback).trim();
  }
  return NOT_FOUND_TEXT;
}

export function isValueMissing(value: string | null | undefined): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return (
    normalized === '' ||
    normalized === 'not found in document' ||
    normalized === 'not stated' ||
    normalized === 'n/a'
  );
}

export function filterAreaRequirements(
  areaId: AnalysisAreaId,
  requirements: ExtractedRequirement[]
): ExtractedRequirement[] {
  if (areaId === 'bid_security') {
    return requirements.filter((r) => {
      if (r.category !== 'SECURITY') return false;
      const text = `${r.requirementText} ${r.excerpt}`.toLowerCase();
      return !text.includes('performance security') && !text.includes('performance guarantee');
    });
  }
  if (areaId === 'performance_security') {
    return requirements.filter((r) => {
      if (r.category !== 'SECURITY') return false;
      const text = `${r.requirementText} ${r.excerpt}`.toLowerCase();
      return text.includes('performance') || text.includes('noa');
    });
  }
  const def = ANALYSIS_AREAS.find((a) => a.id === areaId);
  if (!def || def.categories.length === 0) return [];
  return requirements.filter((r) => def.categories.includes(r.category));
}

export interface ChecklistProgressStats {
  total: number;
  reviewed: number;
  available: number;
  missing: number;
  needsReview: number;
  pending: number;
  verifiedClauses: number;
  completionPct: number;
}

export function computeChecklistProgress(
  requirements: ExtractedRequirement[],
  draft?: Record<string, { status: ChecklistStatus; note: string }>
): ChecklistProgressStats {
  const total = requirements.length;
  let available = 0;
  let missing = 0;
  let needsReview = 0;
  let pending = 0;
  let verifiedClauses = 0;

  for (const r of requirements) {
    const status = draft?.[r.id]?.status ?? r.checklistStatus ?? 'PENDING';
    if (status === 'AVAILABLE') available += 1;
    else if (status === 'MISSING') missing += 1;
    else if (status === 'NEEDS_REVIEW') needsReview += 1;
    else pending += 1;

    if (r.verificationStatus === 'VERIFIED') verifiedClauses += 1;
  }

  const reviewed = available + missing + needsReview;
  const completionPct = total === 0 ? 0 : Math.round((reviewed / total) * 100);

  return {
    total,
    reviewed,
    available,
    missing,
    needsReview,
    pending,
    verifiedClauses,
    completionPct,
  };
}

export interface StructuredAreaSnapshot {
  area: AnalysisAreaDefinition;
  requirements: ExtractedRequirement[];
  keyFacts: Array<{ label: string; value: string; isMissing: boolean }>;
  totalItemsCount: number;
}

export function buildAllAnalysisAreas(params: {
  tender: Tender;
  files: TenderFile[];
  requirements: ExtractedRequirement[];
  boqSummary?: BOQComputedSummary | null;
}): StructuredAreaSnapshot[] {
  const { tender, files, requirements, boqSummary } = params;

  return ANALYSIS_AREAS.map((area) => {
    const reqs = filterAreaRequirements(area.id, requirements);
    let keyFacts: Array<{ label: string; value: string; isMissing: boolean }> = [];

    if (area.id === 'overview') {
      const title = readMetaValue(tender, 'title', tender.title);
      const tenderRef = readMetaValue(tender, 'tenderRef', tender.tenderRef);
      const entity = readMetaValue(tender, 'procuringEntity', tender.procuringEntity);
      const location = readMetaValue(tender, 'projectLocation', tender.district);
      const estVal = readMetaValue(
        tender,
        'estimatedValueText',
        tender.estimatedValueBdt ? `BDT ${tender.estimatedValueBdt.toLocaleString()}` : null
      );
      const scope = readMetaValue(tender, 'summary', tender.summary);
      keyFacts = [
        { label: 'Tender Title', value: title, isMissing: isValueMissing(title) },
        { label: 'Tender / e-GP ID', value: tenderRef, isMissing: isValueMissing(tenderRef) },
        { label: 'Procuring Organization', value: entity, isMissing: isValueMissing(entity) },
        { label: 'Procurement Method & Category', value: `${tender.procurementMethod} · ${tender.category}`, isMissing: false },
        { label: 'Project Location', value: location, isMissing: isValueMissing(location) },
        { label: 'Estimated Value', value: estVal, isMissing: isValueMissing(estVal) },
        { label: 'Indexed Source Files', value: `${files.length} document(s)`, isMissing: files.length === 0 },
        { label: 'Scope Summary', value: scope, isMissing: isValueMissing(scope) },
      ];
    } else if (area.id === 'bid_security') {
      const bidSec = readMetaValue(
        tender,
        'bidSecurityText',
        tender.tenderSecurityBdt ? `BDT ${tender.tenderSecurityBdt.toLocaleString()}` : null
      );
      keyFacts = [
        { label: 'Required Bid / Tender Security', value: bidSec, isMissing: isValueMissing(bidSec) },
      ];
    } else if (area.id === 'performance_security') {
      const perfSec = readMetaValue(
        tender,
        'performanceSecurityText',
        tender.performanceSecurityPct !== null ? `${tender.performanceSecurityPct}% of Contract Price` : null
      );
      keyFacts = [
        { label: 'Performance Security Rate', value: perfSec, isMissing: isValueMissing(perfSec) },
      ];
    } else if (area.id === 'deadlines') {
      const subDeadline = readMetaValue(
        tender,
        'submissionDeadline',
        tender.submissionDeadline ? tender.submissionDeadline.slice(0, 16).replace('T', ' ') : null
      );
      const pubDate = tender.publicationDate || NOT_FOUND_TEXT;
      const daysLeft = tender.submissionDeadline
        ? Math.ceil((Date.parse(tender.submissionDeadline) - Date.now()) / 86_400_000)
        : null;
      keyFacts = [
        { label: 'Publication Date', value: pubDate, isMissing: isValueMissing(pubDate) },
        { label: 'Submission Deadline', value: subDeadline, isMissing: isValueMissing(subDeadline) },
        {
          label: 'Days Remaining',
          value:
            daysLeft !== null && Number.isFinite(daysLeft)
              ? daysLeft >= 0
                ? `${daysLeft} day(s) remaining`
                : `Closed ${Math.abs(daysLeft)} day(s) ago`
              : NOT_FOUND_TEXT,
          isMissing: daysLeft === null || !Number.isFinite(daysLeft),
        },
      ];
    } else if (area.id === 'submission') {
      const instr = readMetaValue(tender, 'submissionInstructions');
      keyFacts = [
        { label: 'Submission Instructions', value: instr, isMissing: isValueMissing(instr) },
      ];
    } else if (area.id === 'evaluation') {
      const evalSum = readMetaValue(tender, 'evaluationSummary');
      keyFacts = [
        { label: 'Evaluation Methodology', value: evalSum, isMissing: isValueMissing(evalSum) },
      ];
    } else if (area.id === 'boq') {
      const lineCount = boqSummary?.lines.length ?? 0;
      keyFacts = [
        {
          label: 'Extracted / Active BOQ Line Items',
          value: lineCount > 0 ? `${lineCount} priced/scheduled line item(s)` : NOT_FOUND_TEXT,
          isMissing: lineCount === 0,
        },
        {
          label: 'Current Quoted Bid Total (BOQ Model)',
          value:
            boqSummary && lineCount > 0
              ? `${boqSummary.currency} ${Number(boqSummary.finalQuotedBidPrice).toLocaleString()}`
              : 'No BOQ pricing saved yet',
          isMissing: !boqSummary || lineCount === 0,
        },
      ];
    }

    const totalItemsCount =
      reqs.length > 0 ? reqs.length : keyFacts.filter((f) => !f.isMissing).length;

    return {
      area,
      requirements: reqs,
      keyFacts,
      totalItemsCount,
    };
  });
}
