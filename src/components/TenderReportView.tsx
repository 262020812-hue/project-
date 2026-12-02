import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Printer,
} from 'lucide-react';
import { apiFetch, downloadAuthorizedFile } from '../api/client';
import type { Tender } from '../types/domain';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  SectionHeader,
  Skeleton,
  StatusLabel,
  useToast,
  type StatusTone,
  type TableColumn,
} from './ui';

interface TenderReportData {
  generatedAt: string;
  disclaimer: string;
  overview: {
    tenderId: string;
    tenderRef: string;
    title: string;
    procuringEntity: string;
    location: string;
    procurementMethod: string;
    estimatedValue: string;
    submissionDeadline: string;
    summary: string;
    evaluationSummary: string;
    submissionInstructions: string;
    uploadedFilesCount: number;
    uploadedFiles: Array<{ filename: string; pageCount: number; ocrUsed: boolean }>;
  };
  eligibilityRequirements: Array<{
    id: string;
    category: string;
    requirementText: string;
    thresholdValue: string;
    isMandatory: boolean;
    sourceFilename: string;
    pageNumber: number;
    confidence: string;
    verificationStatus: string;
    checklistStatus: string;
    checklistNote: string;
  }>;
  missingDocuments: Array<{
    item: string;
    status: string;
    source: string;
    note: string;
  }>;
  complianceFindings: Array<{
    id: string;
    requirementText: string;
    category: string;
    status: string;
    riskLevel: string;
    sourceReference: string;
    availableEvidence: string;
    missingEvidence: string;
    recommendedAction: string;
    gapSummary: string;
  }>;
  deadlines: Array<{
    label: string;
    date: string;
    urgency: string;
    note: string;
  }>;
  importantRisks: Array<{
    severity: string;
    title: string;
    detail: string;
  }>;
  recommendedNextActions: string[];
}

interface TenderReportViewProps {
  tender: Tender;
}

function verificationTone(val: string): StatusTone {
  if (val === 'VERIFIED') return 'success';
  if (val === 'REJECTED' || val === 'MISSING') return 'danger';
  if (val === 'AMBIGUOUS' || val === 'MANUAL_REVIEW' || val === 'PARTIAL') return 'warning';
  return 'neutral';
}

function complianceTone(status: string): StatusTone {
  if (status === 'MET') return 'success';
  if (status === 'MISSING') return 'danger';
  if (status === 'MANUAL_REVIEW' || status === 'PARTIAL') return 'warning';
  return 'neutral';
}

export const TenderReportView: React.FC<TenderReportViewProps> = ({ tender }) => {
  const { pushToast } = useToast();
  const [report, setReport] = useState<TenderReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ report: TenderReportData }>(`/api/tenders/${tender.id}/report`);
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tender report');
    } finally {
      setLoading(false);
    }
  }, [tender.id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownload = async (format: 'md' | 'docx') => {
    try {
      await downloadAuthorizedFile(
        `/api/tenders/${tender.id}/report/export?format=${format}`,
        `Tender_Report_${tender.id}.${format}`
      );
      pushToast({
        title: `${format.toUpperCase()} report downloaded`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export report.',
        tone: 'error',
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-80" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <AlertBanner variant="error" title="Tender report unavailable">
        {error || 'Unable to generate report for this tender.'}
      </AlertBanner>
    );
  }

  const reqColumns: Array<TableColumn<TenderReportData['eligibilityRequirements'][number]>> = [
    {
      key: 'category',
      header: 'Category',
      render: (r) => <StatusLabel tone="accent">{r.category}</StatusLabel>,
    },
    {
      key: 'requirement',
      header: 'Requirement',
      className: 'min-w-[260px]',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-[#0B192C] leading-relaxed">{r.requirementText}</p>
          {r.checklistNote && (
            <p className="text-[#0B192C]/60 mt-1">Note: {r.checklistNote}</p>
          )}
        </div>
      ),
    },
    {
      key: 'citation',
      header: 'Citation',
      render: (r) => (
        <span className="font-mono text-xs whitespace-nowrap text-[#0B192C]/75">
          {r.sourceFilename} p.{r.pageNumber}
        </span>
      ),
    },
    {
      key: 'checklist',
      header: 'Checklist',
      render: (r) => (
        <StatusLabel tone={verificationTone(r.checklistStatus)}>
          {r.checklistStatus.replace(/_/g, ' ')}
        </StatusLabel>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      render: (r) => (
        <StatusLabel tone={verificationTone(r.verificationStatus)}>
          {r.verificationStatus.replace(/_/g, ' ')}
        </StatusLabel>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <PageHeader
        eyebrow={report.overview.tenderRef}
        title="Comprehensive Tender Analysis Report"
        description={`Generated ${report.generatedAt.slice(0, 16).replace('T', ' ')} UTC · ${
          report.overview.uploadedFilesCount
        } source document(s) indexed`}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => window.print()}
            >
              Print / Save PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() => handleDownload('md')}
            >
              Markdown
            </Button>
            <Button
              variant="accent"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() => handleDownload('docx')}
            >
              Download DOCX Report
            </Button>
          </div>
        }
      />

      {/* Mandatory Boundary Notice */}
      <AlertBanner variant="info" title="Human Verification & Legal Boundary">
        {report.disclaimer}
      </AlertBanner>

      {/* 1. Tender Overview */}
      <Card className="space-y-5">
        <SectionHeader
          title="1. Tender Overview"
          icon={<FileText className="w-4 h-4" />}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs pt-1">
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
            <p className="text-[#0B192C]/55">Tender Title</p>
            <p className="font-semibold text-[#0B192C] mt-1">{report.overview.title}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
            <p className="text-[#0B192C]/55">Procuring Organization</p>
            <p className="font-semibold text-[#0B192C] mt-1">{report.overview.procuringEntity}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
            <p className="text-[#0B192C]/55">Project Location</p>
            <p className="font-semibold text-[#0B192C] mt-1">{report.overview.location}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
            <p className="text-[#0B192C]/55">Procurement Method</p>
            <p className="font-semibold text-[#0B192C] mt-1">{report.overview.procurementMethod}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
            <p className="text-[#0B192C]/55">Estimated Contract Value</p>
            <p className="font-mono font-semibold text-[#0B192C] mt-1 tabular-nums">
              {report.overview.estimatedValue}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
            <p className="text-[#0B192C]/55">Submission Deadline</p>
            <p className="font-mono font-semibold text-[#B91C1C] mt-1 tabular-nums">
              {report.overview.submissionDeadline.slice(0, 16).replace('T', ' ')}
            </p>
          </div>
        </div>

        <div className="pt-2 space-y-2.5 text-xs text-[#0B192C]/85 leading-relaxed border-t border-[#0B192C]/10">
          <p>
            <strong className="text-[#0B192C]">Scope Summary:</strong> {report.overview.summary}
          </p>
          <p>
            <strong className="text-[#0B192C]">Evaluation Criteria:</strong>{' '}
            {report.overview.evaluationSummary}
          </p>
          <p>
            <strong className="text-[#0B192C]">Submission Instructions:</strong>{' '}
            {report.overview.submissionInstructions}
          </p>
        </div>
      </Card>

      {/* 2. Eligibility Requirements */}
      <Card padded={false} className="overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#0B192C]/10">
          <SectionHeader
            title={`2. Eligibility & Technical Requirements (${report.eligibilityRequirements.length})`}
            subtitle="Source-cited clauses from uploaded TDS, ITT, and BOQ sections"
          />
        </div>
        <DataTable
          columns={reqColumns}
          rows={report.eligibilityRequirements}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              title="No requirements extracted yet"
              description="Upload tender documents and run Gemini AI Extraction in Document Analysis first."
            />
          }
        />
      </Card>

      {/* 3 & 4 Split: Missing Documents & Compliance Findings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <SectionHeader
            title={`3. Missing Documents & Checklist Gaps (${report.missingDocuments.length})`}
          />
          {report.missingDocuments.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#15803D] py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>No missing documents currently flagged in checklist or compliance matrix.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#0B192C]/10">
              {report.missingDocuments.map((m, idx) => (
                <div key={idx} className="py-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel tone="danger">{m.status.replace(/_/g, ' ')}</StatusLabel>
                    <span className="font-mono text-[#0B192C]/55 truncate">{m.source}</span>
                  </div>
                  <p className="font-semibold text-[#0B192C]">{m.item}</p>
                  <p className="text-[#0B192C]/65 leading-relaxed">{m.note}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader
            title={`4. Compliance Findings (${report.complianceFindings.length})`}
          />
          {report.complianceFindings.length === 0 ? (
            <p className="text-xs text-[#0B192C]/60 py-2">
              Run the Compliance Engine against a company profile to populate gap findings here.
            </p>
          ) : (
            <div className="divide-y divide-[#0B192C]/10">
              {report.complianceFindings.map((c) => (
                <div key={c.id} className="py-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0B192C]">{c.category}</span>
                    <StatusLabel tone={complianceTone(c.status)}>
                      {c.status.replace(/_/g, ' ')} · {c.riskLevel}
                    </StatusLabel>
                  </div>
                  <p className="font-medium text-[#0B192C]">{c.requirementText}</p>
                  <p className="text-[#0B192C]/70 leading-relaxed">{c.gapSummary}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 5, 6, 7 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="space-y-4">
          <SectionHeader title="5. Deadlines & Securities" />
          <div className="space-y-2.5 text-xs">
            {report.deadlines.map((d, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[#0B192C]/60">{d.label}</p>
                  {d.urgency && (
                    <StatusLabel tone={d.urgency === 'HIGH' ? 'danger' : 'neutral'}>
                      {d.urgency}
                    </StatusLabel>
                  )}
                </div>
                <p className="font-mono font-bold text-[#0B192C] mt-1 tabular-nums">{d.date}</p>
                <p className="text-[#0B192C]/65 mt-1 leading-relaxed">{d.note}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <SectionHeader title={`6. Important Risks (${report.importantRisks.length})`} />
          {report.importantRisks.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#15803D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>No critical or high compliance risks identified.</span>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {report.importantRisks.map((rk, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-[#B91C1C]/5 border border-[#B91C1C]/20 flex gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#B91C1C]">
                      [{rk.severity}] {rk.title}
                    </p>
                    <p className="text-[#0B192C]/75 mt-1 leading-relaxed">{rk.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader title="7. Recommended Next Actions" />
          <ol className="space-y-2.5 text-xs text-[#0B192C]/85 leading-relaxed">
            {report.recommendedNextActions.map((act, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono font-bold text-[#D95D16] shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{act}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
};
