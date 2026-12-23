import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { BrainCircuit, Info, Layers, RefreshCw, Sparkles } from 'lucide-react';
import { MultiLineChart } from '../components/Charts';
import { PageHeading, SectionTitle, SignalDots, Toggle } from '../components/ui';
import {
  BLOCK_META,
  SIGNAL_KEYS,
  SIGNAL_META,
  signalLabel,
} from '../engine/constants';
import {
  FEATURE_DEFS,
  activeFeatureCount,
  topWeightedFeatures,
} from '../engine/features';
import { trainedWithCurrentSignals } from '../engine/selectors';
import type { FeatureBlock, LabState, SignalKey } from '../engine/types';
import type { LabActions } from '../hooks/useLab';
import { cx, fmtAuc, fmtClock, fmtInt, fmtLift } from '../lib/format';

const BLOCK_COUNTS: Record<FeatureBlock, number> = {
  base: FEATURE_DEFS.filter((definition) => definition.block === 'base').length,
  contextual: FEATURE_DEFS.filter((definition) => definition.block === 'contextual').length,
  firstParty: FEATURE_DEFS.filter((definition) => definition.block === 'firstParty').length,
  crossApp: FEATURE_DEFS.filter((definition) => definition.block === 'crossApp').length,
};

const BLOCK_COPY: Record<FeatureBlock, string> = {
  base: 'Intercept plus one identity input for each of the 12 creatives. Always on.',
  contextual: 'Ad-content match, current category, time of day, and device.',
  firstParty: 'Affinity for the ad category, engagement, and loyalty from your own apps.',
  crossApp: 'Segment match plus each partner segment. All zero without consent.',
};

const SINGLE_INPUT: Record<SignalKey, string> = {
  contextual: 'Content in view',
  firstParty: 'Own-network behavior',
  crossApp: 'Partner data, with consent',
};

export function ModelLab({
  state,
  actions,
  training,
  studying,
}: {
  state: LabState;
  actions: LabActions;
  training: boolean;
  studying: boolean;
}) {
  // Build the signal study the first time this page opens.
  useEffect(() => {
    if (!state.study && !studying) actions.runStudy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.study, studying]);

  const study = state.study;
  const mismatch = !trainedWithCurrentSignals(state);
  const activeInputs = activeFeatureCount(state.signals);
  const weights = topWeightedFeatures(state.weights, 9);
  const maxAbsWeight = Math.max(...weights.map((item) => Math.abs(item.weight)), 0.01);
  const meta = state.modelMeta;
  const fullRowSelected = (signals: LabState['signals']) =>
    signals.contextual && signals.firstParty && signals.crossApp;

  const epochLabels = meta.history.map((point) => `Epoch ${point.epoch}`);
  const barFloor = 0.42;
  const barCeiling = Math.max(study?.fullAuc ?? 0.74, study?.noneAuc ?? 0.52, 0.6) + 0.02;

  return (
    <div className="page model-page">
      <PageHeading
        kicker="MODEL LAB"
        title={
          <>
            Train it. <em>Ablate it.</em>
          </>
        }
        subtitle="A logistic click model learns which ad a player will click. Switch signals on or off, retrain on simulated history, and compare every combination on the same holdout requests."
        actions={
          <button type="button" className="btn btn-primary" onClick={actions.retrain} disabled={training}>
            <RefreshCw size={15} className={training ? 'spin' : ''} />
            {training ? 'Training model…' : 'Retrain model'}
          </button>
        }
      />

      {mismatch && (
        <div className="notice notice-warn">
          <Info size={17} />
          <p>
            <b>Serving and training inputs differ.</b> The batch model was fit with {signalLabel(meta.trainedSignals)}.
            The auction now supplies {signalLabel(state.signals)}. Retrain to fit the active inputs.
          </p>
          <button type="button" className="btn btn-small btn-secondary" onClick={actions.retrain} disabled={training}>
            {training ? 'Training…' : 'Retrain now'}
          </button>
        </div>
      )}

      <section className="model-grid">
        <article className="card model-card">
          <div className="model-head">
            <span className="model-icon">
              <BrainCircuit size={21} />
            </span>
            <div className="model-head-copy">
              <h3>Click model</h3>
              <p>
                Logistic regression · {meta.featureCount} inputs · {meta.epochs} epochs
              </p>
            </div>
            <span className={cx('model-mode', state.onlineLearning && 'is-online')}>
              <i /> {state.onlineLearning ? 'Batch + online' : 'Batch only'}
            </span>
          </div>

          <div className="metric-tiles">
            <div className="metric-tile is-primary">
              <small>Holdout AUC</small>
              <strong>{fmtAuc(meta.metrics.auc)}</strong>
              <span>Ranking quality · 0.5 = random</span>
            </div>
            <div className="metric-tile">
              <small>Holdout log loss</small>
              <strong>{meta.metrics.logLoss.toFixed(3)}</strong>
              <span>Lower is better</span>
            </div>
            <div className="metric-tile">
              <small>Online steps</small>
              <strong>{fmtInt(meta.onlineUpdates)}</strong>
              <span>Since last retrain</span>
            </div>
          </div>

          <div className="curve-head">
            <span>Learning curve</span>
            <div className="curve-legend">
              <span>
                <i style={{ background: '#A7A196' }} /> Train
              </span>
              <span>
                <i style={{ background: '#7C3AED' }} /> Holdout
              </span>
            </div>
          </div>
          <MultiLineChart
            series={[
              { label: 'Train loss', color: '#A7A196', values: meta.history.map((point) => point.trainLoss) },
              { label: 'Holdout loss', color: '#7C3AED', values: meta.history.map((point) => point.testLoss) },
            ]}
            labels={epochLabels}
            height={178}
          />
          <p className="curve-note">
            Trained on {fmtInt(meta.trainingSize)} requests · tested on {fmtInt(meta.testSize)} held-out requests ·
            last fit at {fmtClock(meta.trainedAt)}
          </p>

          <div className="model-divider" />

          <div className="inspector-subhead">
            <span>Input switches</span>
            <small>{activeInputs} of {meta.featureCount} inputs active</small>
          </div>
          <div className="model-signals">
            {SIGNAL_KEYS.map((key) => {
              const signal = SIGNAL_META[key];
              const on = state.signals[key];
              return (
                <button
                  key={key}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${signal.label} signal inputs`}
                  onClick={() => actions.toggleSignal(key)}
                  className={cx('model-signal', on && 'is-on')}
                  style={{ '--sig': signal.color, '--sig-soft': signal.soft } as CSSProperties}
                >
                  <span className="model-signal-mark">
                    <i />
                  </span>
                  <span className="model-signal-copy">
                    <b>{signal.label}</b>
                    <small>{SINGLE_INPUT[key]}</small>
                  </span>
                  <span className="model-signal-count">{BLOCK_COUNTS[key]} inputs</span>
                  <span className={cx('toggle', on && 'is-on')} style={{ '--toggle-color': signal.color } as CSSProperties} aria-hidden="true">
                    <span className="toggle-knob" />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="online-row">
            <div className="online-copy">
              <b>Learn from live clicks</b>
              <small>One small step after every simulated click or skip. Weights move between retrains.</small>
            </div>
            <Toggle
              checked={state.onlineLearning}
              onChange={actions.toggleOnline}
              color="#15181F"
              label="Online learning from live clicks"
            />
          </div>
        </article>

        <article className={cx('card study-card', studying && study && 'is-refreshing')}>
          <SectionTitle
            title="Signal study"
            subtitle="Same simulated people, ads, and holdout. One signal switch at a time."
            aside={
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={actions.runStudy}
                disabled={studying}
              >
                <RefreshCw size={13} className={studying ? 'spin' : ''} />
                {studying ? 'Running 8 fits…' : 'Run study again'}
              </button>
            }
          />

          {studying && <div className="study-progress" aria-hidden="true"><span /></div>}

          {!study ? (
            <div className="study-loading">
              <span className="spinner" />
              <b>Training eight models on 24,000 simulated requests…</b>
              <p>Each combination of the three switches is fit from scratch and scored on the same 5,000 holdout requests. This usually takes a few seconds.</p>
            </div>
          ) : (
            <>
              <div className="study-compare">
                <div className="compare-block">
                  <small>Ad baseline only</small>
                  <b>{fmtAuc(study.noneAuc)}</b>
                  <span>AUC · no signals</span>
                </div>
                <span className="compare-arrow">→</span>
                <div className="compare-block is-full">
                  <small>All three signals</small>
                  <b>{fmtAuc(study.fullAuc)}</b>
                  <span>AUC · {fmtLift(study.fullAuc - study.noneAuc)} vs baseline</span>
                </div>
                <div className="compare-meta">
                  <span>
                    <b>{fmtInt(study.trainSize)}</b> train requests
                  </span>
                  <span>
                    <b>{fmtInt(study.testSize)}</b> holdout requests
                  </span>
                </div>
              </div>

              <div className="lift-grid">
                {SIGNAL_KEYS.map((key) => {
                  const signal = SIGNAL_META[key];
                  return (
                    <div
                      className="lift-card"
                      key={key}
                      style={{ '--sig': signal.color, '--sig-soft': signal.soft } as CSSProperties}
                    >
                      <div className="lift-card-top">
                        <span className="lift-dot" />
                        <small>{signal.label}</small>
                      </div>
                      <strong>{fmtLift(study.isolated[key])}</strong>
                      <span className="lift-caption">AUC lift when it is the only signal</span>
                      <div className="lift-extra">
                        <span>{fmtLift(study.incremental[key])}</span> extra when added to the other two
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="study-bars-head">
                <span>All eight combinations</span>
                <small>Holdout AUC · hover a row for log loss</small>
              </div>
              <div className="study-bars">
                {study.rows.map((row, index) => {
                  const isFull = fullRowSelected(row.signals);
                  const width = Math.min(100, Math.max(5, ((row.auc - barFloor) / (barCeiling - barFloor)) * 100));
                  return (
                    <div
                      className={cx('study-row', isFull && 'is-full')}
                      key={index}
                      title={`Log loss ${row.logLoss.toFixed(4)} · AUC ${row.auc.toFixed(4)}`}
                    >
                      <div className="study-row-label">
                        <SignalDots signals={row.signals} />
                        <span>{signalLabel(row.signals)}</span>
                      </div>
                      <div className="study-bar-track">
                        <span className="study-bar" style={{ width: `${width}%` }} />
                      </div>
                      <span className="study-row-auc">{row.auc.toFixed(3)}</span>
                      <span className="study-row-lift">{index === 0 ? 'base' : fmtLift(row.liftVsNone)}</span>
                    </div>
                  );
                })}
              </div>

              <div className="study-note">
                <Sparkles size={14} />
                <p>
                  AUC measures how well a model ranks clickers above non-clickers. Higher is better; 0.5 is random.
                  Every row sees the same holdout requests, so the differences come from the signal switches, not from
                  a change in traffic.
                </p>
              </div>
            </>
          )}
        </article>
      </section>

      <section className="model-lower-grid">
        <article className="card weights-card">
          <SectionTitle
            title="Largest learned weights"
            subtitle="Current click model after batch training and live online steps. Longer bars mean a stronger push on the click logit."
          />
          <div className="weight-list">
            {weights.map((item) => {
              const block = BLOCK_META[item.def.block];
              const positive = item.weight >= 0;
              const width = Math.max(2, (Math.abs(item.weight) / maxAbsWeight) * 50);
              return (
                <div className="weight-row" key={item.def.key} title={`${item.def.label} · ${item.def.block}`}>
                  <span className="weight-dot" style={{ background: block.color }} />
                  <span className="weight-label">{item.def.shortLabel}</span>
                  <span className="weight-block">{block.label}</span>
                  <div className="weight-track">
                    <span className="weight-zero" />
                    <span
                      className={cx('weight-bar', !positive && 'is-negative')}
                      style={{ width: `${width}%`, background: block.color }}
                    />
                  </div>
                  <span className={cx('weight-value', !positive && 'is-negative')}>
                    {positive ? '+' : '−'}
                    {Math.abs(item.weight).toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="card-note">
            Weights update after each live click or skip while online learning is on. Toggle a signal off and its block
            becomes zero at serving time even before the next retrain.
          </p>
        </article>

        <article className="card blocks-card">
          <SectionTitle
            title="Feature blocks"
            subtitle="Every model input belongs to exactly one switch."
            aside={<span className="count-pill">{meta.featureCount} inputs</span>}
          />
          <div className="block-list">
            {(Object.keys(BLOCK_COUNTS) as FeatureBlock[]).map((block) => {
              const blockMeta = BLOCK_META[block];
              const enabled = block === 'base' || state.signals[block];
              return (
                <div className={cx('block-row', !enabled && 'is-off')} key={block}>
                  <span className="block-mark" style={{ background: blockMeta.soft, color: blockMeta.color }}>
                    <i style={{ background: blockMeta.color }} />
                  </span>
                  <div className="block-copy">
                    <div className="block-title">
                      <b>{blockMeta.label}</b>
                      <span>{BLOCK_COUNTS[block]} inputs</span>
                      <em className={enabled ? 'is-on' : 'is-off'}>{enabled ? 'Active' : 'Gated off'}</em>
                    </div>
                    <p>{BLOCK_COPY[block]}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="blocks-summary">
            <Layers size={15} />
            <span>
              <b>{activeInputs}</b> inputs reach the model right now. The other {meta.featureCount - activeInputs} are
              held at zero.
            </span>
          </div>
        </article>
      </section>
    </div>
  );
}
