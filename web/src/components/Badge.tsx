import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tag, WarningSeverity } from '../api/types';
import { Icon, type IconName } from './Icon';

export type BadgeTone = 'neutral' | 'info' | 'positive' | 'warning' | 'critical' | 'accent';

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'border-line-strong bg-surface-2 text-ink-2',
  info: 'border-[var(--tag-m-fg)] bg-[var(--tag-m-bg)] text-[var(--tag-m-fg)]',
  positive: 'border-pos bg-[var(--pos-soft)] text-pos',
  warning: 'border-warn-border bg-warn-soft text-warn',
  critical: 'border-neg bg-neg-soft text-neg',
  accent: 'border-accent bg-accent-soft text-accent',
};

type BadgeProps = {
  tone?: BadgeTone;
  icon?: IconName;
  children: ReactNode;
  title?: string;
  className?: string;
};

export function Badge({ tone = 'neutral', icon, children, title, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-medium leading-4 ${toneClasses[tone]} ${className}`}
      title={title}
    >
      {icon ? <Icon name={icon} size={12} /> : null}
      <span>{children}</span>
    </span>
  );
}

type TagBadgeProps = {
  tag: Tag;
  withLabel?: boolean;
  size?: 'sm' | 'md';
  className?: string;
};

export function TagBadge({ tag, withLabel = false, size = 'sm', className = '' }: TagBadgeProps) {
  const { t } = useTranslation();
  const label = t(`tags.${tag}.long`);
  const dimensions = size === 'md' ? 'min-w-[22px] h-[22px] text-[12px] px-1' : '';
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`tag-badge ${dimensions}`}
        data-tag={tag}
        title={`${t(`tags.${tag}.long`)} — ${t(`tags.${tag}.description`)}`}
        aria-label={`${t('source.tag')}: ${label}`}
      >
        {tag}
      </span>
      {withLabel ? <span className="text-xs text-muted">{label}</span> : null}
    </span>
  );
}

type StatusBadgeProps = {
  tone?: BadgeTone;
  icon: IconName;
  children: ReactNode;
  title?: string;
};

export function StatusBadge({ tone = 'neutral', icon, children, title }: StatusBadgeProps) {
  return (
    <Badge tone={tone} icon={icon} title={title}>
      {children}
    </Badge>
  );
}

const severityTone: Record<WarningSeverity, BadgeTone> = {
  info: 'info',
  warning: 'warning',
  critical: 'critical',
};

const severityIcon: Record<WarningSeverity, IconName> = {
  info: 'info',
  warning: 'alert-triangle',
  critical: 'alert-circle',
};

export function SeverityBadge({ severity }: { severity: WarningSeverity }) {
  const { t } = useTranslation();
  return (
    <StatusBadge tone={severityTone[severity]} icon={severityIcon[severity]}>
      {t(`badges.${severity}`)}
    </StatusBadge>
  );
}

export function PlaceholderBadge() {
  const { t } = useTranslation();
  return (
    <span
      className="hatch inline-flex items-center gap-1 rounded border border-warn-border px-1.5 py-0.5 text-xs font-medium text-warn"
      title={t('badges.placeholderLong')}
    >
      <Icon name="flask" size={12} />
      {t('badges.placeholder')}
    </span>
  );
}

export function DataConfidenceBadges({
  lowConfidence,
  smallSample,
  share,
  sample,
}: {
  lowConfidence: boolean;
  smallSample: boolean;
  share: number | null;
  sample: number | null;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {lowConfidence ? (
        <Badge
          tone="warning"
          icon="alert-triangle"
          title={t('badges.lowConfidenceReason', {
            share: share === null ? '—' : `${Math.round(share * 100)}%`,
          })}
        >
          {t('badges.lowConfidence')}
        </Badge>
      ) : null}
      {smallSample ? (
        <Badge
          tone="warning"
          icon="database"
          title={t('badges.smallSampleReason', { n: sample ?? '—' })}
        >
          {t('badges.smallSample')}
        </Badge>
      ) : null}
    </div>
  );
}
