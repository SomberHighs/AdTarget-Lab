import { useMemo, useState } from 'react';
import { Pause, Target } from 'lucide-react';
import type { CSSProperties } from 'react';
import { AdCreative } from '../components/AdCreative';
import { PageHeading, SignalBadge, Toggle } from '../components/ui';
import { SIGNAL_META } from '../engine/constants';
import { aggregateSignalPerformance, spendSummary } from '../engine/selectors';
import type { CampaignSignal, LabState } from '../engine/types';
import type { LabActions } from '../hooks/useLab';
import { cx, describeRule, fmtCpm, fmtInt, fmtMoney, fmtPct } from '../lib/format';

type FilterKey = 'all' | CampaignSignal;

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All advertisers' },
  { key: 'contextual', label: 'Contextual' },
  { key: 'firstParty', label: 'First-party' },
  { key: 'crossApp', label: 'Cross-app' },
  { key: 'broad', label: 'Broad' },
];

export function Campaigns({ state, actions }: { state: LabState; actions: LabActions }) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const summary = useMemo(() => spendSummary(state.campaigns), [state.campaigns]);
  const performance = useMemo(
    () => aggregateSignalPerformance(state.campaigns, state.signals),
    [state.campaigns, state.signals],
  );
  const visible = state.campaigns.filter((campaign) => filter === 'all' || campaign.signal === filter);
  const pctBudget = summary.budget > 0 ? summary.spent / summary.budget : 0;

  return (
    <div className="page campaigns-page">
      <PageHeading
        kicker="SIMULATED ADVERTISERS"
        title={
          <>
            Meet the <em>advertisers.</em>
          </>
        }
        subtitle="Twelve simulated brands compete in the same auction. Each enters through one signal, or through the broad baseline. Pause a campaign and the next request feels it immediately."
      />

      <div className="campaign-toolbar card">
        <div className="filter-chips" role="tablist" aria-label="Filter advertisers by signal">
          {FILTERS.map((item) => {
            const count =
              item.key === 'all'
                ? state.campaigns.length
                : state.campaigns.filter((campaign) => campaign.signal === item.key).length;
            const color = item.key === 'all' ? '#15181F' : SIGNAL_META[item.key].color;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={filter === item.key}
                className={cx('filter-chip', filter === item.key && 'is-active')}
                onClick={() => setFilter(item.key)}
              >
                {item.key !== 'all' && <i style={{ background: color }} />}
                {item.label}
                <span>{count}</span>
              </button>
            );
          })}
        </div>
        <div className="toolbar-budget">
          <div className="toolbar-budget-text">
            <span>Daily budget used</span>
            <b>
              {fmtMoney(summary.spent)} <small>of {fmtMoney(summary.budget, 0)}</small>
            </b>
          </div>
          <div className="budget-track">
            <span style={{ width: `${Math.min(100, pctBudget * 100)}%` }} />
          </div>
          <span className="toolbar-budget-meta">
            {summary.active} active · {summary.paused} paused
          </span>
        </div>
      </div>

      {filter !== 'all' && (
        <div className="filter-summary">
          {(() => {
            const row = performance.find((item) => item.signal === filter);
            const meta = SIGNAL_META[filter];
            if (!row) return null;
            return (
              <p>
                <i style={{ background: meta.color }} />
                <b>{meta.label}</b> is {row.enabled ? 'on' : 'off'} in the sidebar. {meta.description}
                <span>
                  {row.impressions > 0 ? `${fmtPct(row.ctr, 2)} observed CTR on ${fmtInt(row.impressions)} impressions` : 'No impressions yet.'}
                </span>
              </p>
            );
          })()}
        </div>
      )}

      <section className="campaign-grid">
        {visible.map((campaign) => {
          const meta = SIGNAL_META[campaign.signal];
          const paused = campaign.status === 'paused';
          const remaining = Math.max(0, campaign.dailyBudget - campaign.spent);
          const budgetPct = Math.min(100, (campaign.spent / campaign.dailyBudget) * 100);
          const avgPctr = campaign.impressions > 0 ? campaign.predictedClickSum / campaign.impressions : 0;
          const ctr = campaign.impressions > 0 ? campaign.clicks / campaign.impressions : 0;
          return (
            <article
              key={campaign.id}
              className={cx('card campaign-card', paused && 'is-paused')}
              style={{ '--sig': meta.color, '--sig-soft': meta.soft } as CSSProperties}
            >
              <div className="campaign-creative-wrap">
                <AdCreative campaign={campaign} size="banner" />
                {paused && (
                  <span className="paused-flag">
                    <Pause size={12} /> Paused
                  </span>
                )}
              </div>
              <div className="campaign-body">
                <div className="campaign-title-row">
                  <div className="campaign-identity">
                    <h3>{campaign.advertiser}</h3>
                    <span>{campaign.product}</span>
                  </div>
                  <div className="campaign-controls">
                    <SignalBadge signal={campaign.signal} />
                    <Toggle
                      checked={!paused}
                      onChange={() => actions.toggleCampaign(campaign.id)}
                      color={meta.color}
                      label={`${paused ? 'Resume' : 'Pause'} ${campaign.advertiser}`}
                    />
                  </div>
                </div>

                <div className="campaign-rule">
                  <Target size={14} style={{ color: meta.color }} />
                  <span>{describeRule(campaign)}</span>
                </div>

                <div className="campaign-stats">
                  <div>
                    <small>Bid CPM</small>
                    <b>{fmtCpm(campaign.bidCpm)}</b>
                  </div>
                  <div>
                    <small>Impr.</small>
                    <b>{fmtInt(campaign.impressions)}</b>
                  </div>
                  <div>
                    <small>Avg pCTR</small>
                    <b>{campaign.impressions > 0 ? fmtPct(avgPctr, 2) : '—'}</b>
                  </div>
                  <div>
                    <small>Obs. CTR</small>
                    <b>{campaign.impressions > 0 ? fmtPct(ctr, 2) : '—'}</b>
                  </div>
                  <div>
                    <small>Conv.</small>
                    <b>{fmtInt(campaign.conversions)}</b>
                  </div>
                </div>

                <div className="budget-row">
                  <div className="budget-row-head">
                    <span>Daily budget</span>
                    <b>
                      {fmtMoney(campaign.spent)} <small>of {fmtMoney(campaign.dailyBudget, 0)} · {fmtMoney(remaining)} left</small>
                    </b>
                  </div>
                  <div className="budget-track budget-track-signal">
                    <span style={{ width: `${budgetPct}%`, background: meta.color }} />
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
