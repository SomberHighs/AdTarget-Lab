import { ArrowUpRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Campaign } from '../engine/types';

export function AdCreative({ campaign, size = 'banner' }: { campaign: Campaign; size?: 'banner' | 'phone' }) {
  const style = {
    '--c1': campaign.accent,
    '--c2': campaign.accent2,
    '--ink': campaign.ink,
  } as CSSProperties;

  return (
    <div className={`ad-creative ad-${size} motif-${campaign.motif}`} style={style}>
      <span className="ad-shape s1" aria-hidden="true" />
      <span className="ad-shape s2" aria-hidden="true" />
      <span className="ad-shape s3" aria-hidden="true" />
      <div className="ad-head">
        <span className="ad-brand">{campaign.advertiser}</span>
        <span className="ad-sponsored">Sponsored</span>
      </div>
      <div className="ad-copy">
        <div className="ad-headline">{campaign.headline}</div>
        {size === 'phone' && <div className="ad-body">{campaign.body}</div>}
      </div>
      <div className="ad-foot">
        <span className="ad-cta">
          {campaign.cta} <ArrowUpRight size={13} strokeWidth={2.4} />
        </span>
      </div>
    </div>
  );
}
