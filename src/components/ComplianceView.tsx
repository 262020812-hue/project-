import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileQuestion,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AlertBanner,
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Input,
  MetricCard,
  PageHeader,
  Select,
  StatusLabel,
  Tabs,
  useToast,
} from './ui';
import type {
  CompanyProfile,
  ComplianceCheck,
  ComplianceStatus,
  LanguageCode,
  Tender,
} from '../types/domain';

interface ComplianceViewProps {
  language: LanguageCode;
  tender: Tender;
  profiles: CompanyProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  compliance: ComplianceCheck[];
  onRefresh: () => Promise<void>;
}

type ComplianceFilterTab =
  | 'ALL'
  | 'SUPPORTED'
  | 'MISSING_EVIDENCE'
  | 'MANUAL_REVIEW'
  | 'NOT_FOUND';

function isNotFoundInTender(row: ComplianceCheck): boolean {
  const hay = `${row.requirementText} ${row.sourceReference || ''} ${row.gapSummary}`.toLowerCase();
  return hay.includes('not found in document') || hay.includes('not stated');
}

function getStatusTone(status: ComplianceStatus) {
  if (status === 'MET') return 'success' as const;
  if (status === 'MISSING' || status === 'EXPIRING_SOON') return 'danger' as const;
  return 'warning' as const;
}

function getStatusDisplayLabel(row: ComplianceCheck): string {
  if (isNotFoundInTender(row)) return 'Not Found in Tender';
  if (row.status === 'MET') return 'Supported by Evidence';
  if (row.status === 'MISSING') return 'Missing Company Evidence';
  if (row.status === 'EXPIRING_SOON') return 'Expiring / Invalid Certificate';
  if (row.status === 'PARTIAL') return 'Partial / Below Threshold';
  return 'Manual Verification Required';
}

export const ComplianceView: React.FC<ComplianceViewProps> = ({
  language,
  tender,
  profiles,
  activeProfileId,
  onSelectProfile,
  compliance,
  onRefresh,
}) => {
  const t = TRANSLATIONS[language];
  const { pushToast } = useToast();
  const [running, setRunning] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [filterTab, setFilterTab] = useState<ComplianceFilterTab>('ALL');
  const [search, setSearch] = useState('');
  const [reviewRow, setReviewRow] = useState<ComplianceCheck | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [statusInput, setStatusInput] = useState<ComplianceStatus>('MET');

  const handleRunCheck = async () => {
    if (!activeProfileId) return;
    setRunning(true);
    try {
      await apiFetch(`/api/tenders/${tender.id}/compliance/run`, {
        method: 'POST',
        body: JSON.stringify({ profileId: activeProfileId }),
      });
      await onRefresh();
      pushToast({
        tone: 'success',
        title: 'Compliance Matrix Evaluated',
        description: 'Matched extracted tender requirements against selected company vault.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Compliance Check Failed',
        description: err instanceof Error ? err.message : 'Unable to evaluate compliance',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewRow) return;
    setSavingReview(true);
    try {
      await apiFetch(`/api/compliance/${reviewRow.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: statusInput,
          humanNote: noteInput,
          requiresHumanReview: statusInput === 'HUMAN_REVIEW_REQUIRED',
        }),
      });
      setReviewRow(null);
      setNoteInput('');
      await onRefresh();
      pushToast({
        tone: 'success',
        title: 'Review Saved',
        description: `Updated requirement status to ${statusInput.replace(/_/g, ' ')}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Review Update Failed',
        description: err instanceof Error ? err.message : 'Insufficient permission or error',
      });
    } finally {
      setSavingReview(false);
    }
  };

  const counts = useMemo(() => {
    const supported = compliance.filter((c) => c.status === 'MET' && !isNotFoundInTender(c)).length;
    const missing = compliance.filter(
      (c) => (c.status === 'MISSING' || c.status === 'EXPIRING_SOON' || c.status === 'PARTIAL') && !isNotFoundInTender(c)
    ).length;
    const manual = compliance.filter(
      (c) => c.status === 'HUMAN_REVIEW_REQUIRED' && !isNotFoundInTender(c)
    ).length;
    const notFound = compliance.filter((c) => isNotFoundInTender(c)).length;
    return { supported, missing, manual, notFound };
  }, [compliance]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return compliance.filter((c) => {
      if (filterTab === 'SUPPORTED' && (c.status !== 'MET' || isNotFoundInTender(c))) return false;
      if (
        filterTab === 'MISSING_EVIDENCE' &&
        ((c.status !== 'MISSING' && c.status !== 'EXPIRING_SOON' && c.status !== 'PARTIAL') ||
          isNotFoundInTender(c))
      )
        return false;
      if (
        filterTab === 'MANUAL_REVIEW' &&
        (c.status !== 'HUMAN_REVIEW_REQUIRED' || isNotFoundInTender(c))
      )
        return false;
      if (filterTab === 'NOT_FOUND' && !isNotFoundInTender(c)) return false;

      if (q) {
        const hay = `${c.requirementText} ${c.category} ${c.gapSummary} ${c.matchedDocumentTitle || ''} ${c.sourceReference || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [compliance, filterTab, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${tender.tenderRef} · PPR-2025 Eligibility Audit`}
        title="Compliance Engine & Eligibility Matrix"
        description="Deterministic verification separating evidence-supported criteria, missing company records, clauses requiring manual review, and fields absent from tender files."
        actions={
          <>
            <Select
              compact
              aria-label="Select company profile for compliance matching"
              value={activeProfileId}
              onChange={(e) => onSelectProfile(e.target.value)}
              className="w-full sm:w-56 font-semibold"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.companyName}
                </option>
              ))}
            </Select>

            <Button
              variant="accent"
              size="md"
              loading={running}
              disabled={!activeProfileId}
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={handleRunCheck}
            >
              {running ? 'Evaluating...' : 'Run Deterministic Compliance Check'}
            </Button>
          </>
        }
      />

      <AlertBanner variant="warning" title="Human Legal Governance Boundary">
        {t.disclaimerCompliance}
      </AlertBanner>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Supported by Evidence"
          value={counts.supported}
          tone="success"
          helper="Matched valid vault records"
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
        <MetricCard
          label="Missing / Expiring Evidence"
          value={counts.missing}
          tone={counts.missing > 0 ? 'danger' : 'default'}
          helper="Action required prior to bid"
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <MetricCard
          label="Manual Verification"
          value={counts.manual}
          tone="warning"
          helper="Subjective or ambiguous clauses"
          icon={<ShieldCheck className="w-4 h-4" />}
        />
        <MetricCard
          label="Not Found in Tender"
          value={counts.notFound}
          tone="default"
          helper="Verify original TDS/PCC annex"
          icon={<FileQuestion className="w-4 h-4" />}
        />
      </div>

      {/* Filter Tabs & Search */}
      <Card padded={false} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs<ComplianceFilterTab>
          value={filterTab}
          onChange={setFilterTab}
          tabs={[
            { id: 'ALL', label: 'All Findings', count: compliance.length },
            { id: 'SUPPORTED', label: 'Supported', count: counts.supported },
            { id: 'MISSING_EVIDENCE', label: 'Missing Evidence', count: counts.missing },
            { id: 'MANUAL_REVIEW', label: 'Manual Verification', count: counts.manual },
            { id: 'NOT_FOUND', label: 'Not Found', count: counts.notFound },
          ]}
        />
        <div className="w-full lg:w-72">
          <Input
            type="search"
            compact
            aria-label="Search compliance findings"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clause, document, or category..."
            leftIcon={<Search className="w-3.5 h-3.5" />}
          />
        </div>
      </Card>

      {/* Matrix Findings */}
      <Card padded={false} className="overflow-hidden">
        {compliance.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-5 h-5" />}
            title="No compliance matrix evaluated yet"
            description='Select your bidding company profile above and click "Run Deterministic Compliance Check" to evaluate extracted tender clauses.'
            action={
              <Button variant="accent" size="sm" onClick={handleRunCheck} disabled={!activeProfileId}>
                Run Compliance Check
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No findings in this filter"
            description="Switch tabs or clear your search query to inspect other compliance clauses."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFilterTab('ALL');
                  setSearch('');
                }}
              >
                Show All Findings
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[#0B192C]/10">
            {filtered.map((row) => (
              <div key={row.id} className="p-5 sm:p-6 space-y-3 hover:bg-[#FAF9F6]/60 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusLabel tone={getStatusTone(row.status)}>
                      {getStatusDisplayLabel(row)}
                    </StatusLabel>
                    {row.requiresHumanReview && row.status !== 'HUMAN_REVIEW_REQUIRED' && (
                      <StatusLabel tone="warning">Legal Sign-off Advised</StatusLabel>
                    )}
                    <span className="text-xs font-mono text-[#0B192C]/60">
                      {row.category} · Risk: {row.riskLevel}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      setReviewRow(row);
                      setStatusInput(row.status);
                      setNoteInput(row.humanNote || '');
                    }}
                  >
                    Human Review / Override
                  </Button>
                </div>

                <div>
                  <p className="text-sm font-semibold text-[#0B192C]">{row.requirementText}</p>
                  <p className="text-xs text-[#0B192C]/75 leading-relaxed mt-1">
                    <strong className="text-[#0B192C]">Assignment Rationale:</strong> {row.gapSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-[#FAF9F6] border border-[#0B192C]/10 rounded-lg p-3.5">
                  <div>
                    <p className="text-[11px] font-semibold text-[#0B192C]/55">Available Evidence</p>
                    <p className="text-[#0B192C] mt-0.5 leading-snug">
                      {row.availableEvidence || row.matchedDocumentTitle || 'None matched'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#0B192C]/55">Missing Evidence</p>
                    <p
                      className={`mt-0.5 leading-snug ${
                        row.status === 'MISSING' || row.status === 'EXPIRING_SOON'
                          ? 'text-[#B91C1C] font-medium'
                          : 'text-[#0B192C]'
                      }`}
                    >
                      {row.missingEvidence || 'None'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#0B192C]/55">Source & Verification</p>
                    <p className="font-mono text-[11px] text-[#0B192C] mt-0.5">
                      {row.sourceReference || 'Tender extraction'}
                    </p>
                    <p className="text-[11px] text-[#B45309] mt-0.5">
                      {row.requiresHumanReview ? 'Needs manual check' : 'Evidence verified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#0B192C]/55">Recommended Next Action</p>
                    <p className="text-[#0B192C] mt-0.5 leading-snug">
                      {row.recommendedAction || 'Assign coordinator sign-off.'}
                    </p>
                  </div>
                </div>

                {(row.matchedDocumentTitle || row.reviewedBy || row.humanNote) && (
                  <div className="text-xs text-[#0B192C]/65 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      Matched Vault Doc:{' '}
                      <strong className="text-[#0B192C]">
                        {row.matchedDocumentTitle || 'None matched'}
                      </strong>
                    </span>
                    {row.reviewedBy && <span>· Reviewed by {row.reviewedBy}</span>}
                    {row.humanNote && <span className="italic">· Note: “{row.humanNote}”</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Human Legal Review Drawer */}
      <Drawer
        open={Boolean(reviewRow)}
        onClose={() => setReviewRow(null)}
        title="Human Review & Compliance Override"
        subtitle={reviewRow?.sourceReference || 'Manual legal & bid director sign-off'}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setReviewRow(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="compliance-review-form"
              variant="primary"
              size="sm"
              loading={savingReview}
            >
              Save Approval
            </Button>
          </>
        }
      >
        {reviewRow && (
          <form id="compliance-review-form" onSubmit={handleSaveReview} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10 text-xs space-y-1">
              <p className="font-semibold text-[#0B192C]">{reviewRow.requirementText}</p>
              <p className="text-[#0B192C]/70">{reviewRow.gapSummary}</p>
            </div>

            <Field label="Reviewed Compliance Status" htmlFor="comp-review-status">
              <Select
                id="comp-review-status"
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value as ComplianceStatus)}
              >
                <option value="MET">MET (Verified by Human)</option>
                <option value="PARTIAL">PARTIAL (Below Threshold)</option>
                <option value="MISSING">MISSING (Document Required)</option>
                <option value="EXPIRING_SOON">EXPIRING SOON</option>
                <option value="HUMAN_REVIEW_REQUIRED">HUMAN REVIEW REQUIRED</option>
              </Select>
            </Field>

            <Field
              label="Reviewer Justification & Audit Note"
              htmlFor="comp-review-note"
              hint="Recorded in tenant audit trail with your name and timestamp."
            >
              <Input
                id="comp-review-note"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="e.g. Verified original bank solvency letter with branch manager"
              />
            </Field>
          </form>
        )}
      </Drawer>
    </div>
  );
};
