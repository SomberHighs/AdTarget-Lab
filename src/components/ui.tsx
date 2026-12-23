import type { CSSProperties, ReactNode } from 'react';
import { SIGNAL_KEYS, SIGNAL_META } from '../engine/constants';
import type { CampaignSignal, Signals } from '../engine/types';
import { cx } from '../lib/format';

export function PageHeading({
  kicker,
  title,
  subtitle,
  actions,
}: {
  kicker: string;
  title: ReactNode;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div className="page-heading-copy">
        <div className="kicker">
          <span className="kicker-line" />
          {kicker}
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {actions && <div className="page-heading-actions">{actions}</div>}
    </header>
  );
}

export function SignalBadge({ signal, short = true }: { signal: CampaignSignal; short?: boolean }) {
  const meta = SIGNAL_META[signal];
  return (
    <span className="signal-badge" style={{ color: meta.color, background: meta.soft }}>
      <i style={{ background: meta.color }} />
      {short ? meta.short : meta.label}
    </span>
  );
}

export function SignalDots({ signals }: { signals: Signals }) {
  return (
    <span className="signal-dots" aria-label="Active signals">
      {SIGNAL_KEYS.map((key) => (
        <i
          key={key}
          title={`${SIGNAL_META[key].short}: ${signals[key] ? 'on' : 'off'}`}
          style={{
            background: signals[key] ? SIGNAL_META[key].color : 'transparent',
            borderColor: signals[key] ? SIGNAL_META[key].color : '#C9C4B8',
          }}
        />
      ))}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  color = '#15181F',
  label,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  color?: string;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cx('toggle', checked && 'is-on')}
      style={{ '--toggle-color': color } as CSSProperties}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export function SectionTitle({
  title,
  subtitle,
  aside,
}: {
  title: string;
  subtitle?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {aside && <div className="section-title-aside">{aside}</div>}
    </div>
  );
}
