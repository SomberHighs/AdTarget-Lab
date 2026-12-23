import { describe, expect, it } from 'vitest';
import { createDefaultHoldoutState } from './holdout';
import { summarizeHoldout } from './selectors';

describe('live signal holdout summary', () => {
  it('computes real click, conversion, and revenue lift against the holdout', () => {
    const holdout = createDefaultHoldoutState();
    holdout.stats = {
      requests: 50,
      unfilled: 2,
      holdout: { impressions: 100, clicks: 5, conversions: 1, revenue: 1.5 },
      signals: {
        contextual: { impressions: 200, clicks: 20, conversions: 6, revenue: 4 },
        firstParty: { impressions: 100, clicks: 5, conversions: 1, revenue: 1.5 },
        crossApp: { impressions: 0, clicks: 0, conversions: 0, revenue: 0 },
      },
    };

    const summary = summarizeHoldout(holdout);
    expect(summary.rate).toBe(0.1);
    expect(summary.requests).toBe(50);
    expect(summary.unfilled).toBe(2);
    expect(summary.holdout.impressions).toBe(100);
    expect(summary.holdout.ctr).toBeCloseTo(0.05);
    expect(summary.holdout.cvr).toBeCloseTo(0.01);
    expect(summary.holdout.ecpm).toBeCloseTo(15);

    const contextual = summary.rows.find((row) => row.signal === 'contextual')!;
    expect(contextual.metrics.ctr).toBeCloseTo(0.1);
    expect(contextual.metrics.cvr).toBeCloseTo(0.03);
    expect(contextual.metrics.ecpm).toBeCloseTo(20);
    expect(contextual.clickLift.absolute).toBeCloseTo(0.05);
    expect(contextual.clickLift.relative).toBeCloseTo(1);
    expect(contextual.conversionLift.absolute).toBeCloseTo(0.02);
    expect(contextual.conversionLift.relative).toBeCloseTo(2);
    expect(contextual.revenueLift.absolute).toBeCloseTo(5);
    expect(contextual.revenueLift.relative).toBeCloseTo(1 / 3);

    const firstParty = summary.rows.find((row) => row.signal === 'firstParty')!;
    expect(firstParty.clickLift.absolute).toBeCloseTo(0);
    expect(firstParty.clickLift.relative).toBeCloseTo(0);
    expect(firstParty.conversionLift.relative).toBeCloseTo(0);
    expect(firstParty.revenueLift.relative).toBeCloseTo(0);

    const crossApp = summary.rows.find((row) => row.signal === 'crossApp')!;
    expect(crossApp.metrics.impressions).toBe(0);
    expect(crossApp.clickLift).toEqual({ absolute: null, relative: null });
    expect(crossApp.conversionLift).toEqual({ absolute: null, relative: null });
    expect(crossApp.revenueLift).toEqual({ absolute: null, relative: null });
  });

  it('shows an absolute gap when the holdout base is zero and hides lift with no data', () => {
    const holdout = createDefaultHoldoutState();
    holdout.stats.holdout = { impressions: 100, clicks: 0, conversions: 0, revenue: 0 };
    holdout.stats.signals.contextual = { impressions: 100, clicks: 5, conversions: 1, revenue: 1 };
    holdout.stats.signals.firstParty = { impressions: 50, clicks: 0, conversions: 0, revenue: 0 };

    const summary = summarizeHoldout(holdout);
    const contextual = summary.rows.find((row) => row.signal === 'contextual')!;
    expect(contextual.clickLift.relative).toBeNull();
    expect(contextual.clickLift.absolute).toBeCloseTo(0.05);
    expect(contextual.conversionLift.relative).toBeNull();
    expect(contextual.conversionLift.absolute).toBeCloseTo(0.01);
    expect(contextual.revenueLift.relative).toBeNull();
    expect(contextual.revenueLift.absolute).toBeCloseTo(10);

    const firstParty = summary.rows.find((row) => row.signal === 'firstParty')!;
    expect(firstParty.clickLift).toEqual({ absolute: 0, relative: null });
    expect(firstParty.conversionLift).toEqual({ absolute: 0, relative: null });
    expect(firstParty.revenueLift).toEqual({ absolute: 0, relative: null });

    const crossApp = summary.rows.find((row) => row.signal === 'crossApp')!;
    expect(crossApp.clickLift).toEqual({ absolute: null, relative: null });
  });
});
