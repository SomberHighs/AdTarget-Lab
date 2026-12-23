import { useMemo } from 'react';
import { SIGNAL_META } from '../engine/constants';
import { HOLDOUT_RATES } from '../engine/holdout';
import { summarizeHoldout } from '../engine/selectors';
import type { HoldoutLiftValue } from '../engine/selectors';
import type { LabState } from '../engine/types';
import { cx, fmtCpm, fmtInt, fmtPct } from '../lib/format';
import { SectionTitle } from './ui';

type LiftKind = 'rate' | 'money';

function roundLift(value: number, kind: LiftKind): number {
  return kind === 'money' ? Number(value.toFixed(2)) : Number((value * 100).toFixed(2));
}

function signedPercent(value: number): string {
  const rounded = Number((value * 100).toFixed(1));
  if (rounded === 0) return '0.0%';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)}%`;
}

function signedAbsolute(value: number, kind: LiftKind): string {
  const rounded = roundLift(value, kind);
  if (kind === 'money') {
    const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
    return `${sign}$${Math.abs(rounded).toFixed(2)} / 1k`;
  }
  if (rounded === 0) return '0.00 pts';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(2)} pts`;
}

function LiftCell({
  lift,
  kind = 'rate',
  baseline = false,
}: {
  lift?: HoldoutLiftValue;
  kind?: LiftKind;
  baseline?: boolean;
}) {
  if (baseline) return <span className="holdout-lift is-base">Baseline</span>;
  if (!lift || lift.absolute === null) {
    return (
      <span className="holdout-lift is-empty">
        <b>—</b>
        <small>No data yet</small>
      </span>
    );
  }
  const rounded = roundLift(lift.absolute, kind);
  const tone = rounded > 0 ? 'is-up' : rounded < 0 ? 'is-down' : 'is-flat';
  if (lift.relative === null) {
    if (lift.absolute === 0) {
      return (
        <span className="holdout-lift is-empty">
          <b>—</b>
          <small>Both groups are 0</small>
        </span>
      );
    }
    // The holdout value is zero, so a relative change has no base.
    return (
      <span className={cx('holdout-lift', tone)}>
        <b>{signedAbsolute(lift.absolute, kind)}</b>
        <small>Holdout base is 0</small>
      </span>
    );
  }
  return (
    <span className={cx('holdout-lift', tone)}>
      <b>{signedPercent(lift.relative)}</b>
      <small>{signedAbsolute(lift.absolute, kind)}</small>
    </span>
  );
}

function countLabel(count: number, noun: string): string {
  return `${fmtInt(count)} ${noun}${count === 1 ? '' : 's'}`;
}

export function SignalHoldoutCard({ state, onSetRate }: { state: LabState; onSetRate: (rate: number) => void }) {
  const summary = useMemo(() => summarizeHoldout(state.holdout), [state.holdout]);
  const baseline = summary.holdout;
  const hasBaseline = baseline.impressions > 0;
  const baselineNote = `All signals off · ${countLabel(summary.requests, 'request')}${
    summary.unfilled > 0 ? ` · ${fmtInt(summary.unfilled)} unfilled` : ''
  }`;

  return (
    <article className="card holdout-card">
      <SectionTitle
        title="Signal holdout"
        subtitle="A random share of automatic requests gets no signals. Each signal is compared with the holdout on live clicks, conversions, and revenue."
        aside={
          <div className="holdout-rate">
            <span>Holdout share</span>
            <div className="metric-tabs" role="group" aria-label="Holdout share of automatic requests">
              {HOLDOUT_RATES.map((rate) => {
                const active = Math.abs(summary.rate - rate) < 0.001;
                return (
                  <button
                    key={rate}
                    type="button"
                    className={active ? 'is-active' : ''}
                    aria-pressed={active}
                    onClick={() => onSetRate(rate)}
                  >
                    {fmtPct(rate, 0)}
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      {!hasBaseline && (
        <p className="holdout-waiting">
          No filled holdout requests yet. Keep the simulation running with at least one broad campaign active.
        </p>
      )}

      <div className="table-scroll">
        <div className="holdout-table">
          <div className="holdout-head">
            <span>Group</span>
            <span>Impr.</span>
            <span>CTR</span>
            <span>Click lift</span>
            <span>CVR</span>
            <span>Conversion lift</span>
            <span>Rev. / 1k</span>
            <span>Revenue lift</span>
          </div>

          <div className="holdout-row is-baseline">
            <div className="holdout-group">
              <span className="holdout-swatch is-baseline" />
              <div>
                <b>Holdout</b>
                <small>{baselineNote}</small>
              </div>
            </div>
            <span className="mono-cell">{fmtInt(baseline.impressions)}</span>
            <span className="mono-cell">{hasBaseline ? fmtPct(baseline.ctr, 2) : '—'}</span>
            <LiftCell baseline />
            <span className="mono-cell">{hasBaseline ? fmtPct(baseline.cvr, 2) : '—'}</span>
            <LiftCell baseline />
            <span className="mono-cell">{hasBaseline ? fmtCpm(baseline.ecpm) : '—'}</span>
            <LiftCell baseline />
          </div>

          {summary.rows.map((row) => {
            const meta = SIGNAL_META[row.signal];
            const enabled = state.signals[row.signal];
            const hasArm = row.metrics.impressions > 0;
            return (
              <div className={cx('holdout-row', !hasArm && 'is-empty')} key={row.signal}>
                <div className="holdout-group">
                  <span className="holdout-swatch" style={{ background: meta.color }} />
                  <div>
                    <b>{meta.label}</b>
                    <small>
                      {enabled
                        ? `${countLabel(row.metrics.clicks, 'click')} · ${countLabel(row.metrics.conversions, 'conversion')}`
                        : 'Signal off · no new signal wins'}
                    </small>
                  </div>
                </div>
                <span className="mono-cell">{fmtInt(row.metrics.impressions)}</span>
                <span className="mono-cell">{hasArm ? fmtPct(row.metrics.ctr, 2) : '—'}</span>
                <LiftCell lift={row.clickLift} />
                <span className="mono-cell">{hasArm ? fmtPct(row.metrics.cvr, 2) : '—'}</span>
                <LiftCell lift={row.conversionLift} />
                <span className="mono-cell">{hasArm ? fmtCpm(row.metrics.ecpm) : '—'}</span>
                <LiftCell lift={row.revenueLift} kind="money" />
              </div>
            );
          })}
        </div>
      </div>

      <p className="card-note">
        Signal rows count automatic impressions won by campaigns that use that signal. The holdout row counts only broad
        campaigns. Manual and Unity requests keep the full auction and stay out of this table. Numbers are cumulative
        since reset. The small line shows the gap: percentage points for rates, or dollars per 1,000 impressions for
        revenue. Small samples are noisy. The Model Lab test set is separate.
      </p>
    </article>
  );
}
