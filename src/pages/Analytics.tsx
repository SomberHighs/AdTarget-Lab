import { useMemo, useState } from 'react';
import {
  ArrowDown,
  BadgeCheck,
  Eye,
  MousePointerClick,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { TrendChart } from '../components/Charts';
import { PageHeading, SectionTitle, SignalBadge } from '../components/ui';
import { CATEGORIES, SIGNAL_META } from '../engine/constants';
import { aggregateSignalPerformance, bucketSeries, ratesFromTotals } from '../engine/selectors';
import type { LabState } from '../engine/types';
import {
  cx,
  compactNumber,
  fmtCpm,
  fmtInt,
  fmtMoney,
  fmtPct,
} from '../lib/format';

type TrendMetric = 'revenue' | 'clicks' | 'conversions' | 'impressions';

const TREND_METRICS: Record<TrendMetric, { label: string; color: string; format: (value: number) => string; axis: (value: number) => string }> = {
  revenue: {
    label: 'Revenue',
    color: '#3F6212',
    format: (value) => fmtMoney(value),
    axis: (value) => `$${value.toFixed(value < 10 ? 1 : 0)}`,
  },
  clicks: { label: 'Clicks', color: '#C2410C', format: (value) => fmtInt(value), axis: (value) => compactNumber(value) },
  conversions: { label: 'Conversions', color: '#7C3AED', format: (value) => fmtInt(value), axis: (value) => compactNumber(value) },
  impressions: { label: 'Impressions', color: '#0369A1', format: (value) => fmtInt(value), axis: (value) => compactNumber(value) },
};

export function Analytics({ state }: { state: LabState }) {
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('revenue');
  const rates = ratesFromTotals(state);
  const series = useMemo(() => bucketSeries(state.traffic), [state.traffic]);
  const performance = useMemo(
    () => aggregateSignalPerformance(state.campaigns, state.signals),
    [state.campaigns, state.signals],
  );
  const totals = state.totals;

  const funnel = [
    {
      label: 'Ad requests',
      value: totals.requests,
      icon: Send,
      color: '#15181F',
      note: 'Every request enters the auction',
      width: totals.requests > 0 ? 100 : 0,
    },
    {
      label: 'Impressions',
      value: totals.impressions,
      icon: Eye,
      color: '#B45309',
      note: `${fmtPct(totals.requests > 0 ? totals.impressions / totals.requests : 0)} fill rate`,
      width: totals.requests > 0 ? Math.max(2, (totals.impressions / totals.requests) * 100) : 0,
    },
    {
      label: 'Clicks',
      value: totals.clicks,
      icon: MousePointerClick,
      color: '#0369A1',
      note: `${fmtPct(rates.ctr)} click-through rate`,
      width: totals.requests > 0 ? Math.max(1.4, (totals.clicks / totals.requests) * 100) : 0,
    },
    {
      label: 'Conversions',
      value: totals.conversions,
      icon: BadgeCheck,
      color: '#7C3AED',
      note: `${fmtPct(rates.conversionRate)} of clicks convert`,
      width: totals.requests > 0 ? Math.max(0.8, (totals.conversions / totals.requests) * 100) : 0,
    },
  ];

  const trend = TREND_METRICS[trendMetric];
  const trendData = series.map((bucket) => ({ label: bucket.label, value: bucket[trendMetric] }));

  const contexts = CATEGORIES.map((category) => {
    const people = state.players.filter((player) => player.context.category === category);
    const impressions = people.reduce((sum, player) => sum + player.runtime.impressions, 0);
    const clicks = people.reduce((sum, player) => sum + player.runtime.clicks, 0);
    return { category, people: people.length, impressions, clicks, ctr: impressions > 0 ? clicks / impressions : 0 };
  })
    .filter((row) => row.impressions > 0)
    .sort((a, b) => b.impressions - a.impressions);
  const maxContextImpressions = Math.max(...contexts.map((row) => row.impressions), 1);

  const consentedPlayers = state.players.filter((player) => player.crossApp.consented);
  const reachableSegments = new Set(consentedPlayers.flatMap((player) => player.crossApp.segments)).size;

  const leaderboard = [...state.campaigns].sort((a, b) => b.spent - a.spent || b.impressions - a.impressions);

  return (
    <div className="page analytics-page">
      <PageHeading
        kicker="ANALYTICS"
        title={
          <>
            Follow the <em>feedback loop.</em>
          </>
        }
        subtitle="From ad request to click, conversion, and model update. Every chart and table below is built from the live simulator, so it changes as you experiment."
        actions={
          <div className="heading-live">
            <span className={cx('live-dot', state.running && 'is-live')} />
            <div>
              <b>{state.running ? 'Live data' : 'Paused snapshot'}</b>
              <small>Updates with every request</small>
            </div>
          </div>
        }
      />

      <section className="analytics-top-grid">
        <article className="card funnel-card">
          <SectionTitle title="Conversion funnel" subtitle="Each step is measured against the one before it." />
          <div className="funnel-list">
            {funnel.map((step, index) => (
              <div className="funnel-step-wrap" key={step.label}>
                <div className="funnel-row">
                  <div className="funnel-row-head">
                    <span className="funnel-icon" style={{ color: step.color, background: `${step.color}12` }}>
                      <step.icon size={15} />
                    </span>
                    <span className="funnel-label">{step.label}</span>
                    <b>{fmtInt(step.value)}</b>
                  </div>
                  <div className="funnel-track">
                    <span style={{ width: `${step.width}%`, background: step.color }} />
                  </div>
                  <small>{step.note}</small>
                </div>
                {index < funnel.length - 1 && (
                  <span className="funnel-arrow" aria-hidden="true">
                    <ArrowDown size={13} />
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="funnel-foot">
            <div>
              <small>Revenue</small>
              <b>{fmtMoney(totals.revenue)}</b>
            </div>
            <div>
              <small>eCPM</small>
              <b>{fmtCpm(rates.cpm)}</b>
            </div>
            <div>
              <small>Predicted CTR</small>
              <b>{fmtPct(rates.predictedCtr, 2)}</b>
            </div>
            <div>
              <small>Observed CTR</small>
              <b>{fmtPct(rates.ctr, 2)}</b>
            </div>
          </div>
        </article>

        <article className="card analytics-trend-card">
          <SectionTitle
            title="Momentum"
            subtitle="Five-second windows from the live simulation."
            aside={
              <div className="metric-tabs" role="tablist" aria-label="Trend metric">
                {(Object.keys(TREND_METRICS) as TrendMetric[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={trendMetric === key}
                    className={trendMetric === key ? 'is-active' : ''}
                    onClick={() => setTrendMetric(key)}
                  >
                    {TREND_METRICS[key].label}
                  </button>
                ))}
              </div>
            }
          />
          <TrendChart
            data={trendData}
            color={trend.color}
            formatValue={trend.format}
            formatAxis={trend.axis}
            height={276}
          />
          <div className="chart-foot">
            <span>
              <i className="legend-dot" style={{ background: trend.color }} /> {trend.label}
            </span>
            <span>Latest: {trend.format(trendData[trendData.length - 1]?.value ?? 0)}</span>
            <span>{fmtInt(totals.requests)} requests so far</span>
          </div>
        </article>
      </section>

      <section className="analytics-mid-grid">
        <article className="card signal-table-card">
          <SectionTitle
            title="Performance by signal"
            subtitle="Cumulative delivery from each campaign family. Turn a switch off in the sidebar to stop new bids from that family."
          />
          <div className="table-scroll">
            <div className="signal-table">
              <div className="signal-table-head">
                <span>Signal</span>
                <span>Status</span>
                <span>Impr.</span>
                <span>Share</span>
                <span>Obs. CTR</span>
                <span>Pred. CTR</span>
                <span>Conv.</span>
                <span>Revenue</span>
              </div>
              {performance.map((row) => {
                const meta = SIGNAL_META[row.signal];
                const share = totals.impressions > 0 ? row.impressions / totals.impressions : 0;
                return (
                  <div className={cx('signal-table-row', !row.enabled && 'is-off')} key={row.signal}>
                    <span className="signal-table-name">
                      <i style={{ background: meta.color }} />
                      {meta.short}
                    </span>
                    <span>
                      <em className={cx('status-pill', row.enabled ? 'is-on' : 'is-off')}>
                        {row.signal === 'broad' ? 'Always' : row.enabled ? 'On' : 'Off'}
                      </em>
                    </span>
                    <span className="mono-cell">{fmtInt(row.impressions)}</span>
                    <span className="mono-cell">{fmtPct(share, 0)}</span>
                    <span className="mono-cell">{row.impressions > 0 ? fmtPct(row.ctr, 2) : '—'}</span>
                    <span className="mono-cell">{row.impressions > 0 ? fmtPct(row.avgPredictedCtr, 2) : '—'}</span>
                    <span className="mono-cell">{fmtInt(row.conversions)}</span>
                    <span className="mono-cell strong">{fmtMoney(row.revenue)}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="card-note">
            Predicted CTR is the average pCTR of winning bids. A wide gap between predicted and observed CTR means the
            model is not calibrated under the current switches.
          </p>
        </article>

        <article className="card audience-card">
          <SectionTitle title="Audience snapshots" subtitle="Impressions by the content context each persona is in." />
          <div className="context-head">
            <span>Context</span>
            <span />
            <span>Impr.</span>
            <span>CTR</span>
          </div>
          <div className="context-list">
            {contexts.length > 0 ? (
              contexts.map((row) => (
                <div className="context-row" key={row.category}>
                  <span className="context-name">{row.category}</span>
                  <div className="context-track">
                    <span style={{ width: `${Math.max(3, (row.impressions / maxContextImpressions) * 100)}%` }} />
                  </div>
                  <span className="context-count">{fmtInt(row.impressions)}</span>
                  <span className="context-ctr">{row.ctr > 0 ? fmtPct(row.ctr, 1) : '—'}</span>
                </div>
              ))
            ) : (
              <p className="inspector-none">No impressions yet.</p>
            )}
          </div>
          <div className="consent-reach">
            <span className="consent-reach-icon">
              <ShieldCheck size={17} />
            </span>
            <p>
              <b>Consent reach</b>
              {consentedPlayers.length} of {state.players.length} personas consent. {reachableSegments} partner
              segments are reachable; the rest stay locked.
            </p>
          </div>
        </article>
      </section>

      <article className="card leaderboard-card">
        <SectionTitle
          title="Advertiser leaderboard"
          subtitle="Every simulated campaign, ranked by spend. Budget bars use each advertiser's daily budget."
        />
        <div className="table-scroll">
          <div className="leaderboard">
            <div className="leaderboard-head">
              <span>#</span>
              <span>Advertiser</span>
              <span>Signal</span>
              <span>Status</span>
              <span>Bid CPM</span>
              <span>Impr.</span>
              <span>Avg pCTR</span>
              <span>CTR</span>
              <span>Conv.</span>
              <span>Spend vs daily budget</span>
            </div>
            {leaderboard.map((campaign, index) => {
              const meta = SIGNAL_META[campaign.signal];
              const avgPctr = campaign.impressions > 0 ? campaign.predictedClickSum / campaign.impressions : 0;
              const ctr = campaign.impressions > 0 ? campaign.clicks / campaign.impressions : 0;
              const paused = campaign.status === 'paused';
              return (
                <div className={cx('leaderboard-row', paused && 'is-paused')} key={campaign.id}>
                  <span className="leaderboard-rank">{index + 1}</span>
                  <span className="leaderboard-ad">
                    <i style={{ background: campaign.accent, borderColor: campaign.accent2 }} />
                    <span>
                      <b>{campaign.advertiser}</b>
                      <small>{campaign.product}</small>
                    </span>
                  </span>
                  <span>
                    <SignalBadge signal={campaign.signal} />
                  </span>
                  <span>
                    <em className={cx('status-pill', paused ? 'is-off' : 'is-on')}>{paused ? 'Paused' : 'Active'}</em>
                  </span>
                  <span className="mono-cell">${campaign.bidCpm.toFixed(2)}</span>
                  <span className="mono-cell">{fmtInt(campaign.impressions)}</span>
                  <span className="mono-cell">{campaign.impressions > 0 ? fmtPct(avgPctr, 2) : '—'}</span>
                  <span className="mono-cell">{campaign.impressions > 0 ? fmtPct(ctr, 2) : '—'}</span>
                  <span className="mono-cell">{fmtInt(campaign.conversions)}</span>
                  <span className="spend-cell">
                    <span className="spend-numbers">
                      <b>{fmtMoney(campaign.spent)}</b>
                      <small>/ {fmtMoney(campaign.dailyBudget, 0)}</small>
                    </span>
                    <span className="budget-track budget-track-signal">
                      <span
                        style={{
                          width: `${Math.min(100, (campaign.spent / campaign.dailyBudget) * 100)}%`,
                          background: meta.color,
                        }}
                      />
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </article>
    </div>
  );
}
