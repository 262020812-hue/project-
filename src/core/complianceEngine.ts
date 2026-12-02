import Decimal from 'decimal.js';
import type {
  CompanyDocument,
  CompanyProfile,
  ComplianceCheck,
  ComplianceStatus,
  DocumentCategory,
  ExtractedRequirement,
} from '../types/domain';

const AMBIGUOUS_PATTERNS = [
  /satisfactory|appropriate|similar nature|equivalent|as deemed|discretion|subject to|may require|reasonable/i,
  /joint venture|jvca|consortium/i,
];

function inferDocCategory(req: ExtractedRequirement): DocumentCategory | null {
  if (req.requiredDocCategory) return req.requiredDocCategory;
  const text = `${req.requirementText} ${req.excerpt}`.toLowerCase();
  if (text.includes('trade license') || text.includes('ট্রেড লাইসেন্স')) return 'TRADE_LICENSE';
  if (text.includes('tin') || text.includes('tax clearance') || text.includes('e-tin')) return 'TIN';
  if (text.includes('vat') || text.includes('bin') || text.includes('ভ্যাট')) return 'VAT_BIN';
  if (text.includes('audit') || text.includes('turnover') || text.includes('financial statement'))
    return 'AUDIT_REPORT';
  if (text.includes('liquid asset') || text.includes('solvency') || text.includes('credit line'))
    return 'SOLVENCY';
  if (text.includes('bank guarantee') || text.includes('tender security') || text.includes('pay order'))
    return 'BANK_GUARANTEE';
  if (text.includes('completion certificate') || text.includes('experience') || text.includes('work order'))
    return 'EXPERIENCE_CERT';
  if (text.includes('manufacturer') || text.includes('authorization')) return 'MAL';
  if (text.includes('engineer') || text.includes('personnel') || text.includes('cv')) return 'PERSONNEL';
  if (text.includes('equipment') || text.includes('machinery')) return 'EQUIPMENT';
  return null;
}

export function daysUntil(dateIso: string | null, referenceIso: string): number | null {
  if (!dateIso) return null;
  const target = Date.parse(dateIso);
  const ref = Date.parse(referenceIso);
  if (Number.isNaN(target) || Number.isNaN(ref)) return null;
  return Math.floor((target - ref) / (1000 * 60 * 60 * 24));
}

export function evaluateComplianceMatrix(params: {
  tenantId: string;
  tenderId: string;
  submissionDeadline: string;
  requirements: ExtractedRequirement[];
  profile: CompanyProfile;
  documents: CompanyDocument[];
  referenceNowIso?: string;
}): Omit<ComplianceCheck, 'id'>[] {
  const nowIso = params.referenceNowIso ?? new Date().toISOString();
  const profileDocs = params.documents.filter((d) => d.profileId === params.profile.id);

  return params.requirements
    .filter((req) => req.verificationStatus !== 'REJECTED')
    .map((req) => {
      const targetDocCat = inferDocCategory(req);
      const matchingDocs = targetDocCat
        ? profileDocs.filter((d) => d.category === targetDocCat)
        : [];
      const primaryDoc = matchingDocs[0] ?? null;

      const isAmbiguous =
        req.verificationStatus === 'AMBIGUOUS_HUMAN_REVIEW' ||
        req.confidence === 'LOW' ||
        AMBIGUOUS_PATTERNS.some((rx) => rx.test(req.requirementText));

      let status: ComplianceStatus = 'HUMAN_REVIEW_REQUIRED';
      let gapSummary = '';
      let riskLevel: ComplianceCheck['riskLevel'] = 'MEDIUM';
      let requiresHumanReview = true;

      // 1. Financial numeric threshold checks (never declare automatic legal eligibility)
      if (req.category === 'FINANCIAL' && req.numericThresholdBdt && req.numericThresholdBdt > 0) {
        const threshold = new Decimal(req.numericThresholdBdt);
        const textLower = req.requirementText.toLowerCase();

        if (textLower.includes('liquid') || textLower.includes('credit')) {
          const available = new Decimal(params.profile.liquidAssetsBdt).plus(
            params.profile.creditLineBdt
          );
          if (available.gte(threshold)) {
            status = isAmbiguous ? 'HUMAN_REVIEW_REQUIRED' : 'MET';
            gapSummary = `Declared liquid assets + credit line (BDT ${available.toFixed(0)}) meets threshold (BDT ${threshold.toFixed(0)}). Human verification against bank certificate required.`;
            riskLevel = isAmbiguous ? 'MEDIUM' : 'LOW';
          } else {
            const shortfall = threshold.minus(available);
            status = 'MISSING';
            gapSummary = `Shortfall of BDT ${shortfall.toFixed(0)} against stated liquid asset threshold (BDT ${threshold.toFixed(0)}).`;
            riskLevel = 'CRITICAL';
          }
        } else if (textLower.includes('turnover')) {
          const turnover = new Decimal(params.profile.avgAnnualTurnoverBdt);
          if (turnover.gte(threshold)) {
            status = isAmbiguous ? 'HUMAN_REVIEW_REQUIRED' : 'MET';
            gapSummary = `Avg annual turnover (BDT ${turnover.toFixed(0)}) meets threshold (BDT ${threshold.toFixed(0)}). Verify audited financial year window.`;
            riskLevel = isAmbiguous ? 'MEDIUM' : 'LOW';
          } else {
            const shortfall = threshold.minus(turnover);
            status = 'MISSING';
            gapSummary = `Annual turnover shortfall of BDT ${shortfall.toFixed(0)} vs required BDT ${threshold.toFixed(0)}.`;
            riskLevel = 'CRITICAL';
          }
        }
      } else if (req.category === 'EXPERIENCE' && req.numericThresholdBdt && req.numericThresholdBdt > 0) {
        const threshold = new Decimal(req.numericThresholdBdt);
        const qualifyingExp = params.profile.experiences.filter((exp) =>
          new Decimal(exp.contractValueBdt).gte(threshold)
        );
        if (qualifyingExp.length > 0 && primaryDoc) {
          status = 'HUMAN_REVIEW_REQUIRED';
          gapSummary = `${qualifyingExp.length} historical project(s) meet value >= BDT ${threshold.toFixed(0)} (${qualifyingExp[0].projectTitle}). Requires human review for "similar nature" match.`;
          riskLevel = 'MEDIUM';
          requiresHumanReview = true;
        } else if (qualifyingExp.length > 0) {
          status = 'PARTIAL';
          gapSummary = `Profile lists qualifying contract value (${qualifyingExp[0].projectTitle}), but verified completion certificate is missing in Document Vault.`;
          riskLevel = 'HIGH';
        } else {
          status = 'MISSING';
          gapSummary = `No recorded single contract in profile >= BDT ${threshold.toFixed(0)}. Check JVCA partner eligibility.`;
          riskLevel = 'CRITICAL';
        }
      } else if (targetDocCat) {
        if (!primaryDoc) {
          status = 'MISSING';
          gapSummary = `Required ${targetDocCat.replace(/_/g, ' ')} document not found in ${params.profile.companyName} vault.`;
          riskLevel = req.isMandatory ? 'CRITICAL' : 'HIGH';
        } else {
          const daysToDeadline = daysUntil(primaryDoc.expiryDate, params.submissionDeadline);
          const daysFromNow = daysUntil(primaryDoc.expiryDate, nowIso);

          if (daysFromNow !== null && daysFromNow < 0) {
            status = 'MISSING';
            gapSummary = `Vault document "${primaryDoc.title}" expired on ${primaryDoc.expiryDate}. Renewal mandatory before submission.`;
            riskLevel = 'CRITICAL';
          } else if (daysToDeadline !== null && daysToDeadline < 0) {
            status = 'EXPIRING_SOON';
            gapSummary = `"${primaryDoc.title}" expires (${primaryDoc.expiryDate}) BEFORE tender deadline (${params.submissionDeadline.slice(0, 10)}).`;
            riskLevel = 'CRITICAL';
          } else if (daysFromNow !== null && daysFromNow <= 45) {
            status = 'EXPIRING_SOON';
            gapSummary = `"${primaryDoc.title}" expires in ${daysFromNow} days (${primaryDoc.expiryDate}). Verify tender validity margin (e.g., +28 days under PPR-2025 TDS).`;
            riskLevel = 'HIGH';
          } else if (!primaryDoc.verified || isAmbiguous) {
            status = 'HUMAN_REVIEW_REQUIRED';
            gapSummary = `Matched "${primaryDoc.title}" (${primaryDoc.documentNumber}). ${!primaryDoc.verified ? 'Document unverified in vault. ' : ''}${isAmbiguous ? 'Requirement wording flagged for human legal review.' : ''}`;
            riskLevel = 'MEDIUM';
          } else {
            status = 'MET';
            gapSummary = `Matched verified "${primaryDoc.title}" (${primaryDoc.documentNumber}). Final legal responsiveness remains subject to human sign-off.`;
            riskLevel = 'LOW';
            requiresHumanReview = false;
          }
        }
      } else {
        // Non-document technical, evaluation, or submission rules always require human review
        status = 'HUMAN_REVIEW_REQUIRED';
        gapSummary =
          'Technical, evaluation, or procedural clause requires human verification against tender specification.';
        riskLevel = req.isMandatory ? 'MEDIUM' : 'LOW';
        requiresHumanReview = true;
      }

      const sourceReference = `${req.sourceFilename} · Page ${req.pageNumber}`;
      let availableEvidence = primaryDoc
        ? `${primaryDoc.title} (${primaryDoc.documentNumber}, ${primaryDoc.verified ? 'Verified' : 'Unverified'})`
        : 'No matching document uploaded in vault';
      let missingEvidence = primaryDoc ? 'None' : `Missing ${targetDocCat ? targetDocCat.replace(/_/g, ' ') : 'supporting evidence'}`;
      let recommendedAction = 'Proceed with human coordinator sign-off.';

      if (status === 'MET') {
        missingEvidence = 'None';
        recommendedAction = 'Include verified copy in e-GP submission package.';
      } else if (status === 'EXPIRING_SOON') {
        missingEvidence = `Renewed document extending past tender validity (+28d after ${params.submissionDeadline.slice(0, 10)})`;
        recommendedAction = 'Initiate immediate renewal with issuing authority/bank before submission.';
      } else if (status === 'MISSING') {
        availableEvidence = primaryDoc && primaryDoc.expiryDate ? `Expired record: ${primaryDoc.title} (${primaryDoc.expiryDate})` : 'None found in profile';
        missingEvidence = gapSummary;
        recommendedAction = 'Obtain valid document or confirm Joint Venture (JVCA) partner qualification before bidding.';
      } else if (status === 'PARTIAL') {
        missingEvidence = 'Verified completion certificate PDF in Document Vault';
        recommendedAction = 'Upload signed completion certificate from procuring entity to Document Vault.';
      } else {
        recommendedAction = 'Assign legal/technical reviewer to confirm wording against TDS before Go decision.';
      }

      return {
        tenantId: params.tenantId,
        tenderId: params.tenderId,
        profileId: params.profile.id,
        requirementId: req.id,
        requirementText: req.requirementText,
        category: req.category,
        status,
        matchedDocumentId: primaryDoc?.id ?? null,
        matchedDocumentTitle: primaryDoc?.title ?? null,
        sourceReference,
        availableEvidence,
        missingEvidence,
        recommendedAction,
        gapSummary,
        riskLevel,
        requiresHumanReview,
        reviewedBy: null,
        reviewedAt: null,
        humanNote: '',
      };
    });
}
