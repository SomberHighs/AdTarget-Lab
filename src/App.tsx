import { useEffect, useState } from 'react';
import {
  BarChart3,
  BrainCircuit,
  ChevronRight,
  LayoutDashboard,
  Megaphone,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { SIGNAL_KEYS, SIGNAL_META } from './engine/constants';
import type { SignalKey } from './engine/types';
import { useLab } from './hooks/useLab';
import { cx } from './lib/format';
import { Analytics } from './pages/Analytics';
import { Campaigns } from './pages/Campaigns';
import { ModelLab } from './pages/ModelLab';
import { Overview } from './pages/Overview';
import { Simulator } from './pages/Simulator';

type View = 'overview' | 'simulator' | 'campaigns' | 'model' | 'analytics';

const NAV_ITEMS: Array<{ id: View; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'simulator', label: 'Live Simulator', icon: PlayCircle },
  { id: 'campaigns', label: 'Advertisers', icon: Megaphone },
  { id: 'model', label: 'Model Lab', icon: BrainCircuit },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

const SIDE_LABEL: Record<SignalKey, string> = {
  contextual: 'Contextual',
  firstParty: 'First-party behavioral',
  crossApp: 'Consented cross-app',
};

const SIDE_HINT: Record<SignalKey, string> = {
  contextual: 'Content in view',
  firstParty: 'Learned on own network',
  crossApp: 'Requires player consent',
};

const SPEEDS = [0.5, 1, 2, 4];

function LogoMark() {
  return (
    <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#D8F25C" />
      <circle cx="20" cy="20" r="9.5" fill="none" stroke="#11141B" strokeWidth="2.3" />
      <circle cx="20" cy="20" r="3" fill="#11141B" />
      <path d="M20 5.5v5.5M20 29v5.5M5.5 20H11M29 20h5.5" stroke="#11141B" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="30.5" cy="9.5" r="2.3" fill="#2563EB" />
      <circle cx="31" cy="30" r="2.3" fill="#7C3AED" />
    </svg>
  );
}

export default function App() {
  const { state, training, studying, actions } = useLab();
  const [view, setView] = useState<View>('overview');
  const [resetOpen, setResetOpen] = useState(false);
  const current = NAV_ITEMS.find((item) => item.id === view) ?? NAV_ITEMS[0];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [view]);

  useEffect(() => {
    if (!resetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setResetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetOpen]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button type="button" className="brand" onClick={() => setView('overview')} aria-label="AdTarget Lab home">
          <LogoMark />
          <span className="brand-copy">
            <span className="brand-name">
              AdTarget <em>Lab</em>
            </span>
            <span className="brand-sub">Signal research desk</span>
          </span>
        </button>

        <nav className="side-nav" aria-label="Main navigation">
          <div className="side-label">Workspace</div>
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={cx('nav-item', active && 'is-active')}
                onClick={() => setView(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <item.icon size={17} strokeWidth={active ? 2.4 : 2} />
                <span>{item.label}</span>
                {active && <span className="nav-active-mark" />}
              </button>
            );
          })}
        </nav>

        <div className="side-signals">
          <div className="side-label">
            Signal controls <span>3 gates</span>
          </div>
          {SIGNAL_KEYS.map((key) => {
            const meta = SIGNAL_META[key];
            const on = state.signals[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                title={`${meta.label}: click to ${on ? 'disable' : 'enable'}`}
                className={cx('side-signal', on && 'is-on')}
                style={{ '--sig': meta.color, '--sig-soft': meta.soft } as CSSProperties}
                onClick={() => actions.toggleSignal(key)}
              >
                <span className="side-signal-dot" />
                <span className="side-signal-copy">
                  <b>{SIDE_LABEL[key]}</b>
                  <small>{SIDE_HINT[key]}</small>
                </span>
                <span className="side-signal-state">{on ? 'ON' : 'OFF'}</span>
              </button>
            );
          })}
          <p className="side-hint">Each gate controls both campaign bids and model inputs.</p>
        </div>

        <div className="side-spacer" />

        <div className="side-session">
          <div className="side-session-head">
            <span className="saved-dot" /> Auto-saved on this device
          </div>
          <p>Simulated market only. No real users, ads, or partner data.</p>
          <button type="button" className="side-reset" onClick={() => setResetOpen(true)}>
            <RotateCcw size={13} /> Reset lab
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="crumbs">
            <span className="crumb-root">Workspace</span>
            <ChevronRight size={13} />
            <span className="crumb-current">{current.label}</span>
            <span className="simulated-tag">Simulated market</span>
          </div>
          <div className="topbar-controls">
            <div className={cx('sim-pill', state.running && 'is-live')}>
              <span className="live-dot" />
              {state.running ? 'Simulation live' : 'Simulation paused'}
            </div>
            <div className="speed-switch" role="group" aria-label="Simulation speed">
              {SPEEDS.map((speed) => (
                <button
                  key={speed}
                  type="button"
                  className={state.speed === speed ? 'is-active' : ''}
                  onClick={() => actions.setSpeed(speed)}
                  title={`Run at ${speed}× speed`}
                >
                  {speed}×
                </button>
              ))}
            </div>
            <button
              type="button"
              className="play-button"
              onClick={actions.toggleRunning}
              aria-label={state.running ? 'Pause simulation' : 'Resume simulation'}
              title={state.running ? 'Pause simulation' : 'Resume simulation'}
            >
              {state.running ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            </button>
          </div>
        </header>

        <main className="content">
          <div className="page-enter" key={view}>
            {view === 'overview' && (
              <Overview
                state={state}
                onOpenSimulator={() => setView('simulator')}
                onOpenModelLab={() => setView('model')}
                onSetHoldoutRate={actions.setHoldoutRate}
              />
            )}
            {view === 'simulator' && <Simulator state={state} actions={actions} />}
            {view === 'campaigns' && <Campaigns state={state} actions={actions} />}
            {view === 'model' && <ModelLab state={state} actions={actions} training={training} studying={studying} />}
            {view === 'analytics' && <Analytics state={state} />}
          </div>
        </main>
      </div>

      {resetOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setResetOpen(false);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title">
            <span className="modal-icon">
              <RotateCcw size={20} />
            </span>
            <h3 id="reset-title">Start a fresh lab?</h3>
            <p>
              This clears live traffic, campaign spend, online model updates, the saved signal study, and all settings.
              A new batch model is trained from scratch.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setResetOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  actions.reset();
                  setResetOpen(false);
                }}
              >
                Reset lab
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
