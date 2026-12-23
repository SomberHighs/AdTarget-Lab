import { describe, expect, it } from 'vitest';
import { ALL_SIGNALS, NO_SIGNALS } from './constants';
import { buildDataset } from './data';
import { onlineUpdate, trainLinearModel } from './model';
import { runSignalStudy } from './study';

describe('trainable click model', () => {
  const dataset = buildDataset(20261200, 16000, 4000);

  it('learns signal from click feedback compared with an ad-only baseline', () => {
    const baseline = trainLinearModel(dataset.train, dataset.test, NO_SIGNALS, { epochs: 18, seed: 1, batchSize: 96 });
    const full = trainLinearModel(dataset.train, dataset.test, ALL_SIGNALS, { epochs: 22, seed: 2, batchSize: 96 });
    expect(full.metrics.auc).toBeGreaterThan(baseline.metrics.auc + 0.08);
    expect(full.metrics.logLoss).toBeLessThan(baseline.metrics.logLoss);
    expect(full.history).toHaveLength(22);
    expect(full.metrics.meanPrediction).toBeGreaterThan(0.005);
    expect(full.metrics.meanPrediction).toBeLessThan(0.3);
    expect(full.metrics.auc).toBeGreaterThan(0.62);
  });

  it('performs an online SGD step only on active features', () => {
    const x = [1, 0.5, 0, 0, 0];
    const weights = [0, 0.2, 0.4, 0, 0];
    const next = onlineUpdate(weights, x, 1, 0.1);
    expect(next[0]).toBeGreaterThan(weights[0]);
    expect(next[1]).toBeGreaterThan(weights[1]);
    expect(next[2]).toBe(weights[2]);
    expect(next).not.toBe(weights);
  });
});

describe('signal study', () => {
  it('shows lift from each signal on its own and with the other two', () => {
    const study = runSignalStudy();
    expect(study.rows).toHaveLength(8);
    expect(study.rows[0].auc).toBe(study.noneAuc);
    expect(study.rows[7].auc).toBe(study.fullAuc);
    expect(study.fullAuc).toBeGreaterThan(study.noneAuc + 0.1);
    expect(study.isolated.contextual).toBeGreaterThan(0.03);
    expect(study.isolated.firstParty).toBeGreaterThan(0.025);
    expect(study.isolated.crossApp).toBeGreaterThan(0.04);
    expect(study.incremental.contextual).toBeGreaterThan(0.02);
    expect(study.incremental.firstParty).toBeGreaterThan(0.02);
    expect(study.incremental.crossApp).toBeGreaterThan(0.03);
    for (const key of ['contextual', 'firstParty', 'crossApp'] as const) {
      const single = study.rows.find(
        (row) =>
          row.signals[key] &&
          Object.entries(row.signals).filter(([otherKey, value]) => otherKey !== key && value).length === 0,
      )!;
      expect(single.liftVsNone).toBeGreaterThan(0);
    }
  }, 30_000);
});
