import React from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  tone?: 'default' | 'subtle' | 'navy';
}

export const Card: React.FC<CardProps> = ({
  padded = true,
  tone = 'default',
  className = '',
  children,
  ...rest
}) => {
  const toneClass =
    tone === 'navy'
      ? 'bg-[#0B192C] text-white border-[#0B192C]'
      : tone === 'subtle'
        ? 'bg-[#FAF9F6] text-[#0B192C] border-[#0B192C]/10'
        : 'bg-white text-[#0B192C] border-[#0B192C]/12 shadow-[0_1px_2px_rgba(11,25,44,0.03)]';

  return (
    <div
      className={`rounded-xl border ${toneClass} ${padded ? 'p-5 sm:p-6' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  description,
  actions,
}) => (
  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
    <div className="min-w-0">
      {eyebrow && (
        <p className="text-[11px] font-mono font-medium uppercase tracking-wider text-[#0B192C]/55 mb-1">
          {eyebrow}
        </p>
      )}
      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B192C]">{title}</h1>
      {description && (
        <p className="text-xs sm:text-sm text-[#0B192C]/65 mt-1 max-w-3xl leading-relaxed">
          {description}
        </p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  icon,
  actions,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="flex items-center gap-2.5 min-w-0">
      {icon && <span className="text-[#D95D16] shrink-0">{icon}</span>}
      <div className="min-w-0">
        <h2 className="font-display text-sm sm:text-base font-bold text-[#0B192C] truncate">
          {title}
        </h2>
        {subtitle && <p className="text-xs text-[#0B192C]/60 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  helper?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'navy';
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  helper,
  tone = 'default',
  icon,
  action,
}) => {
  const isNavy = tone === 'navy';
  const valueTone =
    tone === 'success'
      ? 'text-[#15803D]'
      : tone === 'warning'
        ? 'text-[#B45309]'
        : tone === 'danger'
          ? 'text-[#B91C1C]'
          : isNavy
            ? 'text-[#FDBA74]'
            : 'text-[#0B192C]';

  return (
    <Card
      tone={isNavy ? 'navy' : 'default'}
      padded={false}
      className="p-5 flex flex-col justify-between transition-colors hover:border-[#0B192C]/22"
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`text-xs font-medium ${isNavy ? 'text-white/70' : 'text-[#0B192C]/60'}`}>
          {label}
        </p>
        {icon && (
          <span className={isNavy ? 'text-white/60' : 'text-[#0B192C]/40'}>{icon}</span>
        )}
      </div>
      <p className={`font-mono text-xl xl:text-[22px] font-bold mt-2 tabular-nums leading-snug ${valueTone}`}>
        {value}
      </p>
      {(helper || action) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {helper && (
            <p className={`text-xs truncate ${isNavy ? 'text-white/65' : 'text-[#0B192C]/55'}`}>
              {helper}
            </p>
          )}
          {action}
        </div>
      )}
    </Card>
  );
};

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent' | 'navy';

const DOT_TONE_MAP: Record<StatusTone, string> = {
  neutral: 'bg-[#0B192C]/35',
  success: 'bg-[#15803D]',
  warning: 'bg-[#B45309]',
  danger: 'bg-[#B91C1C]',
  accent: 'bg-[#D95D16]',
  navy: 'bg-[#0B192C]',
};

const TEXT_TONE_MAP: Record<StatusTone, string> = {
  neutral: 'text-[#0B192C]/75',
  success: 'text-[#15803D]',
  warning: 'text-[#B45309]',
  danger: 'text-[#B91C1C]',
  accent: 'text-[#C25010]',
  navy: 'text-[#0B192C]',
};

/**
 * Editorial unboxed status marker (no pill/capsule clutter on static metadata).
 */
export const StatusLabel: React.FC<{
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
  showDot?: boolean;
}> = ({ tone = 'neutral', children, className = '', showDot = true }) => (
  <span
    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-tight whitespace-nowrap ${TEXT_TONE_MAP[tone]} ${className}`}
  >
    {showDot && (
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_TONE_MAP[tone]}`}
      />
    )}
    {children}
  </span>
);

export const AlertBanner: React.FC<{
  variant: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ variant, title, children, className = '' }) => {
  const styles =
    variant === 'error'
      ? 'bg-[#B91C1C]/8 border-[#B91C1C]/25 text-[#991B1B]'
      : variant === 'success'
        ? 'bg-[#15803D]/8 border-[#15803D]/25 text-[#166534]'
        : variant === 'warning'
          ? 'bg-[#B45309]/8 border-[#B45309]/25 text-[#92400E]'
          : 'bg-[#0B192C]/4 border-[#0B192C]/15 text-[#0B192C]';

  const Icon =
    variant === 'error'
      ? AlertCircle
      : variant === 'success'
        ? CheckCircle2
        : variant === 'warning'
          ? ShieldAlert
          : Info;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`px-4 py-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${styles} ${className}`}
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="py-12 px-6 text-center flex flex-col items-center justify-center max-w-md mx-auto">
    {icon && (
      <div className="w-10 h-10 rounded-lg bg-[#0B192C]/5 text-[#0B192C]/55 flex items-center justify-center mb-3">
        {icon}
      </div>
    )}
    <h3 className="font-display text-sm font-bold text-[#0B192C]">{title}</h3>
    <p className="text-xs text-[#0B192C]/65 mt-1 leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-md bg-[#0B192C]/8 ${className}`}
  />
);

export const ProgressBar: React.FC<{
  value: number;
  max?: number;
  label?: string;
  tone?: 'accent' | 'navy' | 'success';
}> = ({ value, max = 100, label, tone = 'accent' }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  const barColor =
    tone === 'success' ? 'bg-[#15803D]' : tone === 'navy' ? 'bg-[#0B192C]' : 'bg-[#D95D16]';

  return (
    <div
      role="progressbar"
      aria-label={label || 'Progress'}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="w-full h-2 bg-[#0B192C]/10 rounded-full overflow-hidden"
    >
      <div
        className={`h-full ${barColor} transition-all duration-300 rounded-full`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};
