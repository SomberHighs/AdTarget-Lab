import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BrainCircuit,
  CircleDollarSign,
  Eye,
  MousePointerClick,
} from 'lucide-react';
import { DonutChart, Sparkline, TrendChart } from '../components/Charts';
import { SignalHoldoutCard } from '../components/SignalHoldoutCard';
import { PageHeading, SectionTitle, SignalBadge } from '../components/ui';
import { SIGNAL_META } from '../engine/constants';
import { aggregateSignalPerformance, bucketSeries, ratesFromTotals } from '../engine/selectors';
import type { LabState } from '../engine/types';
import { compactNumber, fmtCpm, fmtClock, fmtInt, fmtMoney, fmtPct } from '../lib/format';

type MetricKey = 'revenue' | 'impressions' | 'clicks' | 'conversions';

const METRICS: Record<MetricKey, { label: string; color: string; format: (value: number) => string }> = {
  revenue: { label: 'Revenue', color: '#3F6212', format: (value) => fmtMoney(value) },
  impressions: { label: 'Impressions', color: '#0369A1', format: (value) => fmtInt(value) },
  clicks: { label: 'Clicks', color: '#C2410C', format: (value) => fmtInt(value) },
  conversions: { label: 'Conversions', color: '#7C3AED', format: (value) => fmtInt(value) },
};

export function Overview({
  state,
  onOpenSimulator,
  onOpenModelLab,
  onSetHoldoutRate,
}: {
  state: LabState;
  onOpenSimulator: () => void;
  onOpenModelLab: () => void;
  onSetHoldoutRate: (rate: number) => void;
}) {
  const [metric, setMetric] = useState<MetricKey>('revenue');
  const series = useMemo(() => bucketSeries(state.traffic), [state.traffic]);
  const performance = useMemo(
    () => aggregateSignalPerformance(state.campaigns, state.signals),
    [state.campaigns, state.signals],
  );
  const rates = ratesFromTotals(state);
  const totalImpressions = state.totals.impressions;

  const spark = (key: 'impressions' | 'clicks' | 'conversions' | 'revenue') =>
    series.slice(-12).map((bucket) => bucket[key]);

  const kpis = [
    {
      label: 'Impressions',
      value: fmtInt(state.totals.impressions),
      meta: `${fmtInt(state.totals.requests)} requests · ${fmtInt(state.totals.unfilled)} unfilled`,
      icon: Eye,
      color: '#B45309',
      values: spark('impressions'),
    },
    {
      label: 'Clicks',
      value: fmtInt(state.totals.clicks),
      meta: `CTR ${fmtPct(rates.ctr)} · ${fmtInt(state.totals.conversions)} conversions`,
      icon: MousePointerClick,
      color: '#0369A1',
      values: spark('clicks'),
    },
    {
      label: 'Conversions',
      value: fmtInt(state.totals.conversions),
      meta: `CVR ${fmtPct(rates.cvr)} of impressions · ${fmtPct(rates.conversionRate)} of clicks`,
      icon: BadgeCheck,
      color: '#9333EA',
      values: spark('conversions'),
    },
    {
      label: 'Ad revenue',
      value: fmtMoney(state.totals.revenue),
      meta: `${fmtCpm(rates.cpm)} eCPM · first-price CPM`,
      icon: CircleDollarSign,
      color: '#15803D',
      values: spark('revenue'),
    },
  ];

  const chartMetric = METRICS[metric];
  const trendData = series.map((bucket) => ({
    label: bucket.label,
    value: bucket[metric],
  }));

  const donutSegments = performance.map((row) => ({
    label: SIGNAL_META[row.signal].label,
    value: row.impressions,
    color: SIGNAL_META[row.signal].color,
  }));
  const recentAuctions = state.recentAuctions.slice(0, 6);

  return (
    <div className="page overview-page">
      <PageHeading
        kicker="MARKET OVERVIEW"
        title={
          <>
            Watch the market <em>learn.</em>
          </>
        }
        subtitle="A live view of your simulated ad market. Toggle a signal in the sidebar to change which campaigns can bid, what the model can see, and how revenue moves."
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={onOpenModelLab}>
              <BrainCircuit size={16} /> Open Model Lab
            </button>
            <button type="button" className="btn btn-primary" onClick={onOpenSimulator}>
              Open live simulator <ArrowRight size={16} />
            </button>
          </>
        }
      />

      <section className="kpi-grid" aria-label="Market summary">
        {kpis.map((kpi) => (
          <article className="kpi-card" key={kpi.label}>
            <div className="kpi-top">
              <span className="kpi-icon" style={{ color: kpi.color, background: `${kpi.color}14` }}>
                <kpi.icon size={16} strokeWidth={2.2} />
              </span>
              <span className="kpi-label">{kpi.label}</span>
            </div>
            <div className="kpi-main">
              <strong>{kpi.value}</strong>
              <Sparkline values={kpi.values} color={kpi.color} />
            </div>
            <div className="kpi-meta">{kpi.meta}</div>
          </article>
        ))}
      </section>

      <section className="overview-main-grid">
        <article className="card chart-card">
          <SectionTitle
            title="Market pulse"
            subtitle="Five-second windows from the live simulation."
            aside={
              <div className="metric-tabs" role="tablist" aria-label="Chart metric">
                {(Object.keys(METRICS) as MetricKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={metric === key}
                    className={metric === key ? 'is-active' : ''}
                    onClick={() => setMetric(key)}
                  >
                    {METRICS[key].label}
                  </button>
                ))}
              </div>
            }
          />
          <TrendChart
            data={trendData}
            color={chartMetric.color}
            formatValue={chartMetric.format}
            formatAxis={(value) => (metric === 'revenue' ? `$${value.toFixed(value < 10 ? 1 : 0)}` : compactNumber(value))}
            height={248}
          />
          <div className="chart-foot">
            <span>
              <i className="legend-dot" style={{ background: chartMetric.color }} /> {chartMetric.label}
            </span>
            <span>Latest: {chartMetric.format(trendData[trendData.length - 1]?.value ?? 0)}</span>
            <span>Hover the line for exact buckets</span>
          </div>
        </article>

        <article className="card mix-card">
          <SectionTitle title="Auction mix" subtitle="Delivered impressions by bid signal." />
          <div className="mix-body">
            <DonutChart
              segments={donutSegments}
              centerValue={compactNumber(totalImpressions)}
              centerLabel="impressions"
            />
            <div className="mix-legend">
              {performance.map((row) => {
                const meta = SIGNAL_META[row.signal];
                const share = totalImpressions > 0 ? row.impressions / totalImpressions : 0;
                return (
                  <div className={`mix-row ${row.enabled ? '' : 'is-off'}`} key={row.signal}>
                    <span className="legend-dot" style={{ background: meta.color }} />
                    <div className="mix-row-text">
                      <b>{meta.short}</b>
                      <small>{row.enabled ? `${row.activeCampaigns} campaigns bidding` : 'Signal off · 0 bidding'}</small>
                    </div>
                    <span className="mix-share">{fmtPct(share, 0)}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="card-note">Broad campaigns always bid. The other three rows stop as soon as their signal is off.</p>
        </article>
      </section>

      <section className="overview-lower-grid">
        <article className="card scorecard">
          <SectionTitle
            title="Signal scorecard"
            subtitle="Each signal lives on its own row. Numbers are cumulative since the lab started."
          />
          <div className="scorecard-head">
            <span>Signal</span>
            <span>Impr.</span>
            <span>Avg pCTR</span>
            <span>CTR</span>
            <span>Revenue</span>
          </div>
          {performance.map((row) => {
            const meta = SIGNAL_META[row.signal];
            return (
              <div className={`scorecard-row ${row.enabled ? '' : 'is-off'}`} key={row.signal}>
                <div className="scorecard-signal">
                  <span className="signal-avatar" style={{ background: meta.soft, color: meta.color }}>
                    <i style={{ background: meta.color }} />
                  </span>
                  <div>
                    <b>{meta.label}</b>
                    <small>
                      {row.enabled ? `${row.activeCampaigns} campaign${row.activeCampaigns === 1 ? '' : 's'} bidding now` : 'Off now · no campaigns bidding'}
                    </small>
                  </div>
                </div>
                <span className="mono-cell">{fmtInt(row.impressions)}</span>
                <span className="mono-cell">{row.impressions > 0 ? fmtPct(row.avgPredictedCtr, 2) : '—'}</span>
                <span className="mono-cell">{row.impressions > 0 ? fmtPct(row.ctr, 2) : '—'}</span>
                <span className="mono-cell strong">{fmtMoney(row.revenue)}</span>
              </div>
            );
          })}
        </article>

        <article className="card recent-card">
          <SectionTitle
            title="Recent auctions"
            subtitle="Latest requests across the audience."
            aside={
              <button type="button" className="text-link" onClick={onOpenSimulator}>
                Inspect <ArrowRight size={13} />
              </button>
            }
          />
          <div className="recent-list">
            {recentAuctions.map((auction) => {
              const player = state.players.find((item) => item.id === auction.playerId);
              const winner = auction.winner;
              return (
                <div className="recent-row" key={auction.id}>
                  <span className="recent-time">{fmtClock(auction.at).slice(0, 5)}</span>
                  {winner ? (
                    <>
                      <div className="recent-main">
                        <b>{winner.campaignName}</b>
                        <small>
                          {player?.name.split(' ')[0] ?? 'Player'} · {SIGNAL_META[winner.signal].short}
                          {auction.holdout ? ' · Holdout' : ''}
                        </small>
                      </div>
                      <SignalBadge signal={winner.signal} />
                      <span className="recent-metric">
                        {fmtPct(winner.pCTR, 1)}
                        <small>pCTR</small>
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="recent-main">
                        <b>No fill</b>
                        <small>{player?.name.split(' ')[0] ?? 'Player'} · no eligible bid</small>
                      </div>
                      <span className="recent-metric muted">—</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <SignalHoldoutCard state={state} onSetRate={onSetHoldoutRate} />
    </div>
  );
}
