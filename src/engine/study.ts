import { buildDataset } from './data';
import { trainLinearModel } from './model';
import type { SignalKey, SignalStudyResult, Signals, StudyRow } from './types';

const STUDY_SEED = 4242;
const STUDY_TRAIN_SIZE = 24000;
const STUDY_TEST_SIZE = 5000;

function mask(keys: SignalKey[]): Signals {
  return {
    contextual: keys.includes('contextual'),
    firstParty: keys.includes('firstParty'),
    crossApp: keys.includes('crossApp'),
  };
}

/**
 * Train the same click model under every combination of the three signals and
 * compare them on one shared holdout set. This keeps the comparison fair:
 * every variant sees the same players, ads, and labels.
 */
export function runSignalStudy(): SignalStudyResult {
  const dataset = buildDataset(STUDY_SEED, STUDY_TRAIN_SIZE, STUDY_TEST_SIZE);
  const configs: Signals[] = [
    mask([]),
    mask(['contextual']),
    mask(['firstParty']),
    mask(['crossApp']),
    mask(['contextual', 'firstParty']),
    mask(['contextual', 'crossApp']),
    mask(['firstParty', 'crossApp']),
    mask(['contextual', 'firstParty', 'crossApp']),
  ];

  const rows: StudyRow[] = configs.map((signals, index) => {
    const result = trainLinearModel(dataset.train, dataset.test, signals, {
      epochs: 20,
      learningRate: 0.05,
      batchSize: 96,
      seed: STUDY_SEED + index * 17,
    });
    return {
      signals,
      auc: result.metrics.auc,
      logLoss: result.metrics.logLoss,
      liftVsNone: 0,
    };
  });

  const noneAuc = rows[0].auc;
  for (const row of rows) row.liftVsNone = row.auc - noneAuc;

  const fullAuc = rows[7].auc;
  const byKey = (predicate: (signals: Signals) => boolean): number =>
    rows.find((row) => predicate(row.signals))?.auc ?? noneAuc;

  const isolated: Record<SignalKey, number> = {
    contextual: byKey((s) => s.contextual && !s.firstParty && !s.crossApp) - noneAuc,
    firstParty: byKey((s) => !s.contextual && s.firstParty && !s.crossApp) - noneAuc,
    crossApp: byKey((s) => !s.contextual && !s.firstParty && s.crossApp) - noneAuc,
  };

  const incremental: Record<SignalKey, number> = {
    contextual: fullAuc - byKey((s) => !s.contextual && s.firstParty && s.crossApp),
    firstParty: fullAuc - byKey((s) => s.contextual && !s.firstParty && s.crossApp),
    crossApp: fullAuc - byKey((s) => s.contextual && s.firstParty && !s.crossApp),
  };

  return {
    generatedAt: Date.now(),
    trainSize: STUDY_TRAIN_SIZE,
    testSize: STUDY_TEST_SIZE,
    noneAuc,
    fullAuc,
    rows,
    isolated,
    incremental,
  };
}
