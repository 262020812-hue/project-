import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiFetch, uploadFileWithProgress } from '../api/client';
import {
  buildAllAnalysisAreas,
  computeChecklistProgress,
  type AnalysisAreaId,
} from '../core/analysisIntelligence';
import {
  buildHighlightedSegments,
  findPagesWithMatches,
} from '../core/documentHighlight';
import { formatFileSize, validateClientTenderFile } from '../core/fileValidation';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  ExpandCollapse,
  Input,
  PageHeader,
  ProgressBar,
  SectionHeader,
  Select,
  StatusLabel,
  Tooltip,
  useToast,
} from './ui';
import type {
  BOQComputedSummary,
  ChecklistStatus,
  ExtractedRequirement,
  Tender,
  TenderFile,
  VerificationStatus,
} from '../types/domain';

interface DocumentAnalysisViewProps {
  tender: Tender;
  files: TenderFile[];
  requirements: ExtractedRequirement[];
  onRefresh: () => Promise<void>;
  onNavigateTab?: (tab: 'boq' | 'compliance' | 'bid-workspace' | 'report') => void;
}

const CHECKLIST_OPTIONS: Array<{ value: ChecklistStatus; label: string }> = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'MISSING', label: 'Missing' },
  { value: 'NEEDS_REVIEW', label: 'Needs Review' },
];

const ZOOM_LEVELS = [75, 100, 125, 150] as const;
type ZoomLevel = (typeof ZOOM_LEVELS)[number];

function getVerificationDisplay(status: VerificationStatus): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'VERIFIED':
      return { label: 'Found & Verified', tone: 'success' };
    case 'AMBIGUOUS_HUMAN_REVIEW':
      return { label: 'Needs Manual Review', tone: 'warning' };
    case 'REJECTED':
      return { label: 'Rejected / Not Applicable', tone: 'danger' };
    case 'UNVERIFIED':
    default:
      return { label: 'Found in Document · Unverified', tone: 'neutral' };
  }
}

export const DocumentAnalysisView: React.FC<DocumentAnalysisViewProps> = ({
  tender,
  files,
  requirements,
  onRefresh,
  onNavigateTab,
}) => {
  const { pushToast } = useToast();

  // Left-pane Document Preview Workstation state
  const [selectedFileId, setSelectedFileId] = useState<string>(files[0]?.id ?? '');
  const [selectedPage, setSelectedPage] = useState<number>(files[0]?.pages[0]?.page ?? 1);
  const [activeExcerpt, setActiveExcerpt] = useState<string>('');
  const [showInspector, setShowInspector] = useState<boolean>(true);
  const [zoomPct, setZoomPct] = useState<ZoomLevel>(100);
  const [docSearchQuery, setDocSearchQuery] = useState<string>('');
  const [activeMatchIndex, setActiveMatchIndex] = useState<number>(0);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadingFileMeta, setUploadingFileMeta] = useState<{ name: string; size: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Analysis & persistence state
  const [analyzing, setAnalyzing] = useState(false);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [boqSummary, setBoqSummary] = useState<BOQComputedSummary | null>(null);

  // Right-pane 12-area filtering, search, and expandable verification notes
  const [selectedArea, setSelectedArea] = useState<'ALL' | AnalysisAreaId>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [verificationFilter, setVerificationFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [checklistFilter, setChecklistFilter] = useState<'ALL' | ChecklistStatus>('ALL');
  const [expandedReqIds, setExpandedReqIds] = useState<Record<string, boolean>>({});

  const [checklistDraft, setChecklistDraft] = useState<
    Record<string, { status: ChecklistStatus; note: string }>
  >({});

  useEffect(() => {
    const next: Record<string, { status: ChecklistStatus; note: string }> = {};
    for (const r of requirements) {
      next[r.id] = {
        status: r.checklistStatus || 'PENDING',
        note: r.checklistNote || '',
      };
    }
    setChecklistDraft(next);
  }, [requirements]);

  useEffect(() => {
    let active = true;
    apiFetch<{ summary: BOQComputedSummary }>(`/api/tenders/${tender.id}/boq`)
      .then((res) => {
        if (active) setBoqSummary(res.summary);
      })
      .catch(() => {
        if (active) setBoqSummary(null);
      });
    return () => {
      active = false;
    };
  }, [tender.id, requirements.length]);

  const activeFile = files.find((f) => f.id === selectedFileId) ?? files[0] ?? null;
  const activePages = activeFile?.pages ?? [];
  const rawPageIdx = activePages.findIndex((p) => p.page === selectedPage);
  const currentPageIdx = rawPageIdx >= 0 ? rawPageIdx : 0;
  const pageData = activePages[currentPageIdx] ?? null;
  const displayPageNumber = pageData?.page ?? selectedPage;

  // Cross-page search hit summary for left document viewer
  const crossPageMatches = useMemo(
    () => (activeFile ? findPagesWithMatches(activeFile.pages, docSearchQuery) : []),
    [activeFile, docSearchQuery]
  );

  const highlightedPage = useMemo(
    () =>
      buildHighlightedSegments({
        pageText: pageData?.text ?? '',
        searchQuery: docSearchQuery,
        activeExcerpt,
        activeMatchIndex,
      }),
    [pageData?.text, docSearchQuery, activeExcerpt, activeMatchIndex]
  );

  const handleCycleDocMatch = (direction: 1 | -1) => {
    const count = highlightedPage.searchMatchCount;
    if (count > 0) {
      setActiveMatchIndex((prev) => (prev + direction + count) % count);
      return;
    }
    if (crossPageMatches.length > 0) {
      setSelectedPage(crossPageMatches[0].page);
      setActiveMatchIndex(0);
    }
  };

  const handleZoomStep = (delta: 1 | -1) => {
    const idx = ZOOM_LEVELS.indexOf(zoomPct);
    const nextIdx = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, idx + delta));
    setZoomPct(ZOOM_LEVELS[nextIdx]);
  };

  const uploadSelectedFile = async (file: File) => {
    setError(null);
    setStatusMessage(null);

    const check = validateClientTenderFile({ name: file.name, size: file.size });
    if (!check.valid) {
      setError(check.error || 'Invalid tender document.');
      return;
    }

    setUploading(true);
    setUploadingFileMeta({ name: file.name, size: file.size });
    setUploadProgress(5);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await uploadFileWithProgress<{ file: TenderFile }>(
        `/api/tenders/${tender.id}/files`,
        formData,
        (pct) => setUploadProgress(pct)
      );
      await onRefresh();
      setSelectedFileId(res.file.id);
      setSelectedPage(res.file.pages[0]?.page ?? 1);
      setActiveExcerpt('');
      const msg = `Uploaded & parsed "${res.file.filename}" (${res.file.pageCount} pages).`;
      setStatusMessage(msg);
      pushToast({ tone: 'success', title: 'Document Uploaded', description: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'File upload failed';
      setError(msg);
      pushToast({ tone: 'error', title: 'Upload Failed', description: msg });
    } finally {
      setUploading(false);
      setUploadingFileMeta(null);
      setUploadProgress(0);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadSelectedFile(file);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    if (!uploading) setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = uploading ? 'none' : 'copy';
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (uploading) return;

    const droppedFiles = e.dataTransfer?.files;
    if (!droppedFiles || droppedFiles.length === 0) return;
    if (droppedFiles.length > 1) {
      setError('Please drop one tender document at a time.');
      return;
    }
    await uploadSelectedFile(droppedFiles[0]);
  };

  const handleDeleteFile = async (fileId: string, filename: string) => {
    setError(null);
    setStatusMessage(null);
    try {
      await apiFetch(`/api/tenders/${tender.id}/files/${fileId}`, { method: 'DELETE' });
      await onRefresh();
      if (selectedFileId === fileId) {
        setSelectedFileId('');
        setSelectedPage(1);
        setActiveExcerpt('');
      }
      const msg = `Deleted file "${filename}".`;
      setStatusMessage(msg);
      pushToast({ tone: 'info', title: 'Document Removed', description: msg });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete file');
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await apiFetch<{ extractedCount: number; boqItemsCount: number }>(
        `/api/tenders/${tender.id}/analyze`,
        { method: 'POST' }
      );
      await onRefresh();
      const msg = `Extracted ${res.extractedCount} citation-grounded requirements and ${res.boqItemsCount} BOQ line items.`;
      setStatusMessage(msg);
      pushToast({ tone: 'success', title: 'Gemini AI Extraction Complete', description: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI extraction failed';
      setError(msg);
      pushToast({ tone: 'error', title: 'Extraction Error', description: msg });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleVerifyReq = async (
    reqId: string,
    verificationStatus: VerificationStatus
  ) => {
    setError(null);
    try {
      await apiFetch(`/api/requirements/${reqId}`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus }),
      });
      await onRefresh();
      pushToast({
        tone: 'success',
        title: 'Verification Updated',
        description: `Clause marked ${verificationStatus.replace(/_/g, ' ').toLowerCase()}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update verification status');
    }
  };

  const handleSaveChecklist = async () => {
    setSavingChecklist(true);
    setError(null);
    setStatusMessage(null);
    try {
      const payloadItems = requirements.map((r) => ({
        id: r.id,
        checklistStatus: checklistDraft[r.id]?.status ?? r.checklistStatus ?? 'PENDING',
        checklistNote: checklistDraft[r.id]?.note ?? r.checklistNote ?? '',
      }));
      await apiFetch(`/api/tenders/${tender.id}/checklist`, {
        method: 'PUT',
        body: JSON.stringify({ items: payloadItems }),
      });
      await onRefresh();
      const msg = `Saved requirement checklist progress (${payloadItems.length} items).`;
      setStatusMessage(msg);
      pushToast({ tone: 'success', title: 'Checklist Saved', description: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save checklist progress';
      setError(msg);
      pushToast({ tone: 'error', title: 'Save Failed', description: msg });
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleInspectCitation = (req: ExtractedRequirement) => {
    const match = files.find((f) => f.filename === req.sourceFilename) ?? files[0];
    if (match) {
      setSelectedFileId(match.id);
      const hasExactPage = match.pages.some((p) => p.page === req.pageNumber);
      const targetPage = hasExactPage
        ? req.pageNumber
        : match.pages[0]?.page ?? 1;
      setSelectedPage(targetPage);
      setActiveExcerpt(req.excerpt);
      setActiveMatchIndex(0);
      setShowInspector(true);
    }
  };

  const progressStats = useMemo(
    () => computeChecklistProgress(requirements, checklistDraft),
    [requirements, checklistDraft]
  );

  const structuredAreas = useMemo(
    () =>
      buildAllAnalysisAreas({
        tender,
        files,
        requirements,
        boqSummary,
      }),
    [tender, files, requirements, boqSummary]
  );

  const visibleAreas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return structuredAreas
      .filter((s) => selectedArea === 'ALL' || s.area.id === selectedArea)
      .map((s) => {
        const filteredReqs = s.requirements.filter((r) => {
          if (verificationFilter !== 'ALL' && r.verificationStatus !== verificationFilter) {
            return false;
          }
          const draftStatus = checklistDraft[r.id]?.status ?? r.checklistStatus ?? 'PENDING';
          if (checklistFilter !== 'ALL' && draftStatus !== checklistFilter) {
            return false;
          }
          if (q) {
            const hay = `${r.requirementText} ${r.thresholdValue} ${r.excerpt} ${r.sourceFilename} ${r.category}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const filteredFacts = s.keyFacts.filter((f) => {
          if (!q) return true;
          return `${f.label} ${f.value}`.toLowerCase().includes(q);
        });

        return {
          ...s,
          filteredReqs,
          filteredFacts,
        };
      })
      .filter((s) => {
        if (selectedArea !== 'ALL') return true;
        if (q || verificationFilter !== 'ALL' || checklistFilter !== 'ALL') {
          return (
            s.filteredReqs.length > 0 ||
            (verificationFilter === 'ALL' && checklistFilter === 'ALL' && s.filteredFacts.length > 0)
          );
        }
        return true;
      });
  }, [structuredAreas, selectedArea, searchQuery, verificationFilter, checklistFilter, checklistDraft]);

  const zoomFontStyle: React.CSSProperties = {
    fontSize: `${Math.round(12 * (zoomPct / 100))}px`,
    lineHeight: zoomPct >= 125 ? '1.75' : '1.65',
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${tender.tenderRef} · ${tender.procurementMethod}`}
        title="AI Document Intelligence & 12-Area Checklist"
        description="Upload e-TD PDFs (max 15 MB, OCR fallback), DOCX, XLSX, CSV, or TXT. Inspect source pages on the left and 12 citation-grounded requirements on the right."
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              leftIcon={showInspector ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              onClick={() => setShowInspector((s) => !s)}
            >
              {showInspector ? 'Hide Document Viewer' : 'Show Document Viewer'}
            </Button>
            {requirements.length > 0 && (
              <Button
                variant="primary"
                size="md"
                loading={savingChecklist}
                leftIcon={<Save className="w-3.5 h-3.5" />}
                onClick={handleSaveChecklist}
              >
                {savingChecklist ? 'Saving...' : 'Save Checklist Progress'}
              </Button>
            )}
            <Button
              variant="accent"
              size="md"
              loading={analyzing}
              disabled={files.length === 0}
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={handleAnalyze}
            >
              {analyzing ? 'Analyzing with Gemini...' : 'Run Gemini AI Extraction'}
            </Button>
          </>
        }
      />

      {/* Drag-and-Drop Tender Document Upload Zone (Preserves data-testid="tender-upload-dropzone") */}
      <div
        data-testid="tender-upload-dropzone"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 sm:p-6 transition-colors ${
          isDragging
            ? 'border-[#D95D16] bg-[#D95D16]/8'
            : 'border-[#0B192C]/20 bg-white hover:border-[#0B192C]/35'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isDragging ? 'bg-[#D95D16] text-white' : 'bg-[#0B192C]/6 text-[#0B192C]'
              }`}
            >
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-[#0B192C]">
                {isDragging
                  ? 'Drop tender document to upload & parse'
                  : 'Drag and drop tender document here, or browse'}
              </p>
              <p className="text-xs text-[#0B192C]/65 mt-1">
                Accepted formats: PDF, DOCX, XLSX, XLS, CSV, TXT · Max file size: 15 MB · Treated strictly as untrusted data
              </p>
            </div>
          </div>

          <label className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-[#0B192C] hover:bg-[#13263E] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? `Uploading ${uploadProgress}%...` : 'Browse Tender Document'}</span>
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Upload tender document"
              accept=".pdf,.docx,.xlsx,.xls,.csv,.txt"
              onChange={handleUpload}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>

        {uploading && (
          <div className="mt-4 pt-4 border-t border-[#0B192C]/10 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#0B192C]">
              <span className="truncate">
                {uploadProgress < 100 ? 'Uploading' : 'Extracting text & pages for'}{' '}
                <strong className="font-semibold">{uploadingFileMeta?.name || 'document'}</strong>
                {uploadingFileMeta ? ` (${formatFileSize(uploadingFileMeta.size)})` : ''}
              </span>
              <span className="font-mono tabular-nums text-[#D95D16] font-semibold">
                {uploadProgress}%
              </span>
            </div>
            <ProgressBar
              value={uploadProgress}
              max={100}
              label="Document upload progress"
              tone="accent"
            />
          </div>
        )}
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {statusMessage && <AlertBanner variant="success">{statusMessage}</AlertBanner>}

      {/* Uploaded Files + Requirement Completion Progress Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 space-y-3">
          <SectionHeader
            title={`Uploaded Tender Files (${files.length})`}
            subtitle="Select a file to load it in the Document Preview pane"
            actions={<span className="text-[11px] font-mono text-[#0B192C]/55">15 MB limit</span>}
          />
          {files.length === 0 ? (
            <p className="text-xs text-[#0B192C]/60 py-2">
              No tender documents uploaded yet. Upload a PDF, DOCX, XLSX, or CSV document above.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {files.map((f) => {
                const isSelected = activeFile?.id === f.id;
                return (
                  <div
                    key={f.id}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                      isSelected
                        ? 'border-[#D95D16] bg-[#D95D16]/6'
                        : 'border-[#0B192C]/12 bg-[#FAF9F6] hover:border-[#0B192C]/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFileId(f.id);
                        setSelectedPage(f.pages[0]?.page ?? 1);
                        setActiveExcerpt('');
                        setActiveMatchIndex(0);
                        setShowInspector(true);
                      }}
                      className="min-w-0 text-left cursor-pointer flex-1"
                    >
                      <p className="font-semibold text-[#0B192C] truncate">{f.filename}</p>
                      <p className="text-[11px] text-[#0B192C]/60 font-mono mt-0.5">
                        {f.pageCount} page(s) · {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                        {f.ocrUsed ? ' · OCR' : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFile(f.id, f.filename)}
                      aria-label={`Delete ${f.filename}`}
                      className="p-1.5 rounded-md text-[#0B192C]/45 hover:text-[#B91C1C] hover:bg-[#B91C1C]/8 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between space-y-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm font-bold text-[#0B192C]">
                  Checklist Readiness Progress
                </span>
                <Tooltip
                  label="Citation Grounding Rule"
                  content="Every clause displays its exact source file, page number, and verification state so reviewers separate confirmed document clauses from items missing in the file."
                />
              </div>
              <span className="font-mono text-sm font-bold text-[#D95D16] tabular-nums">
                {progressStats.completionPct}%
              </span>
            </div>
            <ProgressBar
              value={progressStats.reviewed}
              max={Math.max(1, progressStats.total)}
              label="Checklist review completion"
              tone={progressStats.completionPct === 100 ? 'success' : 'accent'}
            />
            <p className="text-xs text-[#0B192C]/65 tabular-nums">
              {progressStats.reviewed} of {progressStats.total} extracted clause(s) triaged ·{' '}
              {progressStats.verifiedClauses} human-verified
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#0B192C]/10 text-center text-[11px]">
            <div>
              <p className="font-mono font-bold text-sm text-[#15803D] tabular-nums">
                {progressStats.available}
              </p>
              <p className="text-[#0B192C]/55">Available</p>
            </div>
            <div>
              <p className="font-mono font-bold text-sm text-[#B91C1C] tabular-nums">
                {progressStats.missing}
              </p>
              <p className="text-[#0B192C]/55">Missing</p>
            </div>
            <div>
              <p className="font-mono font-bold text-sm text-[#B45309] tabular-nums">
                {progressStats.needsReview}
              </p>
              <p className="text-[#0B192C]/55">Review</p>
            </div>
            <div>
              <p className="font-mono font-bold text-sm text-[#0B192C] tabular-nums">
                {progressStats.pending}
              </p>
              <p className="text-[#0B192C]/55">Pending</p>
            </div>
          </div>
        </Card>
      </div>

      {/* 12-Area Navigation Segments + Search & Filter Toolbar */}
      <Card padded={false} className="p-4 space-y-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedArea('ALL')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              selectedArea === 'ALL'
                ? 'bg-[#0B192C] text-white'
                : 'bg-[#FAF9F6] text-[#0B192C]/70 hover:text-[#0B192C] border border-[#0B192C]/10'
            }`}
          >
            All 12 Areas
          </button>
          {structuredAreas.map((s) => {
            const active = selectedArea === s.area.id;
            return (
              <button
                key={s.area.id}
                type="button"
                onClick={() => setSelectedArea(s.area.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D95D16] text-white font-semibold'
                    : 'bg-[#FAF9F6] text-[#0B192C]/75 hover:text-[#0B192C] border border-[#0B192C]/10'
                }`}
              >
                <span className="font-mono text-[10px] opacity-70">{s.area.order}.</span>
                <span>{s.area.shortTitle}</span>
                {s.requirements.length > 0 && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-white/90' : 'text-[#0B192C]/45'
                    }`}
                  >
                    ({s.requirements.length})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[#0B192C]/10">
          <div className="md:col-span-6">
            <Input
              type="search"
              compact
              aria-label="Search extracted clauses and metadata"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search extracted clauses, thresholds, source file, or quote..."
              leftIcon={<Search className="w-3.5 h-3.5" />}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              compact
              aria-label="Filter by verification status"
              value={verificationFilter}
              onChange={(e) =>
                setVerificationFilter(e.target.value as 'ALL' | VerificationStatus)
              }
            >
              <option value="ALL">All Verification States</option>
              <option value="VERIFIED">Found & Verified</option>
              <option value="UNVERIFIED">Found · Unverified</option>
              <option value="AMBIGUOUS_HUMAN_REVIEW">Needs Manual Review</option>
              <option value="REJECTED">Rejected</option>
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select
              compact
              aria-label="Filter by checklist readiness"
              value={checklistFilter}
              onChange={(e) => setChecklistFilter(e.target.value as 'ALL' | ChecklistStatus)}
            >
              <option value="ALL">All Checklist Statuses</option>
              {CHECKLIST_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Checklist: {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* TRUE SPLIT-VIEW WORKSTATION: LEFT = Document Preview (Zoom + Search + Page Nav) · RIGHT = 12-Area Structured Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {showInspector && (
          <section
            aria-label="Source Document Preview Workstation"
            className="lg:col-span-5 lg:sticky lg:top-16 bg-white border border-[#0B192C]/15 rounded-xl flex flex-col overflow-hidden shadow-[0_4px_18px_rgba(11,25,44,0.06)]"
          >
            {/* Top Header: File selector & Page Navigation */}
            <div className="p-3 bg-[#0B192C] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 shrink-0 text-[#FDBA74]" />
                <select
                  aria-label="Select uploaded tender file"
                  value={activeFile?.id ?? ''}
                  onChange={(e) => {
                    const nextFile = files.find((f) => f.id === e.target.value);
                    setSelectedFileId(e.target.value);
                    setSelectedPage(nextFile?.pages[0]?.page ?? 1);
                    setActiveExcerpt('');
                    setActiveMatchIndex(0);
                  }}
                  className="bg-[#13263E] text-white text-xs px-2.5 py-1.5 rounded border border-white/15 max-w-[180px] truncate"
                >
                  {files.length === 0 && <option value="">No files uploaded</option>}
                  {files.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.filename} ({f.pageCount}p)
                    </option>
                  ))}
                </select>
              </div>

              {activeFile && activePages.length > 0 && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={currentPageIdx <= 0}
                    onClick={() => {
                      const prevPage = activePages[Math.max(0, currentPageIdx - 1)];
                      if (prevPage) setSelectedPage(prevPage.page);
                      setActiveMatchIndex(0);
                    }}
                    className="p-1.5 text-xs bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-xs tabular-nums px-1.5">
                    Pg {displayPageNumber} ({currentPageIdx + 1}/{activePages.length})
                  </span>
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={currentPageIdx >= activePages.length - 1}
                    onClick={() => {
                      const nextPage =
                        activePages[Math.min(activePages.length - 1, currentPageIdx + 1)];
                      if (nextPage) setSelectedPage(nextPage.page);
                      setActiveMatchIndex(0);
                    }}
                    className="p-1.5 text-xs bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Second Bar: Zoom Controls + In-Document Search + Cross-Page Jumper */}
            <div className="px-3 py-2.5 bg-[#FAF9F6] border-b border-[#0B192C]/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#0B192C]/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    role="searchbox"
                    aria-label="Find text in document"
                    value={docSearchQuery}
                    onChange={(e) => {
                      setDocSearchQuery(e.target.value);
                      setActiveMatchIndex(0);
                    }}
                    placeholder="Find in document..."
                    className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-[#0B192C]/15 rounded-lg placeholder:text-[#0B192C]/45 focus:outline-none focus:border-[#D95D16]"
                  />
                  {docSearchQuery && (
                    <button
                      type="button"
                      aria-label="Clear document search"
                      onClick={() => {
                        setDocSearchQuery('');
                        setActiveMatchIndex(0);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#0B192C]/45 hover:text-[#0B192C] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Zoom Controls */}
                <div className="inline-flex items-center border border-[#0B192C]/15 rounded-lg bg-white shrink-0">
                  <button
                    type="button"
                    aria-label="Zoom out document"
                    disabled={zoomPct === ZOOM_LEVELS[0]}
                    onClick={() => handleZoomStep(-1)}
                    className="p-1.5 text-[#0B192C]/75 hover:text-[#0B192C] disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 font-mono text-[11px] font-semibold text-[#0B192C] tabular-nums">
                    {zoomPct}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in document"
                    disabled={zoomPct === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
                    onClick={() => handleZoomStep(1)}
                    className="p-1.5 text-[#0B192C]/75 hover:text-[#0B192C] disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {docSearchQuery.trim() && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 text-[#0B192C]/70 font-mono tabular-nums">
                    <span>
                      {highlightedPage.searchMatchCount > 0
                        ? `Match ${activeMatchIndex + 1} of ${highlightedPage.searchMatchCount} on Pg ${displayPageNumber}`
                        : `0 matches on Pg ${displayPageNumber}`}
                    </span>
                    {highlightedPage.searchMatchCount > 1 && (
                      <div className="inline-flex items-center gap-0.5 ml-1">
                        <button
                          type="button"
                          aria-label="Previous search match"
                          onClick={() => handleCycleDocMatch(-1)}
                          className="px-1.5 py-0.5 rounded bg-white border border-[#0B192C]/15 hover:border-[#D95D16] cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          aria-label="Next search match"
                          onClick={() => handleCycleDocMatch(1)}
                          className="px-1.5 py-0.5 rounded bg-white border border-[#0B192C]/15 hover:border-[#D95D16] cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>

                  {crossPageMatches.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[#0B192C]/50">Pages:</span>
                      {crossPageMatches.slice(0, 6).map((m) => (
                        <button
                          key={m.page}
                          type="button"
                          onClick={() => {
                            setSelectedPage(m.page);
                            setActiveMatchIndex(0);
                          }}
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums cursor-pointer ${
                            m.page === displayPageNumber
                              ? 'bg-[#D95D16] text-white font-semibold'
                              : 'bg-white border border-[#0B192C]/15 text-[#0B192C]/80 hover:border-[#D95D16]'
                          }`}
                        >
                          P{m.page} ({m.count})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Paper Canvas Container */}
            <div className="p-4 sm:p-5 min-h-[440px] max-h-[680px] overflow-y-auto tp-scroll bg-[#F4F2EC]">
              {!pageData ? (
                <div className="bg-white border border-[#0B192C]/10 rounded-lg p-4">
                  <EmptyState
                    icon={<FileText className="w-5 h-5" />}
                    title="No page preview loaded"
                    description="Upload a tender PDF, DOCX, XLSX, or CSV document above to inspect its page-by-page text, search matches, and highlighted citations."
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {activeExcerpt && (
                    <div className="p-3 rounded-lg bg-white border border-[#D95D16]/40 text-xs text-[#0B192C] shadow-xs">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-[11px] text-[#D95D16]">
                          Cited Evidence Excerpt · Page {displayPageNumber}
                          {highlightedPage.excerptMatched ? ' (Highlighted below)' : ''}
                        </span>
                        <button
                          type="button"
                          aria-label="Clear cited excerpt highlight"
                          onClick={() => setActiveExcerpt('')}
                          className="text-[11px] text-[#0B192C]/55 hover:text-[#0B192C] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                      <p className="italic text-[#0B192C]/85">“{activeExcerpt}”</p>
                    </div>
                  )}

                  <article className="bg-white border border-[#0B192C]/12 rounded-lg p-5 shadow-xs">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#0B192C]/45 pb-2.5 mb-3 border-b border-[#0B192C]/10">
                      <span className="truncate">{activeFile?.filename}</span>
                      <span>
                        PAGE {displayPageNumber} · INDEX {currentPageIdx + 1} OF {activePages.length}
                      </span>
                    </div>
                    {!pageData.text ? (
                      <p className="text-xs text-[#0B192C]/65 italic">
                        No selectable text detected on this page (OCR multimodal fallback runs
                        during Gemini AI extraction).
                      </p>
                    ) : (
                      <pre
                        style={zoomFontStyle}
                        className="whitespace-pre-wrap font-sans text-[#0B192C]/90 break-words"
                      >
                        {highlightedPage.segments.map((seg, i) => {
                          if (seg.kind === 'search-active') {
                            return (
                              <mark
                                key={i}
                                className="bg-[#FDBA74] text-[#0B192C] font-semibold ring-1 ring-[#D95D16] rounded px-0.5"
                              >
                                {seg.text}
                              </mark>
                            );
                          }
                          if (seg.kind === 'search') {
                            return (
                              <mark
                                key={i}
                                className="bg-[#FDBA74]/45 text-[#0B192C] rounded px-0.5"
                              >
                                {seg.text}
                              </mark>
                            );
                          }
                          if (seg.kind === 'excerpt') {
                            return (
                              <mark
                                key={i}
                                className="bg-[#D95D16]/16 text-[#0B192C] ring-1 ring-[#D95D16]/45 rounded px-0.5"
                              >
                                {seg.text}
                              </mark>
                            );
                          }
                          return <React.Fragment key={i}>{seg.text}</React.Fragment>;
                        })}
                      </pre>
                    )}
                  </article>
                </div>
              )}
            </div>
          </section>
        )}

        {/* RIGHT: 12-Area Structured Requirement Breakdown */}
        <section
          aria-label="12-Area Structured Intelligence Breakdown"
          className={`${showInspector ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-5`}
        >
          {visibleAreas.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Search className="w-5 h-5" />}
                title="No matching clauses or metadata"
                description="Try clearing your search query or switching back to All 12 Areas."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelectedArea('ALL');
                      setSearchQuery('');
                      setVerificationFilter('ALL');
                      setChecklistFilter('ALL');
                    }}
                  >
                    Reset Filters
                  </Button>
                }
              />
            </Card>
          ) : (
            visibleAreas.map(({ area, filteredFacts, filteredReqs }) => (
              <Card key={area.id} padded={false} className="overflow-hidden">
                <div className="px-5 py-4 border-b border-[#0B192C]/10 bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#D95D16]">
                        {String(area.order).padStart(2, '0')}
                      </span>
                      <h2 className="font-display text-sm sm:text-base font-bold text-[#0B192C]">
                        {area.title}
                      </h2>
                    </div>
                    <p className="text-xs text-[#0B192C]/60 mt-0.5">{area.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {area.id === 'boq' && onNavigateTab && (
                      <Button
                        variant="secondary"
                        size="xs"
                        leftIcon={<Calculator className="w-3 h-3" />}
                        rightIcon={<ExternalLink className="w-3 h-3" />}
                        onClick={() => onNavigateTab('boq')}
                      >
                        Open BOQ Calculator
                      </Button>
                    )}
                    <StatusLabel tone={filteredReqs.length > 0 ? 'accent' : 'neutral'}>
                      {filteredReqs.length} clause(s)
                    </StatusLabel>
                  </div>
                </div>

                {/* Key Facts Grid */}
                {filteredFacts.length > 0 && (
                  <div className="p-5 border-b border-[#0B192C]/10 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    {filteredFacts.map((fact) => (
                      <div
                        key={fact.label}
                        className={`p-3 rounded-lg border ${
                          fact.isMissing
                            ? 'bg-[#B45309]/5 border-[#B45309]/25'
                            : 'bg-[#FAF9F6] border-[#0B192C]/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-[#0B192C]/55">{fact.label}</p>
                          <StatusLabel
                            tone={fact.isMissing ? 'warning' : 'success'}
                            showDot={false}
                            className="text-[10px]"
                          >
                            {fact.isMissing ? 'Not Found' : 'Extracted'}
                          </StatusLabel>
                        </div>
                        <p
                          className={`mt-1 leading-relaxed ${
                            fact.isMissing
                              ? 'text-[#B45309] font-medium inline-flex items-center gap-1'
                              : 'text-[#0B192C] font-semibold'
                          }`}
                        >
                          {fact.isMissing && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                          <span>{fact.value}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Extracted Clauses within this Area */}
                {filteredReqs.length === 0 ? (
                  filteredFacts.length === 0 && (
                    <div className="px-5 py-6 text-xs text-[#0B192C]/60 flex items-center justify-between gap-3">
                      <span>
                        {requirements.length === 0
                          ? 'No requirements extracted yet — upload tender documents and run Gemini AI Extraction.'
                          : 'Not found in document (or filtered out by current view controls).'}
                      </span>
                    </div>
                  )
                ) : (
                  <div className="divide-y divide-[#0B192C]/10">
                    {filteredReqs.map((req) => {
                      const draft = checklistDraft[req.id] ?? {
                        status: req.checklistStatus || 'PENDING',
                        note: req.checklistNote || '',
                      };
                      const expanded = Boolean(expandedReqIds[req.id]);
                      const ver = getVerificationDisplay(req.verificationStatus);

                      return (
                        <div
                          key={req.id}
                          className="p-5 hover:bg-[#FAF9F6]/65 transition-colors space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-3">
                              <StatusLabel tone={req.isMandatory ? 'accent' : 'neutral'}>
                                {req.isMandatory ? 'Mandatory' : 'Optional'}
                              </StatusLabel>
                              <span className="text-[11px] font-mono text-[#0B192C]/55">
                                Confidence: {req.confidence}
                              </span>
                            </div>
                            <StatusLabel tone={ver.tone}>{ver.label}</StatusLabel>
                          </div>

                          <p className="text-sm font-medium text-[#0B192C] leading-relaxed">
                            {req.requirementText}
                          </p>

                          {req.thresholdValue && (
                            <p className="text-xs font-mono text-[#0B192C]/80 bg-[#FAF9F6] border border-[#0B192C]/10 px-2.5 py-1 rounded inline-block">
                              Threshold: {req.thresholdValue}
                            </p>
                          )}

                          {/* Expandable Verbatim Evidence & Verification Disclosure */}
                          <div>
                            <button
                              type="button"
                              aria-expanded={expanded}
                              onClick={() =>
                                setExpandedReqIds((prev) => ({
                                  ...prev,
                                  [req.id]: !prev[req.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B192C]/70 hover:text-[#D95D16] cursor-pointer"
                            >
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {expanded
                                  ? 'Hide verbatim quote & verification note'
                                  : 'Inspect verbatim quote & verification note'}
                              </span>
                            </button>
                            <ExpandCollapse open={expanded}>
                              <div className="mt-2 p-3 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10 text-xs space-y-1.5">
                                <p className="italic text-[#0B192C]/85">
                                  “{req.excerpt || 'No verbatim snippet captured'}”
                                </p>
                                <p className="font-mono text-[11px] text-[#0B192C]/60">
                                  Source Citation: {req.sourceFilename} · Page {req.pageNumber}
                                </p>
                                <p className="text-[11px] text-[#0B192C]/65">
                                  {req.verificationStatus === 'VERIFIED'
                                    ? 'Reviewer confirmed this requirement matches the cited document page.'
                                    : req.verificationStatus === 'AMBIGUOUS_HUMAN_REVIEW'
                                      ? 'Flagged for human legal or engineering verification against the original tender schedule.'
                                      : 'Extracted clause awaiting human verification sign-off.'}
                                </p>
                              </div>
                            </ExpandCollapse>
                          </div>

                          {/* Checklist Controls */}
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                            <div className="sm:col-span-4">
                              <Select
                                compact
                                id={`chk-status-${req.id}`}
                                aria-label={`Checklist status for ${req.requirementText.slice(0, 40)}`}
                                value={draft.status}
                                onChange={(e) =>
                                  setChecklistDraft((prev) => ({
                                    ...prev,
                                    [req.id]: {
                                      ...draft,
                                      status: e.target.value as ChecklistStatus,
                                    },
                                  }))
                                }
                                className={`font-semibold ${
                                  draft.status === 'AVAILABLE'
                                    ? 'border-[#15803D]/40 text-[#15803D]'
                                    : draft.status === 'MISSING'
                                      ? 'border-[#B91C1C]/40 text-[#B91C1C]'
                                      : draft.status === 'NEEDS_REVIEW'
                                        ? 'border-[#B45309]/40 text-[#B45309]'
                                        : ''
                                }`}
                              >
                                {CHECKLIST_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    Checklist: {opt.label}
                                  </option>
                                ))}
                              </Select>
                            </div>
                            <div className="sm:col-span-8">
                              <Input
                                compact
                                type="text"
                                aria-label={`Checklist note for ${req.requirementText.slice(0, 40)}`}
                                value={draft.note}
                                onChange={(e) =>
                                  setChecklistDraft((prev) => ({
                                    ...prev,
                                    [req.id]: { ...draft, note: e.target.value },
                                  }))
                                }
                                placeholder="Add checklist note (e.g., Pending bank certificate)..."
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => handleInspectCitation(req)}
                              className="text-xs font-mono text-[#0B192C] underline hover:text-[#D95D16] text-left cursor-pointer"
                            >
                              Source: {req.sourceFilename} · Page {req.pageNumber}
                            </button>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                size="xs"
                                variant="secondary"
                                className="border-[#15803D]/30 text-[#15803D] hover:bg-[#15803D]/10"
                                onClick={() => handleVerifyReq(req.id, 'VERIFIED')}
                              >
                                Verify
                              </Button>
                              <Button
                                size="xs"
                                variant="secondary"
                                className="border-[#B45309]/30 text-[#B45309] hover:bg-[#B45309]/10"
                                onClick={() => handleVerifyReq(req.id, 'AMBIGUOUS_HUMAN_REVIEW')}
                              >
                                Flag Ambiguous
                              </Button>
                              <Button
                                size="xs"
                                variant="danger"
                                onClick={() => handleVerifyReq(req.id, 'REJECTED')}
                              >
                                Reject
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
