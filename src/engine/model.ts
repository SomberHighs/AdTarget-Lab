import { FEATURE_COUNT, extractFeatures } from './features';
import { mulberry32 } from './random';
import type {
  EpochPoint,
  ModelMetrics,
  Signals,
  TrainingExample,
} from './types';

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

export function predictClick(weights: number[], x: number[]): number {
  return sigmoid(dot(weights, x));
}

function logLossFor(weights: number[], xs: number[][], ys: number[]): number {
  let sum = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const p = Math.min(1 - 1e-7, Math.max(1e-7, sigmoid(dot(weights, xs[i]))));
    sum -= ys[i] * Math.log(p) + (1 - ys[i]) * Math.log(1 - p);
  }
  return xs.length === 0 ? 0 : sum / xs.length;
}

function evaluateModel(weights: number[], xs: number[][], ys: number[]): ModelMetrics {
  const n = xs.length;
  if (n === 0) {
    return { logLoss: 0, auc: 0.5, brier: 0, n: 0, positiveRate: 0, meanPrediction: 0 };
  }

  let logLoss = 0;
  let brier = 0;
  let positives = 0;
  let predictionSum = 0;
  const scores: number[] = new Array(n);

  for (let i = 0; i < n; i += 1) {
    const p = Math.min(1 - 1e-7, Math.max(1e-7, sigmoid(dot(weights, xs[i]))));
    scores[i] = p;
    predictionSum += p;
    positives += ys[i];
    logLoss -= ys[i] * Math.log(p) + (1 - ys[i]) * Math.log(1 - p);
    brier += (p - ys[i]) * (p - ys[i]);
  }

  return {
    logLoss: logLoss / n,
    auc: computeAuc(scores, ys),
    brier: brier / n,
    n,
    positiveRate: positives / n,
    meanPrediction: predictionSum / n,
  };
}

/** Rank-based ROC AUC with average ranks for ties. */
function computeAuc(scores: number[], labels: number[]): number {
  const n = scores.length;
  const positives = labels.reduce((sum, y) => sum + y, 0);
  const negatives = n - positives;
  if (positives === 0 || negatives === 0) return 0.5;

  // Ascending order so the highest score gets rank n.
  const order = Array.from({ length: n }, (_, index) => index).sort((a, b) => scores[a] - scores[b]);
  let positiveRankSum = 0;
  let i = 0;
  while (i < n) {
    let j = i + 1;
    while (j < n && scores[order[j]] === scores[order[i]]) j += 1;
    const averageRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k += 1) {
      if (labels[order[k]] === 1) positiveRankSum += averageRank;
    }
    i = j;
  }

  return (positiveRankSum - (positives * (positives + 1)) / 2) / (positives * negatives);
}

interface TrainOptions {
  epochs?: number;
  learningRate?: number;
  batchSize?: number;
  l2?: number;
  seed?: number;
}

interface TrainResult {
  weights: number[];
  metrics: ModelMetrics;
  history: EpochPoint[];
  trainLoss: number;
}

/**
 * Train a logistic click model with mini-batch Adam.
 * Only features in enabled signal blocks are non-zero, so the same routine
 * trains every ablation and the full model.
 */
export function trainLinearModel(
  train: TrainingExample[],
  test: TrainingExample[],
  signals: Signals,
  options: TrainOptions = {},
): TrainResult {
  const epochs = options.epochs ?? 26;
  const learningRate = options.learningRate ?? 0.05;
  const batchSize = options.batchSize ?? 64;
  const l2 = options.l2 ?? 0.002;
  const rng = mulberry32(options.seed ?? 991);

  const trainX = train.map((example) => extractFeatures(example.player, example.campaign, signals));
  const trainY = train.map((example) => example.label);
  const testX = test.map((example) => extractFeatures(example.player, example.campaign, signals));
  const testY = test.map((example) => example.label);

  // Keep only non-zero feature entries. Real rows carry about 10 of 41 inputs,
  // which makes the eight-study sweep much faster without changing the math.
  const encoded = trainX.map((x, row) => {
    const activeIndex: number[] = [];
    const activeValue: number[] = [];
    for (let f = 0; f < FEATURE_COUNT; f += 1) {
      if (x[f] !== 0) {
        activeIndex.push(f);
        activeValue.push(x[f]);
      }
    }
    return { activeIndex, activeValue, label: trainY[row] };
  });

  const weights = new Array<number>(FEATURE_COUNT).fill(0);
  const firstMoment = new Array<number>(FEATURE_COUNT).fill(0);
  const secondMoment = new Array<number>(FEATURE_COUNT).fill(0);
  const gradient = new Array<number>(FEATURE_COUNT).fill(0);
  const indices = Array.from({ length: trainX.length }, (_, index) => index);
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  let step = 0;
  const history: EpochPoint[] = [];

  for (let epoch = 1; epoch <= epochs; epoch += 1) {
    // Deterministic Fisher-Yates shuffle.
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    for (let start = 0; start < indices.length; start += batchSize) {
      const end = Math.min(start + batchSize, indices.length);
      gradient.fill(0);

      for (let k = start; k < end; k += 1) {
        const example = encoded[indices[k]];
        const active = example.activeIndex;
        const values = example.activeValue;
        let logit = 0;
        for (let t = 0; t < active.length; t += 1) {
          logit += weights[active[t]] * values[t];
        }
        const error = sigmoid(logit) - example.label;
        for (let t = 0; t < active.length; t += 1) {
          gradient[active[t]] += error * values[t];
        }
      }

      const count = end - start;
      step += 1;
      const biasCorrection1 = 1 - Math.pow(beta1, step);
      const biasCorrection2 = 1 - Math.pow(beta2, step);

      for (let f = 0; f < FEATURE_COUNT; f += 1) {
        // Do not shrink the intercept; shrink all other weights slightly.
        const grad = gradient[f] / count + (f === 0 ? 0 : l2 * weights[f]);
        firstMoment[f] = beta1 * firstMoment[f] + (1 - beta1) * grad;
        secondMoment[f] = beta2 * secondMoment[f] + (1 - beta2) * grad * grad;
        const mHat = firstMoment[f] / biasCorrection1;
        const vHat = secondMoment[f] / biasCorrection2;
        weights[f] -= (learningRate * mHat) / (Math.sqrt(vHat) + eps);
      }
    }

    const trainLoss = logLossFor(weights, trainX, trainY);
    const testLoss = logLossFor(weights, testX, testY);
    history.push({ epoch, trainLoss, testLoss });
  }

  return {
    weights,
    metrics: evaluateModel(weights, testX, testY),
    history,
    trainLoss: history[history.length - 1]?.trainLoss ?? 0,
  };
}

/** One online SGD step after observing a click (1) or no click (0). */
export function onlineUpdate(weights: number[], x: number[], label: number, learningRate = 0.03): number[] {
  const p = sigmoid(dot(weights, x));
  const error = p - label;
  const next = weights.slice();
  for (let f = 0; f < FEATURE_COUNT; f += 1) {
    if (x[f] === 0) continue;
    next[f] -= learningRate * (error * x[f] + (f === 0 ? 0 : 0.0002 * next[f]));
  }
  return next;
}
