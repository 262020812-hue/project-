import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CalendarClock,
  FileSearch,
  FileText,
  FolderLock,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Button,
  Card,
  EmptyState,
  MetricCard,
  PageHeader,
  SectionHeader,
  Skeleton,
  StatusLabel,
} from './ui';
import type {
  CompanyDocument,
  LanguageCode,
  Tenant,
  Tender,
  WorkspaceNotification,
} from '../types/domain';
import { TRANSLATIONS } from '../i18n/translations';

interface DashboardSummaryData {
  recentFiles: Array<{
    id: string;
    tenderId: string;
    filename: string;
    pageCount: number;
    tenderTitle: string;
    tenderRef: string;
    createdAt: string;
  }>;
  missingRequirementsCount: number;
  recentActivities: Array<{
    id: string;
    action: string;
    details: string;
    actorEmail: string;
    createdAt: string;
  }>;
}

interface DashboardViewProps {
  language: LanguageCode;
  tenant: Tenant;
  tenders: Tender[];
  documents: CompanyDocument[];
  notifications: WorkspaceNotification[];
  onSelectTender: (
    tenderId: string,
    targetTab: 'tender-detail' | 'analysis' | 'compliance' | 'boq' | 'bid-workspace'
  ) => void;
  onNavigate: (view: 'tenders' | 'documents' | 'notifications' | 'analysis') => void;
}

function formatCroreBdt(val: number): string {
  if (!val) return '৳0';
  return `৳${(val / 10_000_000).toFixed(2)} Cr`;
}

function daysRemaining(iso: string): number {
  const diff = Date.parse(iso) - Date.now();
  return Math.ceil(diff / 86_400_000);
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  language,
  tenant,
  tenders,
  documents,
  notifications,
  onSelectTender,
  onNavigate,
}) => {
  const t = TRANSLATIONS[language];
  const [summaryData, setSummaryData] = useState<DashboardSummaryData | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingSummary(true);
    apiFetch<DashboardSummaryData>('/api/dashboard')
      .then((res) => {
        if (active) setSummaryData(res);
      })
      .catch(() => {
        // non-blocking
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, [tenant.id, tenders.length, documents.length]);

  const activeTenders = tenders.filter((x) => x.status !== 'ARCHIVED' && x.status !== 'NO_GO');
  const totalPipelineBdt = activeTenders.reduce((acc, x) => acc + (x.estimatedValueBdt ?? 0), 0);
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const missingCount = summaryData?.missingRequirementsCount ?? 0;
  const recentFiles = summaryData?.recentFiles ?? [];
  const recentActivities = summaryData?.recentActivities ?? [];

  const expiringDocs = documents.filter((d) => {
    if (!d.expiryDate) return false;
    const days = daysRemaining(d.expiryDate);
    return days <= 45;
  });

  const stageCounts = ['DISCOVERED', 'EVALUATING', 'GO', 'PREPARING', 'SUBMITTED'].map((stage) => {
    const items = tenders.filter((x) => x.status === stage);
    const valueCr = items.reduce((sum, x) => sum + (x.estimatedValueBdt ?? 0), 0) / 10_000_000;
    return {
      stage,
      count: items.length,
      valueCr: Number(valueCr.toFixed(2)),
    };
  });

  const urgentTenders = [...activeTenders]
    .sort((a, b) => Date.parse(a.submissionDeadline) - Date.parse(b.submissionDeadline))
    .slice(0, 4);

  const primaryTender = urgentTenders[0] ?? tenders[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${tenant.name} · ${tenant.plan} Plan`}
        title={t.dashTitle}
        description="Real-time operational metrics across uploaded tenders, checklist gaps, statutory expiry tracking, and team audit logs."
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              leftIcon={<FolderLock className="w-3.5 h-3.5" />}
              onClick={() => onNavigate('documents')}
            >
              Company Vault
            </Button>
            {primaryTender && (
              <Button
                variant="secondary"
                size="md"
                leftIcon={<FileSearch className="w-3.5 h-3.5" />}
                onClick={() => onSelectTender(primaryTender.id, 'analysis')}
              >
                Open Document Analysis
              </Button>
            )}
            <Button
              variant="accent"
              size="md"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => onNavigate('tenders')}
            >
              Browse & Upload Tenders
            </Button>
          </>
        }
      />

      {/* KPI Grid (100% Real User Data — Zero Fake Stats) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Uploaded Tenders"
          value={tenders.length}
          helper={`${formatCroreBdt(totalPipelineBdt)} active value`}
          icon={<FileText className="w-4 h-4" />}
        />
        <MetricCard
          label="Missing Requirements"
          value={loadingSummary ? '—' : missingCount}
          tone={missingCount > 0 ? 'danger' : 'default'}
          helper="Checklists & compliance matrix"
          icon={<ShieldAlert className="w-4 h-4" />}
        />
        <MetricCard
          label="Vault Expiry Warnings"
          value={expiringDocs.length}
          tone={expiringDocs.length > 0 ? 'warning' : 'success'}
          helper={`${documents.length} total vault document(s)`}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <MetricCard
          label="AI Credits Remaining"
          value={`${Math.max(0, tenant.aiCreditsLimit - tenant.aiCreditsUsed)} / ${tenant.aiCreditsLimit}`}
          tone="navy"
          helper={`${unreadNotifs} unread workspace alert(s)`}
          icon={<Sparkles className="w-4 h-4" />}
        />
      </div>

      {/* Main Split: Recharts Pipeline + Urgent Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 space-y-4">
          <SectionHeader
            title="Pipeline Value by Stage (Crore BDT)"
            subtitle="Live breakdown computed from workspace tender records"
          />
          {tenders.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No tender packages yet"
              description="Create or upload your first tender package to visualize pipeline value and submission deadlines."
              action={
                <Button variant="accent" size="sm" onClick={() => onNavigate('tenders')}>
                  Create Your First Tender
                </Button>
              }
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height={248}>
                <BarChart data={stageCounts} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip
                    formatter={(value) => [`৳${Number(value ?? 0)} Cr`, 'Estimated Value']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="valueCr"
                    fill="#0B192C"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <SectionHeader
              title="Upcoming Deadlines"
              icon={<CalendarClock className="w-4 h-4" />}
              actions={
                <button
                  type="button"
                  onClick={() => onNavigate('tenders')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#D95D16] hover:underline cursor-pointer"
                >
                  <span>All tenders</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            />

            {urgentTenders.length === 0 ? (
              <EmptyState
                title="No active deadlines"
                description="Add a tender package in Tender Discovery to track e-GP closing dates."
              />
            ) : (
              <div className="divide-y divide-[#0B192C]/10">
                {urgentTenders.map((item) => {
                  const days = daysRemaining(item.submissionDeadline);
                  return (
                    <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectTender(item.id, 'tender-detail')}
                          className="text-sm font-semibold text-[#0B192C] hover:text-[#D95D16] text-left truncate block max-w-full cursor-pointer"
                        >
                          {item.title}
                        </button>
                        <p className="text-xs text-[#0B192C]/60 mt-0.5 truncate">
                          {item.ministryOrAgency} · {item.status} · {item.district}
                        </p>
                      </div>
                      <StatusLabel tone={days <= 7 ? 'danger' : 'warning'} className="font-mono shrink-0">
                        {days}d left
                      </StatusLabel>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recently Analyzed Documents & Recent Workspace Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <SectionHeader
            title="Recently Uploaded & Analyzed Documents"
            icon={<FileText className="w-4 h-4" />}
          />
          {loadingSummary ? (
            <div className="space-y-3 py-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : recentFiles.length === 0 ? (
            <EmptyState
              title="No tender files indexed"
              description="Open any tender package and upload PDF, DOCX, XLSX, or CSV tender files for AI extraction."
            />
          ) : (
            <div className="divide-y divide-[#0B192C]/10">
              {recentFiles.map((f) => (
                <div key={f.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectTender(f.tenderId, 'analysis')}
                      className="text-xs font-semibold text-[#0B192C] hover:text-[#D95D16] truncate block max-w-full cursor-pointer text-left"
                    >
                      {f.filename}
                    </button>
                    <p className="text-[11px] text-[#0B192C]/60 truncate mt-0.5">
                      {f.tenderRef} · {f.tenderTitle}
                    </p>
                  </div>
                  <StatusLabel tone="neutral" className="font-mono shrink-0">
                    {f.pageCount}p
                  </StatusLabel>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader title="Recent Activities" icon={<Activity className="w-4 h-4" />} />
          {loadingSummary ? (
            <div className="space-y-3 py-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : recentActivities.length === 0 ? (
            <EmptyState
              title="No workspace activity yet"
              description="Uploads, compliance evaluations, and bid sign-offs will appear here."
            />
          ) : (
            <div className="divide-y divide-[#0B192C]/10">
              {recentActivities.slice(0, 6).map((act) => (
                <div key={act.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0B192C]">{act.action.replace(/_/g, ' ')}</p>
                    <p className="text-[#0B192C]/65 truncate mt-0.5">{act.details}</p>
                  </div>
                  <span className="font-mono text-[11px] text-[#0B192C]/50 shrink-0 tabular-nums">
                    {act.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Document Expiry Alerts & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <SectionHeader
            title="Statutory Document Expiry Guard"
            icon={<AlertTriangle className="w-4 h-4" />}
            actions={
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="text-xs font-semibold text-[#D95D16] hover:underline cursor-pointer"
              >
                Manage Vault
              </button>
            }
          />
          {documents.length === 0 ? (
            <EmptyState
              title="No statutory records registered"
              description="Upload Trade License, e-TIN, VAT/BIN, or bank solvency letters in Document Vault."
            />
          ) : expiringDocs.length === 0 ? (
            <div className="p-4 rounded-lg bg-[#15803D]/8 border border-[#15803D]/20 text-xs font-medium text-[#15803D]">
              All dated statutory documents in your vault have &gt;45 days remaining validity.
            </div>
          ) : (
            <div className="divide-y divide-[#0B192C]/10">
              {expiringDocs.slice(0, 6).map((doc) => {
                const days = doc.expiryDate ? daysRemaining(doc.expiryDate) : 0;
                return (
                  <div key={doc.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0B192C] truncate">{doc.title}</p>
                      <p className="text-xs text-[#0B192C]/60 font-mono mt-0.5">
                        {doc.documentNumber} · Expires {doc.expiryDate}
                      </p>
                    </div>
                    <StatusLabel tone={days < 0 ? 'danger' : 'warning'} className="font-mono shrink-0">
                      {days < 0 ? `Expired ${Math.abs(days)}d ago` : `${days}d left`}
                    </StatusLabel>
                  </div>
                );
              })}
              {expiringDocs.length > 6 && (
                <p className="pt-3 text-xs text-[#0B192C]/65">
                  Showing 6 of {expiringDocs.length} expiring documents. Open Vault to review all.
                </p>
              )}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader
            title="Active Bid Preparation Jump-Links"
            icon={<FileSearch className="w-4 h-4" />}
          />
          {urgentTenders.length === 0 ? (
            <EmptyState
              title="No active tenders"
              description="Create a tender package to jump directly into Document Analysis, Compliance, and BOQ tools."
            />
          ) : (
            <div className="space-y-3">
              {urgentTenders.slice(0, 2).map((tnd) => (
                <div
                  key={tnd.id}
                  className="p-4 rounded-lg border border-[#0B192C]/10 bg-[#FAF9F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B192C] truncate">{tnd.title}</p>
                    <p className="text-xs text-[#0B192C]/60 font-mono mt-0.5 truncate">
                      {tnd.tenderRef} · {tnd.procurementMethod}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => onSelectTender(tnd.id, 'analysis')}
                    >
                      Docs
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => onSelectTender(tnd.id, 'compliance')}
                    >
                      Compliance
                    </Button>
                    <Button
                      variant="accent"
                      size="xs"
                      onClick={() => onSelectTender(tnd.id, 'boq')}
                    >
                      BOQ
                    </Button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B192C]/70 hover:text-[#0B192C] cursor-pointer pt-1"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#D95D16]" />
                <span>Review {unreadNotifs} unread deadline & compliance notifications</span>
              </button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
