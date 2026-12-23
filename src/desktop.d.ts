interface DesktopBridgeStatus {
  running: boolean;
  host: string;
  port: number;
  url: string;
  error: string | null;
}

interface DesktopBridgeCall {
  id: number;
  kind: 'ad-request' | 'ad-outcome';
  payload: Record<string, unknown>;
}

type DesktopBridgeReply =
  | { ok: true; result: unknown }
  | { ok: false; error: string };

type DesktopBridgeHandler = (call: DesktopBridgeCall) => DesktopBridgeReply | Promise<DesktopBridgeReply>;

interface AdTargetDesktopBridge {
  desktop: true;
  platform: string;
  getBridgeStatus(): Promise<DesktopBridgeStatus>;
  setBridgeHandler(handler: DesktopBridgeHandler | null): void;
}

interface Window {
  adtargetDesktop?: AdTargetDesktopBridge;
}
