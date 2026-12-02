import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Calculator,
  CheckSquare,
  FileEdit,
  FileSearch,
  FolderKanban,
  Plus,
  Search,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type {
  ExtractedRequirement,
  Tender,
  TenderCategory,
  TenderNote,
  TenderStatus,
  WorkspaceTask,
} from '../types/domain';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  SectionHeader,
  Select,
  StatusLabel,
  Textarea,
  useToast,
  type StatusTone,
  type TableColumn,
} from './ui';

function statusTone(status: TenderStatus): StatusTone {
  switch (status) {
    case 'GO':
    case 'SUBMITTED':
      return 'success';
    case 'PREPARING':
    case 'EVALUATING':
      return 'accent';
    case 'NO_GO':
      return 'danger';
    case 'ARCHIVED':
      return 'neutral';
    default:
      return 'navy';
  }
}

interface TendersDiscoveryProps {
  tenders: Tender[];
  onRefresh: () => Promise<void>;
  onOpenTender: (
    tenderId: string,
    tab?: 'tender-detail' | 'analysis' | 'compliance' | 'boq' | 'bid-workspace'
  ) => void;
}

export const TendersDiscoveryView: React.FC<TendersDiscoveryProps> = ({
  tenders,
  onRefresh,
  onOpenTender,
}) => {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [sortBy, setSortBy] = useState<string>('submissionDeadline');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [showCreate, setShowCreate] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newEntity, setNewEntity] = useState('');
  const [newMinistry, setNewMinistry] = useState('');
  const [newRef, setNewRef] = useState('');
  const [newCat, setNewCat] = useState<TenderCategory>('WORKS');
  const [newDistrict, setNewDistrict] = useState('Dhaka');
  const [newValue, setNewValue] = useState('');
  const [newDeadline, setNewDeadline] = useState(
    new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const districts = useMemo(
    () => Array.from(new Set(tenders.map((t) => t.district).filter(Boolean))).sort(),
    [tenders]
  );

  const filtered = useMemo(() => {
    const base = tenders.filter((t) => {
      if (watchlistOnly && !t.watchlisted) return false;
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (districtFilter !== 'ALL' && t.district !== districtFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.procuringEntity.toLowerCase().includes(q) ||
          t.ministryOrAgency.toLowerCase().includes(q) ||
          t.tenderRef.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      if (sortBy === 'estimatedValueBdt') {
        return ((a.estimatedValueBdt ?? -1) - (b.estimatedValueBdt ?? -1)) * mult;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title) * mult;
      }
      if (sortBy === 'status') {
        return a.status.localeCompare(b.status) * mult;
      }
      return a.submissionDeadline.localeCompare(b.submissionDeadline) * mult;
    });
  }, [tenders, watchlistOnly, categoryFilter, districtFilter, search, sortBy, sortDir]);

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const handleToggleWatchlist = async (tender: Tender) => {
    try {
      await apiFetch(`/api/tenders/${tender.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ watchlisted: !tender.watchlisted }),
      });
      await onRefresh();
      pushToast({
        title: tender.watchlisted ? 'Removed from watchlist' : 'Added to watchlist',
        description: tender.tenderRef,
        tone: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Watchlist update failed',
        description: err instanceof Error ? err.message : 'Unable to update watchlist.',
        tone: 'error',
      });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ tender: Tender }>('/api/tenders', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          procuringEntity: newEntity,
          ministryOrAgency: newMinistry || newEntity,
          tenderRef: newRef || undefined,
          category: newCat,
          district: newDistrict,
          estimatedValueBdt: newValue ? Number(newValue) : null,
          submissionDeadline: new Date(newDeadline).toISOString(),
        }),
      });
      setShowCreate(false);
      setNewTitle('');
      setNewEntity('');
      setNewMinistry('');
      setNewRef('');
      setNewValue('');
      await onRefresh();
      pushToast({
        title: 'Tender package created',
        description: 'Opening Document Analysis workspace to upload PDF, DOCX, or XLSX files.',
        tone: 'success',
      });
      onOpenTender(res.tender.id, 'analysis');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tender');
    } finally {
      setSaving(false);
    }
  };

  const hasFilters =
    Boolean(search.trim()) || categoryFilter !== 'ALL' || districtFilter !== 'ALL' || watchlistOnly;

  const columns: Array<TableColumn<Tender>> = [
    {
      key: 'title',
      header: 'Tender Opportunity',
      sortKey: 'title',
      className: 'min-w-[260px] max-w-md',
      render: (tnd) => (
        <div>
          <button
            type="button"
            onClick={() => onOpenTender(tnd.id, 'tender-detail')}
            className="font-semibold text-[#0B192C] hover:text-[#D95D16] text-left cursor-pointer leading-snug"
          >
            {tnd.title}
          </button>
          <p className="text-xs font-mono text-[#0B192C]/55 mt-1">
            {tnd.tenderRef} · {tnd.category} · {tnd.district}
          </p>
        </div>
      ),
    },
    {
      key: 'entity',
      header: 'Procuring Entity',
      render: (tnd) => (
        <div className="text-xs">
          <p className="font-semibold text-[#0B192C]">{tnd.ministryOrAgency}</p>
          <p className="text-[#0B192C]/60 mt-0.5">{tnd.procuringEntity}</p>
        </div>
      ),
    },
    {
      key: 'value',
      header: 'Est. Value',
      align: 'right',
      sortKey: 'estimatedValueBdt',
      render: (tnd) => (
        <span className="font-mono text-xs tabular-nums text-[#0B192C]">
          {tnd.estimatedValueBdt ? `৳${(tnd.estimatedValueBdt / 1_000_000).toFixed(1)}M` : '—'}
        </span>
      ),
    },
    {
      key: 'deadline',
      header: 'Deadline',
      sortKey: 'submissionDeadline',
      render: (tnd) => {
        const daysLeft = Math.ceil(
          (new Date(tnd.submissionDeadline).getTime() - Date.now()) / 86400_000
        );
        return (
          <div className="whitespace-nowrap">
            <span className="font-mono text-xs tabular-nums text-[#0B192C]">
              {tnd.submissionDeadline.slice(0, 10)}
            </span>
            {daysLeft >= 0 && daysLeft <= 14 && (
              <p className="text-[11px] font-mono text-[#B45309] mt-0.5">{daysLeft}d left</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Stage',
      sortKey: 'status',
      render: (tnd) => (
        <StatusLabel tone={statusTone(tnd.status)}>{tnd.status.replace(/_/g, ' ')}</StatusLabel>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (tnd) => (
        <div className="inline-flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={() => handleToggleWatchlist(tnd)}
            aria-label={`Toggle watchlist for ${tnd.title}`}
            className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              tnd.watchlisted
                ? 'bg-[#D95D16]/10 border-[#D95D16]/40 text-[#D95D16]'
                : 'border-[#0B192C]/15 text-[#0B192C]/50 hover:text-[#0B192C] hover:bg-[#FAF9F6]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>
          <Button
            variant="primary"
            size="xs"
            onClick={() => onOpenTender(tnd.id, 'tender-detail')}
          >
            Open
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pipeline & Opportunities"
        title="Tender Discovery & Pipeline"
        description="Includes sample PPR-2025 reference packages and contractor-uploaded tender packages. Respects BPPA e-GP terms; no unauthorized scraping."
        actions={
          <Button
            variant="accent"
            size="md"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => {
              setError(null);
              setShowCreate(true);
            }}
          >
            Add Tender Package
          </Button>
        }
      />

      {/* Filter Bar */}
      <Card padded={false} className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px]">
            <Input
              type="search"
              compact
              aria-label="Search tenders"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, procuring entity, or e-GP ID..."
              leftIcon={<Search className="w-3.5 h-3.5" />}
            />
          </div>

          <div className="w-40">
            <Select
              compact
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="WORKS">WORKS</option>
              <option value="GOODS">GOODS</option>
              <option value="SERVICES">SERVICES</option>
              <option value="CONSULTING">CONSULTING</option>
            </Select>
          </div>

          <div className="w-40">
            <Select
              compact
              aria-label="Filter by district"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
            >
              <option value="ALL">All Districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>

          <Button
            variant={watchlistOnly ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<Bookmark className="w-3.5 h-3.5" />}
            onClick={() => setWatchlistOnly((v) => !v)}
          >
            Watchlist Only
          </Button>
        </div>
      </Card>

      {/* Tender Table */}
      <Card padded={false} className="overflow-hidden">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.id}
          sortBy={sortBy}
          sortDir={sortDir}
          onSort={handleSort}
          empty={
            <EmptyState
              icon={<FolderKanban className="w-5 h-5" />}
              title="No matching tender packages"
              description="Adjust your search or filter criteria, or register a new tender opportunity to begin extraction."
              action={
                hasFilters ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setCategoryFilter('ALL');
                      setDistrictFilter('ALL');
                      setWatchlistOnly(false);
                    }}
                  >
                    Clear Filters
                  </Button>
                ) : (
                  <Button
                    variant="accent"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setShowCreate(true)}
                  >
                    Add Tender Package
                  </Button>
                )
              }
            />
          }
        />
      </Card>

      {/* Register Tender Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Register Tender Opportunity"
        subtitle="Create a workspace package so you can upload PDF, DOCX, or XLSX tender documents for extraction."
        maxWidth="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-tender-form"
              variant="accent"
              size="sm"
              loading={saving}
            >
              Save & Upload Documents
            </Button>
          </>
        }
      >
        <form id="create-tender-form" onSubmit={handleCreate} className="space-y-4">
          {error && <AlertBanner variant="error">{error}</AlertBanner>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Tender Title" htmlFor="tnd-title" required>
              <Input
                id="tnd-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Construction of Bridge on Rural Road..."
              />
            </Field>
            <Field label="Procuring Entity" htmlFor="tnd-entity" required>
              <Input
                id="tnd-entity"
                required
                value={newEntity}
                onChange={(e) => setNewEntity(e.target.value)}
                placeholder="e.g. Executive Engineer, LGED Cumilla"
              />
            </Field>
            <Field label="e-GP / Tender ID" htmlFor="tnd-ref">
              <Input
                id="tnd-ref"
                mono
                value={newRef}
                onChange={(e) => setNewRef(e.target.value)}
                placeholder="e.g. e-GP/1048291"
              />
            </Field>
            <Field label="Agency / Ministry" htmlFor="tnd-ministry">
              <Input
                id="tnd-ministry"
                value={newMinistry}
                onChange={(e) => setNewMinistry(e.target.value)}
                placeholder="e.g. LGED / RHD / BPDB"
              />
            </Field>
            <Field label="Procurement Category" htmlFor="tnd-cat">
              <Select
                id="tnd-cat"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as TenderCategory)}
              >
                <option value="WORKS">WORKS</option>
                <option value="GOODS">GOODS</option>
                <option value="SERVICES">SERVICES</option>
                <option value="CONSULTING">CONSULTING</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="District" htmlFor="tnd-dist">
                <Input
                  id="tnd-dist"
                  value={newDistrict}
                  onChange={(e) => setNewDistrict(e.target.value)}
                />
              </Field>
              <Field label="Submission Deadline" htmlFor="tnd-date">
                <Input
                  id="tnd-date"
                  type="date"
                  mono
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Estimated Value (BDT, optional)" htmlFor="tnd-val">
              <Input
                id="tnd-val"
                type="number"
                min={0}
                mono
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="e.g. 85000000"
              />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
};

interface TenderDetailViewProps {
  tender: Tender;
  requirements: ExtractedRequirement[];
  tasks: WorkspaceTask[];
  notes: TenderNote[];
  onRefreshDetail: () => Promise<void>;
  onNavigateTab: (tab: 'analysis' | 'compliance' | 'boq' | 'bid-workspace') => void;
}

export const TenderDetailView: React.FC<TenderDetailViewProps> = ({
  tender,
  requirements,
  tasks,
  notes,
  onRefreshDetail,
  onNavigateTab,
}) => {
  const { pushToast } = useToast();
  const [status, setStatus] = useState<TenderStatus>(tender.status);
  const [score, setScore] = useState<string>(
    tender.bidNoBidScore !== null ? String(tender.bidNoBidScore) : ''
  );
  const [rationale, setRationale] = useState(tender.bidNoBidRationale);
  const [taskTitle, setTaskTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);

  // Sync decision form state whenever active tender switches from header selector
  useEffect(() => {
    setStatus(tender.status);
    setScore(tender.bidNoBidScore !== null ? String(tender.bidNoBidScore) : '');
    setRationale(tender.bidNoBidRationale);
  }, [tender.id, tender.status, tender.bidNoBidScore, tender.bidNoBidRationale]);

  const handleSaveDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDecision(true);
    try {
      await apiFetch(`/api/tenders/${tender.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          bidNoBidScore: score ? Number(score) : null,
          bidNoBidRationale: rationale,
        }),
      });
      await onRefreshDetail();
      pushToast({
        title: 'Decision saved',
        description: `Stage updated to ${status.replace(/_/g, ' ')}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save decision.',
        tone: 'error',
      });
    } finally {
      setSavingDecision(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    try {
      await apiFetch(`/api/tenders/${tender.id}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle.trim(), priority: 'HIGH' }),
      });
      setTaskTitle('');
      await onRefreshDetail();
      pushToast({ title: 'Action item added', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to add task',
        description: err instanceof Error ? err.message : 'Unable to create task.',
        tone: 'error',
      });
    }
  };

  const handleToggleTask = async (task: WorkspaceTask) => {
    const next = task.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await onRefreshDetail();
    } catch (err) {
      pushToast({
        title: 'Task update failed',
        description: err instanceof Error ? err.message : 'Unable to update task.',
        tone: 'error',
      });
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    try {
      await apiFetch(`/api/tenders/${tender.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ body: noteBody.trim() }),
      });
      setNoteBody('');
      await onRefreshDetail();
      pushToast({ title: 'Internal note recorded', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to post note',
        description: err instanceof Error ? err.message : 'Unable to save note.',
        tone: 'error',
      });
    }
  };

  const doneCount = tasks.filter((t) => t.status === 'DONE').length;

  return (
    <div className="space-y-6">
      <Card tone="navy">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-mono text-white/70">
            {tender.tenderRef} · {tender.sourceType} · {tender.ministryOrAgency} · {tender.district}
          </p>
          <StatusLabel tone={statusTone(tender.status)} className="text-white/95">
            {tender.status.replace(/_/g, ' ')}
          </StatusLabel>
        </div>

        <h1 className="font-display text-xl sm:text-2xl font-bold mt-2 tracking-tight">
          {tender.title}
        </h1>
        <p className="text-sm text-white/80 mt-2 max-w-4xl leading-relaxed">
          {tender.summary || tender.sourceNote}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-white/15 text-xs">
          <div>
            <p className="text-white/60">Submission Deadline</p>
            <p className="font-mono font-semibold text-sm mt-1 tabular-nums">
              {tender.submissionDeadline.slice(0, 10)}
            </p>
          </div>
          <div>
            <p className="text-white/60">Estimated Value</p>
            <p className="font-mono font-semibold text-sm mt-1 tabular-nums">
              {tender.estimatedValueBdt ? `৳${tender.estimatedValueBdt.toLocaleString()}` : 'Not stated'}
            </p>
          </div>
          <div>
            <p className="text-white/60">Tender Security</p>
            <p className="font-mono font-semibold text-sm mt-1 tabular-nums">
              {tender.tenderSecurityBdt ? `৳${tender.tenderSecurityBdt.toLocaleString()}` : 'Verify TDS'}
            </p>
          </div>
          <div>
            <p className="text-white/60">Extracted Clauses</p>
            <p className="font-mono font-semibold text-sm mt-1 tabular-nums">
              {requirements.length} clauses
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 mt-6">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileSearch className="w-3.5 h-3.5" />}
            onClick={() => onNavigateTab('analysis')}
          >
            Document Analysis
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="bg-white/10 text-white hover:bg-white/20 hover:text-white"
            leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
            onClick={() => onNavigateTab('compliance')}
          >
            Compliance Matrix
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="bg-white/10 text-white hover:bg-white/20 hover:text-white"
            leftIcon={<Calculator className="w-3.5 h-3.5" />}
            onClick={() => onNavigateTab('boq')}
          >
            BOQ Calculator
          </Button>
          <Button
            variant="accent"
            size="sm"
            leftIcon={<FileEdit className="w-3.5 h-3.5" />}
            onClick={() => onNavigateTab('bid-workspace')}
          >
            Bid Preparation
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Bid/No-Bid Governance */}
        <Card className="lg:col-span-5">
          <form onSubmit={handleSaveDecision} className="space-y-4">
            <SectionHeader
              title="Bid / No-Bid Decision Support"
              subtitle="Human qualification sign-off and pipeline tracking"
            />
            <Field label="Pipeline Stage" htmlFor="bnb-status">
              <Select
                id="bnb-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TenderStatus)}
              >
                {(
                  [
                    'DISCOVERED',
                    'EVALUATING',
                    'GO',
                    'NO_GO',
                    'PREPARING',
                    'SUBMITTED',
                    'ARCHIVED',
                  ] as TenderStatus[]
                ).map((st) => (
                  <option key={st} value={st}>
                    {st.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Internal Readiness Score (0–100)"
              htmlFor="bnb-score"
              hint="Manual team assessment after TDS & compliance review"
            >
              <Input
                id="bnb-score"
                type="number"
                min={0}
                max={100}
                mono
                value={score}
                onChange={(e) => setScore(e.target.value)}
                placeholder="e.g. 82"
              />
            </Field>

            <Field label="Decision Rationale" htmlFor="bnb-rat">
              <Textarea
                id="bnb-rat"
                rows={4}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Document commercial margin expectations, similar experience fit, and risk factors..."
              />
            </Field>

            <Button type="submit" variant="primary" className="w-full" loading={savingDecision}>
              Save Decision & Stage
            </Button>
          </form>
        </Card>

        {/* Tasks & Notes */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="space-y-4">
            <SectionHeader
              title="Bid Team Action Checklist"
              subtitle={
                tasks.length > 0
                  ? `${doneCount} of ${tasks.length} items completed`
                  : 'Assign clearance, bank security, and document tasks'
              }
            />
            <form onSubmit={handleAddTask} className="flex gap-2">
              <div className="flex-1">
                <Input
                  type="text"
                  compact
                  aria-label="New task title"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Add action item (e.g. Confirm Pay Order from bank)..."
                />
              </div>
              <Button type="submit" variant="accent" size="sm">
                Add Task
              </Button>
            </form>

            <div className="divide-y divide-[#0B192C]/10">
              {tasks.length === 0 ? (
                <p className="text-xs text-[#0B192C]/60 py-3">
                  No action items assigned yet for this tender.
                </p>
              ) : (
                tasks.map((task) => {
                  const isDone = task.status === 'DONE';
                  return (
                    <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleTask(task)}
                        className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
                      >
                        {isDone ? (
                          <CheckSquare className="w-4 h-4 shrink-0 text-[#15803D]" />
                        ) : (
                          <Square className="w-4 h-4 shrink-0 text-[#0B192C]/35 group-hover:text-[#D95D16]" />
                        )}
                        <span
                          className={`text-sm truncate ${
                            isDone ? 'line-through text-[#0B192C]/45' : 'text-[#0B192C]'
                          }`}
                        >
                          {task.title}
                        </span>
                      </button>
                      <span className="text-xs font-mono tabular-nums text-[#0B192C]/55 shrink-0">
                        {task.dueDate}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          <Card className="space-y-4">
            <SectionHeader
              title="Internal Notes"
              subtitle="Pre-bid clarifications, site visit observations, and margin notes"
            />
            <form onSubmit={handleAddNote} className="flex gap-2">
              <div className="flex-1">
                <Input
                  type="text"
                  compact
                  aria-label="Add internal note"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Record pre-bid clarification or pricing assumption..."
                />
              </div>
              <Button type="submit" variant="primary" size="sm">
                Post Note
              </Button>
            </form>
            <div className="space-y-2.5">
              {notes.length === 0 ? (
                <p className="text-xs text-[#0B192C]/60 py-1">No internal notes recorded yet.</p>
              ) : (
                notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#0B192C]/10 text-sm"
                  >
                    <p className="text-[#0B192C] leading-relaxed">{n.body}</p>
                    <p className="text-xs font-mono text-[#0B192C]/55 mt-1.5">
                      {n.authorName} · {n.createdAt.slice(0, 10)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
