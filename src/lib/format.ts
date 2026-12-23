import { SIGNAL_META } from '../engine/constants';
import type { Campaign } from '../engine/types';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function fmtInt(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function fmtMoney(value: number, digits = 2): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function fmtPct(fraction: number, digits = 1): string {
  if (!Number.isFinite(fraction)) return '—';
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function fmtAuc(value: number, digits = 3): string {
  return value.toFixed(digits);
}

export function fmtLift(value: number, digits = 3): string {
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`;
}

export function fmtCpm(value: number): string {
  return `$${value.toFixed(2)}`;
}

export function fmtClock(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function compactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1000).toFixed(0)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return fmtInt(value);
}

export function signalColor(signal: Campaign['signal']): string {
  return SIGNAL_META[signal].color;
}

/** Short, explicit rule text for the campaign page and auction inspector. */
export function describeRule(campaign: Campaign): string {
  switch (campaign.signal) {
    case 'contextual':
      return `Bid when the current content is ${campaign.targeting.contextCategories?.join(' or ')}.`;
    case 'firstParty': {
      const category = campaign.targeting.affinityCategory ?? 'Food';
      return `Bid when first-party ${category} affinity is at least ${(campaign.targeting.affinityThreshold ?? 0.5).toFixed(2)}.`;
    }
    case 'crossApp':
      return `Bid only with consent and a ${campaign.targeting.segments?.join(' or ')} partner segment.`;
    case 'broad':
      return 'Bid on every request. No targeting signal needed.';
    default:
      return '';
  }
}
