import { useMemo } from 'react';
import {
  BadgeCheck,
  Info,
  Lock,
  MousePointerClick,
  Send,
  ShieldCheck,
  ShieldOff,
  Trophy,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { AdCreative } from '../components/AdCreative';
import { UnityBridgeCard } from '../components/UnityBridgeCard';
import { PageHeading, SectionTitle, SignalBadge } from '../components/ui';
import { BLOCK_META, CATEGORIES, SIGNAL_META } from '../engine/constants';
import { exclusionBreakdown } from '../engine/selectors';
import type { AdRequestSource, FeatureBlock, LabState, Signals } from '../engine/types';
import type { LabActions } from '../hooks/useLab';
import {
  cx,
  fmtClock,
  fmtCpm,
  fmtInt,
  fmtMoney,
  fmtPct,
  initials,
  signalColor,
} from '../lib/format';

const BLOCKS: FeatureBlock[] = ['base', 'contextual', 'firstParty', 'crossApp'];

function blockGateNote(block: FeatureBlock, signals: Signals, consented: boolean): string | null {
  if (block === 'base') return null;
  if (!signals[block]) return 'Signal off';
  if (block === 'crossApp' && !consented) return 'No consent';
  return null;
}

function sourceLabel(source: AdRequestSource): string {
  if (source === 'manual') return 'Manual request';
  if (source === 'game') return 'Unity game request';
  return 'Auto traffic';
}

export function Simulator({ state, actions }: { state: LabState; actions: LabActions }) {
  const player = state.players.find((item) => item.id === state.selectedPlayerId) ?? state.players[0];
  const consented = player.crossApp.consented;
  const served = state.playerLastAd[player.id];
  const auction = served?.result;
  const auctionConsented = auction?.consented ?? consented;
  const winner = auction?.winner ?? null;
  const winnerCampaign = winner ? state.campaigns.find((campaign) => campaign.id === winner.campaignId) ?? null : null;

  const topAffinities = useMemo(
    () =>
      [...CATEGORIES]
        .map((category) => ({ category, value: player.firstParty.affinities[category] }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 2),
    [player],
  );

  const groups = useMemo(() => (auction ? exclusionBreakdown(auction.excluded) : []), [auction]);
  const maxBlock = winner
    ? Math.max(...BLOCKS.map((block) => Math.abs(winner.blocks[block])), 0.001)
    : 1;

  const recentEvents = state.events.slice(0, 10);

  return (
    <div className="page simulator-page">
      <PageHeading
        kicker="LIVE SIMULATOR"
        title={
          <>
            Step inside the <em>auction.</em>
          </>
        }
        subtitle="Pick a simulated player, send an ad request, and watch the auction pick a winner. The inspector shows every bid, the inputs the model used, and why other campaigns sat out."
        actions={
          <button type="button" className="btn btn-primary btn-send" onClick={actions.sendRequest}>
            <Send size={15} /> Send ad request for {player.name.split(' ')[0]}
          </button>
        }
      />

      <section className="sim-grid">
        <article className="card roster-card">
          <SectionTitle
            title="Player roster"
            subtitle="Eight simulated people, each with their own context and profile."
          />
          <div className="roster-list">
            {state.players.map((item) => {
              const selected = item.id === player.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={cx('roster-item', selected && 'is-selected')}
                  onClick={() => actions.selectPlayer(item.id)}
                  style={{ '--a': item.avatar[0], '--b': item.avatar[1] } as CSSProperties}
                  aria-pressed={selected}
                >
                  <span className="avatar-dot" aria-hidden="true">
                    {initials(item.name)}
                  </span>
                  <span className="roster-copy">
                    <b>{item.name}</b>
                    <small>
                      {item.context.appName} · {item.context.category}
                    </small>
                  </span>
                  <span
                    className={cx('consent-icon', item.crossApp.consented ? 'is-on' : 'is-off')}
                    title={item.crossApp.consented ? 'Cross-app consent granted' : 'Cross-app consent withheld'}
                  >
                    {item.crossApp.consented ? <ShieldCheck size={15} /> : <ShieldOff size={15} />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="roster-note">
            <Lock size={13} />
            <span>Players without consent never send partner signals to the model or the auction.</span>
          </div>
        </article>

        <article className="card viewer-card">
          <SectionTitle
            title="Player view"
            subtitle={`${player.name} · ${player.role}`}
            aside={
              served ? (
                <span className="viewer-chips">
                  {served.result.holdout && <span className="request-chip is-holdout">Holdout</span>}
                  <span className="request-chip">{sourceLabel(served.source)}</span>
                </span>
              ) : undefined
            }
          />

          <div className="phone-shell">
            <div className="phone-status">
              <span>9:41</span>
              <span className="phone-island" />
              <span className="phone-signal">
                <i />
                <i />
                <i />
                5G
              </span>
            </div>
            <div className="phone-screen">
              <div className="phone-appbar">
                <span className="phone-appicon" style={{ background: player.avatar[0] }}>
                  {player.context.appName.slice(0, 1)}
                </span>
                <div className="phone-apptitle">
                  <b>{player.context.appName}</b>
                  <small>{player.context.category} · For you</small>
                </div>
                <span className="phone-more">•••</span>
              </div>
              <div className="phone-feed">
                <div className="feed-heading">
                  <span className="feed-line w-44" />
                  <span className="feed-line w-24" />
                </div>
                <div className="feed-line w-92" />
                <div className="feed-line w-70" />
                <div className="ad-slot-head">
                  <span>Sponsored</span>
                  <span>Ad slot · AdTarget Lab</span>
                </div>
                {winnerCampaign ? (
                  <AdCreative campaign={winnerCampaign} size="phone" />
                ) : (
                  <div className="phone-empty">
                    <span className="empty-orbit" />
                    <b>No ad served yet</b>
                    <small>Send a request to fill this slot.</small>
                  </div>
                )}
                <div className="feed-card-row">
                  <span className="feed-tile" />
                  <div>
                    <span className="feed-line w-86" />
                    <span className="feed-line w-56" />
                  </div>
                </div>
                <div className="feed-line w-80" />
                <div className="feed-line w-64" />
              </div>
            </div>
          </div>

          {served && winner && (
            <div className="outcome-strip">
              <span className={cx('outcome-chip', served.clicked ? 'is-good' : 'is-muted')}>
                <MousePointerClick size={13} />
                {served.clicked ? 'Click recorded' : 'No click'}
              </span>
              {served.converted && (
                <span className="outcome-chip is-good">
                  <BadgeCheck size={13} />
                  Conversion
                </span>
              )}
              <span className="outcome-chip is-neutral">pCTR {fmtPct(winner.pCTR, 2)}</span>
              <span className="outcome-chip is-neutral">{served.modelUpdated ? 'Model updated' : 'Model frozen'}</span>
            </div>
          )}

          <div className="profile-box">
            <div className="profile-box-title">Signals available for this request</div>
            <div className="profile-row">
              <i className="profile-dot" style={{ background: SIGNAL_META.contextual.color }} />
              <div className="profile-copy">
                <small>Contextual</small>
                <b>
                  {player.context.appName} · {player.context.category} · {player.context.device} · {player.context.hourBucket}
                </b>
              </div>
              <span className="profile-tag">In view</span>
            </div>
            <div className="profile-row">
              <i className="profile-dot" style={{ background: SIGNAL_META.firstParty.color }} />
              <div className="profile-copy">
                <small>First-party behavioral</small>
                <b title="Top two interests learned inside your own apps">
                  {topAffinities.map((item) => `${item.category} ${item.value.toFixed(2)}`).join(' · ')}
                </b>
              </div>
              <span className="profile-tag">Own network</span>
            </div>
            <div className="profile-row">
              <i className="profile-dot" style={{ background: SIGNAL_META.crossApp.color }} />
              <div className="profile-copy">
                <small>Consented cross-app</small>
                <b title={consented ? `Partner sources: ${player.crossApp.sources.join(', ')}` : 'Partner signals stay unused until consent is granted'}>
                  {consented ? player.crossApp.segments.join(' · ') : 'Partner segments locked'}
                </b>
              </div>
              <button
                type="button"
                className={cx('consent-pill', consented && 'is-on')}
                onClick={() => actions.toggleConsent(player.id)}
                title={consented ? 'Revoke simulated cross-app consent' : 'Grant simulated cross-app consent'}
              >
                {consented ? <ShieldCheck size={12} /> : <ShieldOff size={12} />}
                {consented ? 'Granted' : 'Withheld'}
              </button>
            </div>
            <p className="profile-foot">Simulated consent switch. A change applies to the next ad request.</p>
          </div>
        </article>

        <article className="card inspector-card">
          <SectionTitle
            title="Auction inspector"
            subtitle={auction ? `${fmtClock(auction.at)} · Request #${auction.id.split('-').pop()}` : 'No request yet'}
            aside={
              winner ? (
                <span className="request-chip is-accent">
                  <Trophy size={12} /> {auction?.candidates.length ?? 0} eligible bid{auction?.candidates.length === 1 ? '' : 's'}
                </span>
              ) : undefined
            }
          />

          {!auction ? (
            <div className="inspector-empty">
              <span className="empty-orbit" />
              <b>Nothing to inspect yet</b>
              <p>Send an ad request for {player.name} to see every eligible bid and its expected value.</p>
              <button type="button" className="btn btn-secondary" onClick={actions.sendRequest}>
                <Send size={14} /> Send request
              </button>
            </div>
          ) : (
            <>
              {auction.holdout && (
                <div className="notice notice-holdout">
                  <Info size={15} />
                  <p>
                    <b>Holdout request.</b> Signals were withheld for this automatic request, so only broad campaigns
                    could bid.
                  </p>
                </div>
              )}
              {winner ? (
                <div className="winner-banner">
                  <div className="winner-main">
                    <span className="winner-kicker">
                      <Trophy size={12} /> Winning bid
                    </span>
                    <b>{winner.campaignName}</b>
                    <small>
                      {winner.advertiser} · <SignalBadge signal={winner.signal} />
                    </small>
                  </div>
                  <div className="winner-numbers">
                    <div>
                      <small>Clearing bid</small>
                      <b>{fmtCpm(winner.bidCpm)}</b>
                    </div>
                    <div>
                      <small>Predicted CTR</small>
                      <b>{fmtPct(winner.pCTR, 2)}</b>
                    </div>
                    <div>
                      <small>Bid × pCTR</small>
                      <b>{winner.score.toFixed(2)}</b>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="winner-banner is-empty">
                  <div className="winner-main">
                    <span className="winner-kicker">No fill</span>
                    <b>No campaign could bid</b>
                    <small>Every campaign was paused, out of budget, or blocked by targeting gates.</small>
                  </div>
                </div>
              )}

              <div className="inspector-section">
                <div className="inspector-subhead">
                  <span>Candidate bids</span>
                  <small>Ranked by expected value</small>
                </div>
                {auction.candidates.length > 0 ? (
                  <div className="candidate-table">
                    <div className="candidate-head">
                      <span>#</span>
                      <span>Ad</span>
                      <span>Bid</span>
                      <span>pCTR</span>
                      <span>Score</span>
                    </div>
                    <div className="candidate-list">
                      {auction.candidates.map((candidate, index) => (
                        <div className={cx('candidate-row', index === 0 && 'is-winner')} key={candidate.campaignId}>
                          <span className="candidate-rank">{index + 1}</span>
                          <div className="candidate-name">
                            <b>{candidate.campaignName}</b>
                            <small>
                              <i style={{ background: signalColor(candidate.signal) }} />
                              {SIGNAL_META[candidate.signal].short} · {candidate.advertiser}
                            </small>
                          </div>
                          <span className="mono-cell">{fmtCpm(candidate.bidCpm)}</span>
                          <span className="mono-cell">{fmtPct(candidate.pCTR, 2)}</span>
                          <span className="mono-cell strong">{candidate.score.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="inspector-none">No eligible campaign for this request.</p>
                )}
              </div>

              {winner && (
                <div className="inspector-section">
                  <div className="inspector-subhead">
                    <span>Why it won</span>
                    <small>Contribution to the click logit</small>
                  </div>
                  <div className="contribution-list">
                    {BLOCKS.map((block) => {
                      const note = blockGateNote(block, auction.signals, auctionConsented);
                      const value = note ? 0 : winner.blocks[block] ?? 0;
                      const meta = BLOCK_META[block];
                      return (
                        <div className={cx('contribution-row', note && 'is-gated')} key={block}>
                          <span className="contribution-label">
                            <i style={{ background: note ? '#C9C4B8' : meta.color }} />
                            {meta.label}
                          </span>
                          <div className="contribution-track">
                            <span
                              className="contribution-fill"
                              style={{
                                width: `${Math.max(3, (Math.abs(value) / maxBlock) * 100)}%`,
                                background: meta.color,
                                opacity: value >= 0 ? 0.92 : 0.45,
                              }}
                            />
                          </div>
                          <span className="contribution-value">{note ? note : `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="why-note">
                    <Info size={13} />
                    <span>
                      Total logit = base + active blocks. A gated block is zero, so that signal cannot move this score.
                    </span>
                  </div>
                </div>
              )}

              <div className="inspector-section">
                <div className="inspector-subhead">
                  <span>Not in this auction</span>
                  <small>{auction.excluded.length} campaigns</small>
                </div>
                {groups.length > 0 ? (
                  <div className="exclusion-list">
                    {groups.map((group) => {
                      const meta = SIGNAL_META[group.signal];
                      return (
                        <span
                          className="exclusion-chip"
                          key={group.key}
                          style={
                            group.reason === 'signal_off'
                              ? { background: meta.soft, color: meta.color }
                              : undefined
                          }
                        >
                          <i style={{ background: group.reason === 'signal_off' ? meta.color : '#A8A296' }} />
                          {group.label}
                          <b>×{group.count}</b>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="inspector-none">Every campaign passed its gates for this request.</p>
                )}
              </div>
            </>
          )}
        </article>
      </section>

      <UnityBridgeCard />

      <article className="card live-log-card">
        <SectionTitle
          title="Live request log"
          subtitle="Latest ten requests across the simulated audience, including Unity game traffic."
          aside={
            <span className={cx('inline-live', state.running && 'is-live')}>
              <i /> {state.running ? 'Updating live' : 'Simulation paused'}
            </span>
          }
        />
        {recentEvents.length > 0 ? (
          <div className="log-table">
            <div className="log-head">
              <span>Time</span>
              <span>Player</span>
              <span>Ad served</span>
              <span>Signal</span>
              <span>pCTR</span>
              <span>Outcome</span>
              <span>Cleared</span>
            </div>
            <div className="log-rows">
              {recentEvents.map((event) => (
                <div className="log-row" key={event.id}>
                  <span className="log-time">{fmtClock(event.at)}</span>
                  <span className="log-player">
                    <i
                      style={{
                        background: `linear-gradient(135deg, ${
                          state.players.find((item) => item.id === event.playerId)?.avatar[0] ?? '#64748B'
                        }, ${state.players.find((item) => item.id === event.playerId)?.avatar[1] ?? '#CBD5E1'})`,
                      }}
                    />
                    {event.playerName}
                  </span>
                  <span className="log-ad">
                    {event.filled ? (
                      <>
                        <b>{event.campaignName}</b>
                        <small>{event.advertiser}</small>
                      </>
                    ) : (
                      <b className="muted-text">No fill</b>
                    )}
                    {event.source === 'game' && <span className="game-tag">Unity</span>}
                    {event.holdout && <span className="holdout-tag">Holdout</span>}
                  </span>
                  <span>{event.signal ? <SignalBadge signal={event.signal} /> : <span className="muted-text">—</span>}</span>
                  <span className="mono-cell">{event.filled ? fmtPct(event.pCTR, 2) : '—'}</span>
                  <span className="log-outcome">
                    {event.filled ? (
                      <>
                        <span className={event.clicked ? 'is-click' : 'is-skip'}>
                          <i /> {event.clicked ? 'Clicked' : 'No click'}
                        </span>
                        {event.converted && (
                          <span className="is-conv">
                            <BadgeCheck size={12} /> Converted
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="is-skip">
                        <i /> Unfilled
                      </span>
                    )}
                  </span>
                  <span className="mono-cell strong">{event.filled ? fmtMoney(event.revenue, 4) : '—'}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="log-empty">The first request will appear here. Requests: {fmtInt(state.totals.requests)}.</div>
        )}
      </article>
    </div>
  );
}
