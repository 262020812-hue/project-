import React, { useEffect, useState } from 'react';
import { Bell, CreditCard, Shield, Users } from 'lucide-react';
import { apiFetch } from '../api/client';
import type {
  AuditLogEntry,
  BillingRecord,
  LanguageCode,
  PlanTier,
  Tenant,
  UserAccount,
  WorkspaceNotification,
  WorkspaceRole,
} from '../types/domain';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  MetricCard,
  PageHeader,
  ProgressBar,
  SectionHeader,
  Select,
  Skeleton,
  StatusLabel,
  useToast,
  type TableColumn,
} from './ui';

type TeamMember = {
  id: string;
  email: string;
  fullName: string;
  role: WorkspaceRole;
  createdAt: string;
};

export const TeamManagementView: React.FC = () => {
  const { pushToast } = useToast();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('BID_MANAGER');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ members: TeamMember[] }>('/api/team');
      setMembers(res.members);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiFetch('/api/team', {
        method: 'POST',
        body: JSON.stringify({ email, fullName, role }),
      });
      setEmail('');
      setFullName('');
      await load();
      pushToast({
        title: 'Team member added',
        description: `Assigned role ${role.replace(/_/g, ' ')}.`,
        tone: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (id: string, nextRole: WorkspaceRole) => {
    try {
      await apiFetch(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      await load();
      pushToast({
        title: 'Role updated',
        description: `Member permissions set to ${nextRole.replace(/_/g, ' ')}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Role update failed',
        description: err instanceof Error ? err.message : 'Unable to change role.',
        tone: 'error',
      });
    }
  };

  const columns: Array<TableColumn<TeamMember>> = [
    {
      key: 'name',
      header: 'Member',
      render: (m) => <span className="font-semibold text-[#0B192C]">{m.fullName}</span>,
    },
    {
      key: 'email',
      header: 'Email',
      render: (m) => <span className="font-mono text-xs text-[#0B192C]/80">{m.email}</span>,
    },
    {
      key: 'role',
      header: 'Role & Access',
      render: (m) => (
        <div className="w-44">
          <Select
            compact
            aria-label={`Role for ${m.fullName}`}
            value={m.role}
            onChange={(e) => handleRoleChange(m.id, e.target.value as WorkspaceRole)}
          >
            {(
              ['OWNER', 'ADMIN', 'BID_MANAGER', 'ESTIMATOR', 'REVIEWER', 'VIEWER'] as WorkspaceRole[]
            ).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </div>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (m) => (
        <span className="font-mono text-xs tabular-nums text-[#0B192C]/60">
          {m.createdAt.slice(0, 10)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access & Governance"
        title="Team & Role Permissions"
        description="Enforce least-privilege RBAC across Bid Managers, Estimators (BOQ only, restricted vault masked), Reviewers, and Viewers."
      />

      <Card>
        <form onSubmit={handleInvite} className="space-y-4">
          <SectionHeader
            title="Add Workspace Member"
            icon={<Users className="w-4 h-4" />}
          />
          {error && <AlertBanner variant="error">{error}</AlertBanner>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <Field label="Full Name" htmlFor="team-name" required>
              <Input
                id="team-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Engr. Tariqul Islam"
              />
            </Field>
            <Field label="Work Email" htmlFor="team-email" required>
              <Input
                id="team-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.bd"
              />
            </Field>
            <div className="flex items-end gap-2">
              <Field label="Workspace Role" htmlFor="team-role" className="flex-1">
                <Select
                  id="team-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as WorkspaceRole)}
                >
                  {(
                    ['ADMIN', 'BID_MANAGER', 'ESTIMATOR', 'REVIEWER', 'VIEWER'] as WorkspaceRole[]
                  ).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button type="submit" variant="primary" size="md" loading={saving}>
                Add
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Card padded={false} className="overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={members}
            rowKey={(m) => m.id}
            empty={
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="No team members yet"
                description="Add estimators, bid managers, or reviewers above to collaborate on tenders."
              />
            }
          />
        )}
      </Card>
    </div>
  );
};

interface NotificationsViewProps {
  notifications: WorkspaceNotification[];
  onRefresh: () => Promise<void>;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onRefresh,
}) => {
  const { pushToast } = useToast();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const markRead = async (id: string) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await onRefresh();
      if (id === 'all') {
        pushToast({ title: 'All alerts marked as read', tone: 'info' });
      }
    } catch (err) {
      pushToast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to mark notification read.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Alerts & Deadlines"
        title="Notifications & Deadline Alerts"
        description="Automated alerts for tender submission windows, Trade License / Tax / Solvency expiry, and review requests."
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={unreadCount === 0}
            onClick={() => markRead('all')}
          >
            Mark All Read ({unreadCount})
          </Button>
        }
      />

      <Card padded={false} className="divide-y divide-[#0B192C]/10 overflow-hidden">
        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-5 h-5" />}
            title="No notifications in queue"
            description="Submission deadlines and vault expiry warnings will appear here automatically."
          />
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 sm:px-6 flex items-start justify-between gap-4 ${
                n.read ? 'bg-white' : 'bg-[#FAF9F6]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                    n.read ? 'bg-[#0B192C]/20' : 'bg-[#D95D16]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-sm ${
                        n.read ? 'text-[#0B192C]/70 font-medium' : 'font-semibold text-[#0B192C]'
                      }`}
                    >
                      {n.title}
                    </p>
                    <StatusLabel tone={n.read ? 'neutral' : 'accent'}>
                      {n.type.replace(/_/g, ' ')}
                    </StatusLabel>
                  </div>
                  <p className="text-xs text-[#0B192C]/65 mt-1 leading-relaxed">{n.message}</p>
                  <p className="text-[11px] font-mono text-[#0B192C]/45 mt-1.5 tabular-nums">
                    {n.createdAt.slice(0, 10)}
                  </p>
                </div>
              </div>
              {!n.read && (
                <Button variant="secondary" size="xs" onClick={() => markRead(n.id)}>
                  Mark Read
                </Button>
              )}
            </div>
          ))
        )}
      </Card>
    </div>
  );
};

interface BillingViewProps {
  tenant: Tenant;
  onRefresh: () => Promise<void>;
}

export const BillingView: React.FC<BillingViewProps> = ({ tenant, onRefresh }) => {
  const { pushToast } = useToast();
  const [plans, setPlans] = useState<
    Array<{
      tier: PlanTier;
      label: string;
      monthlyPriceBdt: number;
      aiCreditsLimit: number;
      maxProfiles: number;
      maxSeats: number;
    }>
  >([]);
  const [records, setRecords] = useState<BillingRecord[]>([]);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        plans: typeof plans;
        records: BillingRecord[];
        paymentGatewayConfigured: boolean;
      }>('/api/billing');
      setPlans(res.plans);
      setRecords(res.records);
      setGatewayConfigured(res.paymentGatewayConfigured);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handlePlanSelect = async (tier: PlanTier) => {
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ upgraded: boolean; message?: string }>('/api/billing/plan', {
        method: 'POST',
        body: JSON.stringify({ plan: tier }),
      });
      const msg = res.message || `Updated active plan to ${tier}.`;
      setStatusMsg(msg);
      await load();
      await onRefresh();
      pushToast({ title: 'Subscription request logged', description: msg, tone: 'info' });
    } catch (err) {
      pushToast({
        title: 'Plan request failed',
        description: err instanceof Error ? err.message : 'Unable to process plan request.',
        tone: 'error',
      });
    }
  };

  const ledgerColumns: Array<TableColumn<BillingRecord>> = [
    {
      key: 'plan',
      header: 'Plan',
      render: (r) => <span className="font-semibold text-[#0B192C]">{r.plan}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (r) => (
        <span className="font-mono text-xs tabular-nums">৳{r.amountBdt.toLocaleString()}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusLabel tone={r.status === 'ACTIVE_FREE' ? 'success' : 'warning'}>
          {r.status.replace(/_/g, ' ')}
        </StatusLabel>
      ),
    },
    {
      key: 'note',
      header: 'Details',
      render: (r) => <span className="text-xs text-[#0B192C]/70">{r.note}</span>,
    },
    {
      key: 'date',
      header: 'Date',
      align: 'right',
      render: (r) => (
        <span className="font-mono text-xs tabular-nums text-[#0B192C]/55">
          {r.createdAt.slice(0, 10)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Plan & Quotas"
        title="Subscription & AI Credit Usage"
        description="Transparent SaaS credit metering and pilot invoice ledger for Bangladesh contractors."
        actions={
          <StatusLabel tone={gatewayConfigured ? 'success' : 'warning'}>
            {gatewayConfigured
              ? 'Live Gateway Configured'
              : 'Invoice / Pilot Mode (No Gateway Credentials)'}
          </StatusLabel>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="Current Plan" value={tenant.plan} tone="navy" />
        <MetricCard
          label="AI Analysis Credits Used"
          value={`${tenant.aiCreditsUsed} / ${tenant.aiCreditsLimit}`}
          helper={`${Math.max(0, tenant.aiCreditsLimit - tenant.aiCreditsUsed)} credits remaining`}
        />
        <MetricCard
          label="Workspace Entitlements"
          value={`${tenant.maxProfiles} Profiles · ${tenant.maxSeats} Seats`}
          helper="Enforced across company vault and RBAC seats"
        />
      </div>

      <Card padded={false} className="p-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#0B192C]">Monthly AI Extraction Utilization</span>
          <span className="font-mono tabular-nums text-[#0B192C]/70">
            {tenant.aiCreditsUsed} / {tenant.aiCreditsLimit}
          </span>
        </div>
        <ProgressBar value={tenant.aiCreditsUsed} max={tenant.aiCreditsLimit} label="AI credit usage" />
      </Card>

      {statusMsg && <AlertBanner variant="info">{statusMsg}</AlertBanner>}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {plans.map((p) => {
            const isCurrent = tenant.plan === p.tier;
            return (
              <Card
                key={p.tier}
                tone={isCurrent ? 'navy' : 'default'}
                className="flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs font-bold tracking-wide ${
                        isCurrent ? 'text-[#FDBA74]' : 'text-[#D95D16]'
                      }`}
                    >
                      {p.tier}
                    </p>
                    {isCurrent && (
                      <StatusLabel tone="accent" className="text-[#FDBA74]">
                        Active
                      </StatusLabel>
                    )}
                  </div>
                  <p className="font-mono text-lg font-bold mt-2 tabular-nums">
                    ৳{p.monthlyPriceBdt.toLocaleString()}/mo
                  </p>
                  <p className={`text-xs mt-2 leading-relaxed ${isCurrent ? 'text-white/75' : 'text-[#0B192C]/70'}`}>
                    {p.aiCreditsLimit} AI credits · {p.maxProfiles} profiles · {p.maxSeats} seats
                  </p>
                </div>
                <Button
                  variant={isCurrent ? 'secondary' : 'accent'}
                  size="sm"
                  disabled={isCurrent}
                  onClick={() => handlePlanSelect(p.tier)}
                  className={isCurrent ? 'opacity-60' : 'w-full'}
                >
                  {isCurrent ? 'Active Plan' : p.tier === 'FREE' ? 'Switch to Free' : 'Request Upgrade'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Card padded={false} className="overflow-hidden">
        <div className="p-5 border-b border-[#0B192C]/10">
          <SectionHeader
            title="Billing & Upgrade Ledger"
            icon={<CreditCard className="w-4 h-4" />}
          />
        </div>
        <DataTable
          columns={ledgerColumns}
          rows={records}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={<CreditCard className="w-5 h-5" />}
              title="No billing records yet"
              description="Plan upgrades and invoice requests recorded in this workspace appear here."
            />
          }
        />
      </Card>
    </div>
  );
};

export const AdminAuditView: React.FC = () => {
  const { pushToast } = useToast();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [overview, setOverview] = useState<{
    isSuperAdmin: boolean;
    tenantStats: { total_tenders: number; submitted_count: number };
    reqStats: { total_reqs: number; verified_reqs: number; ambiguous_reqs: number };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [wtpBdt, setWtpBdt] = useState('7500');
  const [rating, setRating] = useState(5);
  const [submittingFb, setSubmittingFb] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<{ logs: AuditLogEntry[] }>('/api/audit-logs').then((r) => setLogs(r.logs)),
      apiFetch<typeof overview>('/api/admin/overview')
        .then((r) => setOverview(r))
        .catch(() => setOverview(null)),
    ]).finally(() => setLoading(false));
  }, []);

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFb(true);
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          category: 'PILOT_VALIDATION',
          rating,
          wtpBdt: wtpBdt ? Number(wtpBdt) : null,
          message: feedbackMsg,
        }),
      });
      setFeedbackMsg('');
      pushToast({
        title: 'Pilot feedback recorded',
        description: 'Logged to workspace validation telemetry.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Unable to save feedback.',
        tone: 'error',
      });
    } finally {
      setSubmittingFb(false);
    }
  };

  const logColumns: Array<TableColumn<AuditLogEntry>> = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (l) => (
        <span className="font-mono text-xs text-[#0B192C]/60 whitespace-nowrap tabular-nums">
          {l.createdAt.slice(0, 19).replace('T', ' ')}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (l) => <span className="font-mono text-xs text-[#0B192C]">{l.actorEmail}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => <StatusLabel tone="neutral">{l.action}</StatusLabel>,
    },
    {
      key: 'details',
      header: 'Details',
      render: (l) => <span className="text-xs text-[#0B192C]/75">{l.details}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Governance"
        title="Admin Governance & Audit Logs"
        description="Immutable security audit trail, human-verification accuracy ratio, and pilot validation feedback capture."
      />

      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Workspace Tenders"
            value={overview.tenantStats.total_tenders || 0}
          />
          <MetricCard
            label="Verified Citations / Total"
            value={`${overview.reqStats.verified_reqs || 0} / ${overview.reqStats.total_reqs || 0}`}
            tone="success"
          />
          <MetricCard
            label="Ambiguous Clauses Flagged"
            value={overview.reqStats.ambiguous_reqs || 0}
            tone="warning"
          />
        </div>
      )}

      {/* Commercial Validation Pilot Feedback Form */}
      <Card>
        <form onSubmit={handleFeedback} className="space-y-4">
          <SectionHeader
            title="Pilot Feedback & Willingness-to-Pay Log"
            icon={<Shield className="w-4 h-4" />}
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Monthly WTP (BDT)" htmlFor="fb-wtp">
              <Input
                id="fb-wtp"
                type="number"
                mono
                value={wtpBdt}
                onChange={(e) => setWtpBdt(e.target.value)}
              />
            </Field>
            <Field label="Usefulness Rating (1–5)" htmlFor="fb-rating">
              <Select
                id="fb-rating"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} / 5
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Observation / Feature Request" htmlFor="fb-msg" required>
              <Input
                id="fb-msg"
                required
                value={feedbackMsg}
                onChange={(e) => setFeedbackMsg(e.target.value)}
                placeholder="e.g. Need RHD SoR preset import..."
              />
            </Field>
          </div>
          <Button type="submit" variant="primary" size="sm" loading={submittingFb}>
            Submit Pilot Feedback
          </Button>
        </form>
      </Card>

      {/* Audit Log Table */}
      <Card padded={false} className="overflow-hidden">
        <div className="p-5 border-b border-[#0B192C]/10">
          <SectionHeader title="Recent Tenant Audit Events" />
        </div>
        {loading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : (
          <DataTable
            columns={logColumns}
            rows={logs}
            rowKey={(l) => l.id}
            empty={
              <EmptyState
                icon={<Shield className="w-5 h-5" />}
                title="No audit events recorded"
                description="Authentication, document access, and bid edits are logged here."
              />
            }
          />
        )}
      </Card>
    </div>
  );
};

interface SettingsViewProps {
  user: UserAccount;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => Promise<void>;
  onRefreshUser: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  language,
  onChangeLanguage,
  onRefreshUser,
}) => {
  const { pushToast } = useToast();
  const [fullName, setFullName] = useState(user.fullName);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user.fullName);
  }, [user.fullName]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/users/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, language }),
      });
      await onRefreshUser();
      pushToast({ title: 'Preferences saved', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save preferences.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        eyebrow="User Preferences"
        title="Account & Workspace Settings"
        description="Configure your display name, bilingual interface preference, and workspace identity."
      />

      <Card>
        <form onSubmit={handleSave} className="space-y-5">
          <Field label="Full Name" htmlFor="set-name" required>
            <Input
              id="set-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>

          <Field
            label="Email (Identity)"
            htmlFor="set-email"
            hint="Managed at workspace authentication level"
          >
            <Input id="set-email" disabled value={user.email} />
          </Field>

          <Field label="Interface Language">
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant={language === 'en' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => onChangeLanguage('en')}
              >
                English
              </Button>
              <Button
                variant={language === 'bn' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => onChangeLanguage('bn')}
              >
                বাংলা (Bangla)
              </Button>
            </div>
          </Field>

          <div className="pt-2 border-t border-[#0B192C]/10 flex justify-end">
            <Button type="submit" variant="accent" size="md" loading={saving}>
              Save Preferences
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
