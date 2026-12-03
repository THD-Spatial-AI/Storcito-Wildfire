import type { ReactNode } from 'react';
import type { Model } from '@/features/model-dashboard';
import { useTranslation } from '@/i18n';
import { RiskLevelLabel } from '@/components/shared/RiskClassSwatch';
import type { DayDistribution } from '../hooks/useDailyRiskDistribution';
import { scoreToRiskLevel, type RiskMetrics } from '../hooks/useRiskMetrics';
import { RISK_LEVELS } from '../viewer-config';

interface Props {
  model: Model | null;
  metrics: RiskMetrics;
  ready: boolean;
  loading: boolean;
  error: string | null;
  days: DayDistribution[];
  dailyLoading: boolean;
  dailyError: string | null;
}

const CELL = 'border-b border-border px-4 py-3 text-left align-top';

// scrollable captioned table
function TableRegion({ title, headers, className = '', children }: { title: string; headers: string[]; className?: string; children: ReactNode }) {
  return (
    <div role="region" tabIndex={0} aria-label={title} className={`${className} overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-ring`}>
      <table className="w-full text-sm">
        <caption className="px-4 py-3 text-left font-semibold">{title}</caption>
        <thead className="bg-muted"><tr>{headers.map(label => <th key={label} scope="col" className={CELL}>{label}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function RiskResultsTable({ model, metrics, ready, loading, error, days, dailyLoading, dailyError }: Props) {
  const { t, i18n } = useTranslation();
  const number = (value: number | null | undefined, digits = 2) =>
    typeof value === 'number' && Number.isFinite(value)
      ? new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value) : '—';
  const day = (value?: string) => value
    ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(i18n.language) : '—';
  const riskName = (value: string | null) => value ? t(`modelResults.legend.levels.${value}`) : '—';
  const cell = CELL;
  // shared metric columns
  const metricHeaders = [t('modelResults.table.risk'), t('modelResults.table.score'), t('modelResults.table.area'), t('modelResults.table.affected')];
  const period = model?.from_date === model?.to_date ? day(model?.from_date)
    : `${day(model?.from_date)} – ${day(model?.to_date)}`;

  return (
    <section aria-label={t('modelResults.table.title')} className="h-full overflow-auto bg-background p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{t('modelResults.table.title')}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{model?.title}</p>
      <dl className="my-5 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="font-medium">{t('modelResults.table.location')}</dt><dd>{model?.region || model?.country || '—'}</dd></div>
        <div><dt className="font-medium">{t('modelResults.table.period')}</dt><dd>{period}</dd></div>
      </dl>
      {(loading || dailyLoading) && <p role="status" className="mb-4 text-sm">{t('common.loading')}</p>}
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{t('modelResults.table.loadFailed')}</p>}
      {!loading && !ready && !error && <p role="status" className="mb-4 text-sm">{t('modelResults.table.notReady')}</p>}
      {ready && <>
        <TableRegion title={t('modelResults.table.summary')} headers={[t('modelResults.table.period'), ...metricHeaders]}>
            <tr>
              <th scope="row" className={cell}>{period}</th><td className={cell}>{riskName(metrics.overallRiskLevel)}</td>
              <td className={cell}>{number(metrics.overallRiskScore)} / 5</td><td className={cell}>{number(metrics.totalAreaKm2)}</td><td className={cell}>{number(metrics.affectedAreaKm2)}</td>
            </tr>
        </TableRegion>
        <TableRegion className="mt-5" title={t('modelResults.table.distribution')} headers={[metricHeaders[0], t('modelResults.table.share'), t('modelResults.table.estimatedArea')]}>
            {RISK_LEVELS.map(level => {
              const share = metrics.riskDistribution?.[level.metricKey];
              const area = typeof share === 'number' && typeof metrics.totalAreaKm2 === 'number' ? share / 100 * metrics.totalAreaKm2 : null;
              return <tr key={level.id}><th scope="row" className={cell}><RiskLevelLabel level={level} className="gap-2" /></th><td className={cell}>{number(share, 1)}%</td><td className={cell}>{number(area)}</td></tr>;
            })}
        </TableRegion>
        <p className="mt-2 text-xs text-muted-foreground">{t('modelResults.table.samplingNote', { count: metrics.sampleCount ?? 0 })}</p>
      </>}
      {dailyError && <p role="alert" className="mt-5 text-sm text-destructive">{t('modelResults.table.dailyFailed')}</p>}
      {days.length > 0 && <TableRegion className="mt-5" title={t('modelResults.table.daily')} headers={[t('modelResults.table.date'), ...metricHeaders]}>
          {days.map(value => {
            const score = value.valid_samples > 0 ? RISK_LEVELS.reduce((sum, level) => sum + level.value * (value.distribution[level.id] ?? 0), 0) / value.valid_samples : null;
            const area = RISK_LEVELS.reduce((sum, level) => sum + (value.area_km2[level.id] ?? 0), 0);
            return <tr key={value.date}><th scope="row" className={cell}>{day(value.date)}</th><td className={cell}>{riskName(score === null ? null : scoreToRiskLevel(score))}</td><td className={cell}>{number(score)} / 5</td><td className={cell}>{number(area)}</td><td className={cell}>{number(value.area_km2.high + value.area_km2.very_high)}</td></tr>;
          })}
      </TableRegion>}
    </section>
  );
}
