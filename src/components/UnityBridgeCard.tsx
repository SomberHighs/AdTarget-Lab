import { useEffect, useState } from 'react';
import { cx } from '../lib/format';
import { SectionTitle } from './ui';

const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:4317';

export function UnityBridgeCard() {
  const [status, setStatus] = useState<DesktopBridgeStatus | null>(null);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    const bridge = window.adtargetDesktop;
    if (!bridge) {
      setAvailable(false);
      return;
    }
    let active = true;
    bridge
      .getBridgeStatus()
      .then((next) => {
        if (active) setStatus(next);
      })
      .catch(() => {
        if (active) {
          setStatus({
            running: false,
            host: '127.0.0.1',
            port: 4317,
            url: DEFAULT_BRIDGE_URL,
            error: 'Could not read the bridge status.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const running = Boolean(status?.running);
  const error = status?.error ?? null;
  const pillLabel = !available ? 'Desktop app only' : error ? 'Offline' : running ? 'Listening' : 'Starting…';
  const copy = !available
    ? 'Open the Windows desktop app to start the local Unity bridge. This browser preview has no local endpoint.'
    : running
      ? 'Open unity/AdTargetTestGame in Unity and press Play. The game posts to /api/ad-request, then sends your click or skip to /api/ad-outcome. Game requests appear in the log below with a Unity tag.'
      : error ?? 'The local Unity bridge is starting.';

  return (
    <article className="card bridge-card">
      <SectionTitle
        title="Unity game bridge"
        subtitle="Local HTTP endpoint for the Unity test game. Each game request uses this lab's auction, model, budgets, and logs."
        aside={
          <span className={cx('bridge-pill', running && 'is-on', error && 'is-error')}>{pillLabel}</span>
        }
      />
      <div className="bridge-body">
        <div className="bridge-endpoint">
          <small>Endpoint</small>
          <code>{status?.url ?? DEFAULT_BRIDGE_URL}</code>
        </div>
        <p className="bridge-copy">{copy}</p>
      </div>
    </article>
  );
}
