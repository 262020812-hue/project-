import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  FileEdit,
  History,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { apiFetch, downloadAuthorizedFile } from '../api/client';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AlertBanner,
  Button,
  Card,
  Drawer,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatusLabel,
  Textarea,
  useToast,
} from './ui';
import type {
  BidProposal,
  BidSection,
  BidVersion,
  CompanyProfile,
  LanguageCode,
  Tender,
} from '../types/domain';

interface BidWorkspaceViewProps {
  language: LanguageCode;
  tender: Tender;
  profiles: CompanyProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
}

export const BidWorkspaceView: React.FC<BidWorkspaceViewProps> = ({
  language,
  tender,
  profiles,
  activeProfileId,
  onSelectProfile,
}) => {
  const t = TRANSLATIONS[language];
  const { pushToast } = useToast();
  const [proposal, setProposal] = useState<BidProposal | null>(null);
  const [sections, setSections] = useState<BidSection[]>([]);
  const [versions, setVersions] = useState<BidVersion[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [showAllSections, setShowAllSections] = useState(true);
  const [changeNote, setChangeNote] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const loadProposal = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ proposal: BidProposal | null; versions: BidVersion[] }>(
        `/api/tenders/${tender.id}/bid`
      );
      setProposal(res.proposal);
      const nextSections = res.proposal?.sections ?? [];
      setSections(nextSections);
      setVersions(res.versions ?? []);
      if (nextSections.length > 0 && !activeSectionId) {
        setActiveSectionId(nextSections[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProposal();
  }, [tender.id]);

  const handleGenerateDraft = async () => {
    if (!activeProfileId) return;
    setGenerating(true);
    setError(null);
    try {
      await apiFetch(`/api/tenders/${tender.id}/bid/draft`, {
        method: 'POST',
        body: JSON.stringify({ profileId: activeProfileId, language }),
      });
      await loadProposal();
      pushToast({
        tone: 'success',
        title: 'Grounded AI Draft Generated',
        description: 'Review every citation and company record prior to final approval.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate AI draft';
      setError(msg);
      pushToast({ tone: 'error', title: 'Draft Generation Failed', description: msg });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveRevision = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/tenders/${tender.id}/bid`, {
        method: 'PUT',
        body: JSON.stringify({
          profileId: activeProfileId,
          title: proposal?.title || `Technical Proposal — ${tender.title}`,
          sections,
          changeNote: changeNote || 'Team proposal edit',
        }),
      });
      setChangeNote('');
      await loadProposal();
      pushToast({
        tone: 'success',
        title: 'Version Snapshot Saved',
        description: 'Immutable revision recorded in version history.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save proposal revision';
      setError(msg);
      pushToast({ tone: 'error', title: 'Save Failed', description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    try {
      await apiFetch(`/api/tenders/${tender.id}/bid/approve`, { method: 'POST' });
      await loadProposal();
      pushToast({
        tone: 'success',
        title: 'Proposal Approved for Export',
        description: 'Human sign-off recorded in workspace audit log.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Approval Failed',
        description: err instanceof Error ? err.message : 'Insufficient permission',
      });
    }
  };

  const updateSectionContent = (secId: string, content: string) => {
    setSections((prev) => prev.map((s) => (s.id === secId ? { ...s, content } : s)));
  };

  const restoreVersion = (ver: BidVersion) => {
    setSections(ver.snapshotSections);
    setShowHistory(false);
    pushToast({
      tone: 'info',
      title: `Loaded Snapshot v${ver.versionNumber}`,
      description: 'Click "Save Version" to commit this restoration.',
    });
  };

  const displayedSections = showAllSections
    ? sections
    : sections.filter((s) => s.id === activeSectionId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${tender.tenderRef} · Human-Reviewed Technical Proposal`}
        title="Bid Preparation & Assembly Workspace"
        description="Draft grounded methodology and eligibility responses strictly from your verified company profile and vault records."
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button
              variant="accent"
              size="md"
              loading={generating}
              disabled={!activeProfileId}
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={handleGenerateDraft}
            >
              {generating ? 'Drafting...' : 'Generate AI Draft'}
            </Button>

            <Button
              variant="secondary"
              size="md"
              leftIcon={<History className="w-3.5 h-3.5" />}
              onClick={() => setShowHistory(true)}
            >
              Versions ({versions.length})
            </Button>

            <Button
              variant="secondary"
              size="md"
              disabled={!proposal}
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() =>
                downloadAuthorizedFile(
                  `/api/tenders/${tender.id}/bid/export`,
                  `Bid_Proposal_${tender.id}.docx`
                )
              }
            >
              Export DOCX
            </Button>

            <Button
              variant="secondary"
              size="md"
              disabled={!proposal}
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => window.print()}
            >
              Print / PDF
            </Button>
          </div>
        }
      />

      <AlertBanner variant="info" title="Human Sign-Off & Governance Status">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t.disclaimerDraft}</span>
          {proposal && (
            <StatusLabel
              tone={proposal.approvalStatus === 'APPROVED_FOR_EXPORT' ? 'success' : 'warning'}
            >
              {proposal.approvalStatus.replace(/_/g, ' ')}
              {proposal.approvedBy ? ` · ${proposal.approvedBy}` : ''}
            </StatusLabel>
          )}
        </div>
      </AlertBanner>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-4 h-72" />
          <Skeleton className="lg:col-span-8 h-96" />
        </div>
      ) : sections.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileEdit className="w-5 h-5" />}
            title="No bid proposal sections drafted yet"
            description="Generate a grounded technical proposal draft strictly referencing your selected company profile, past contracts, and vault certificates."
            action={
              <Button
                variant="accent"
                size="md"
                loading={generating}
                disabled={!activeProfileId}
                onClick={handleGenerateDraft}
              >
                Generate Grounded Draft from Company Profile
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky Outline & Company Evidence Reference */}
          <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-4 no-print">
            <Card padded={false} className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[#0B192C]/10 bg-[#FAF9F6] flex items-center justify-between">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#0B192C]/70">
                  Proposal Outline ({sections.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAllSections((v) => !v)}
                  className="text-[11px] font-semibold text-[#D95D16] hover:underline cursor-pointer"
                >
                  {showAllSections ? 'Focus active' : 'Show all'}
                </button>
              </div>
              <div className="p-2 space-y-1">
                {sections.map((sec, idx) => {
                  const selected = activeSectionId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        setActiveSectionId(sec.id);
                        setShowAllSections(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0B192C] text-white font-semibold'
                          : 'text-[#0B192C]/80 hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-65 mr-1.5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate">{sec.title}</span>
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card tone="subtle" className="space-y-3 text-xs">
              <div className="flex items-center gap-2 font-display font-bold text-[#0B192C]">
                <Building2 className="w-4 h-4 text-[#D95D16]" />
                <span>Grounding Profile Snapshot</span>
              </div>
              <Select
                compact
                aria-label="Select bidding company profile"
                value={activeProfileId}
                onChange={(e) => onSelectProfile(e.target.value)}
                className="font-semibold"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.companyName}
                  </option>
                ))}
              </Select>
              {activeProfile && (
                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#0B192C]/70 font-mono pt-1">
                  <span>e-GP: {activeProfile.eGpId || 'N/A'}</span>
                  <span>Exp: {activeProfile.experiences.length} project(s)</span>
                  <span>Staff: {activeProfile.personnel.length}</span>
                  <span>Equip: {activeProfile.equipment.length}</span>
                </div>
              )}
            </Card>
          </div>

          {/* Right Writing Canvas */}
          <div className="lg:col-span-8 space-y-5">
            {displayedSections.map((sec) => (
              <Card key={sec.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#0B192C]">{sec.title}</h2>
                  <StatusLabel tone={sec.requiresHumanReview ? 'warning' : 'success'}>
                    {sec.isAiDraft ? 'AI Draft · ' : ''}
                    {sec.requiresHumanReview ? 'Human Review Required' : 'Reviewed'}
                  </StatusLabel>
                </div>
                <Textarea
                  rows={8}
                  aria-label={`Section editor for ${sec.title}`}
                  value={sec.content}
                  onChange={(e) => updateSectionContent(sec.id, e.target.value)}
                  className="bg-[#FAF9F6] focus:bg-white"
                />
                {sec.groundedSources.length > 0 && (
                  <p className="text-xs font-mono text-[#0B192C]/60">
                    Grounded Vault IDs: {sec.groundedSources.join(', ')}
                  </p>
                )}
              </Card>
            ))}

            <Card className="flex flex-col sm:flex-row items-center justify-between gap-3 no-print">
              <div className="w-full sm:flex-1">
                <Input
                  type="text"
                  compact
                  aria-label="Version revision note"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="Revision note (e.g. Updated asphalt plant mobilization schedule)..."
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Button
                  variant="primary"
                  size="md"
                  loading={saving}
                  leftIcon={<Save className="w-3.5 h-3.5" />}
                  onClick={handleSaveRevision}
                >
                  {saving ? 'Saving...' : 'Save Version'}
                </Button>
                <Button
                  variant="success"
                  size="md"
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  onClick={handleApprove}
                >
                  Approve for Export
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Version History Drawer */}
      <Drawer
        open={showHistory}
        onClose={() => setShowHistory(false)}
        title="Proposal Version History"
        subtitle="Immutable snapshots of AI drafts and manual team revisions"
      >
        {versions.length === 0 ? (
          <EmptyState
            title="No version snapshots yet"
            description="Generate an AI draft or save a manual revision to record version history."
          />
        ) : (
          <div className="divide-y divide-[#0B192C]/10">
            {versions.map((v) => (
              <div key={v.id} className="py-3.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusLabel tone="navy" className="font-mono">
                      v{v.versionNumber}
                    </StatusLabel>
                    <span className="font-semibold text-[#0B192C] truncate">{v.changeNote}</span>
                  </div>
                  <p className="font-mono text-[11px] text-[#0B192C]/55">
                    {v.editorName} · {v.createdAt.slice(0, 16).replace('T', ' ')}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="xs"
                  leftIcon={<RotateCcw className="w-3 h-3" />}
                  onClick={() => restoreVersion(v)}
                >
                  Restore
                </Button>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  );
};
