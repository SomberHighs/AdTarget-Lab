# AdTarget Lab

A local Windows desktop app for studying ad targeting signals. It contains a simulated ad market: eight simulated people, twelve simulated advertisers, a live ad-request simulator, a trainable click model, an auction engine, and an analytics dashboard.

It also includes a small Unity test game that sends game-side ad requests to the same desktop engine over a local HTTP bridge.

All data is synthetic. The app sends nothing to the internet, uses no real users, ads, or partner data, and the Unity bridge listens only on `127.0.0.1`.

| Overview | Model Lab |
| --- | --- |
| ![Overview](preview/01-overview.png) | ![Model Lab](preview/04-model-top.png) |

## Run it

Requirements for development: Node.js 22 or newer and npm.

```bash
npm install
npm run dev        # browser UI at http://localhost:3000
npm run build      # type-check and build the renderer into dist/
npm start          # desktop window (Electron) using the built renderer
npm test           # 32 engine and bridge tests (Vitest)
npm run package:win # Windows x64 package (see below)
```

The repository does not include a prebuilt Windows app. To make one, run `npm run package:win`. The command creates these files in `release/` on your computer (the folder is not part of the repository):

- `release/AdTarget-Lab-0.1.0-Windows-x64.zip` — copy this to a Windows PC, extract it, then run `AdTargetLab.exe`. The zip also contains the Unity test game in `AdTarget-Unity-Test-Game/`.
- `release/AdTargetLab-win32-x64/` — the same app as an unpacked folder.
- `release/AdTarget-Unity-Test-Game/` — a copy of the Unity test game for the Windows package.

The build is unsigned. Windows SmartScreen may show a warning; choose **More info → Run anyway**. The app needs Windows 10 or 11, 64-bit. It keeps its state on the local device only.

## What is in the app

- **Overview** — live market health, spend, CTR, signal win shares, the three signal gates, and a live signal holdout with live click, conversion, and revenue lift.
- **Live Simulator** — pick a player, send one ad request, and inspect the candidate bids, the winning bid, each feature block's contribution to the click logit, and the reason every other campaign was excluded. Consent for each player can be granted or revoked here. A Unity bridge card shows the local endpoint and status.
- **Advertisers** — twelve campaigns with bids, daily budgets, pacing, targeting rules, and pause switches.
- **Model Lab** — click model metrics on held-out requests, a learning curve, input switches for the three signals, retrain, and a fixed signal study.
- **Analytics** — conversion funnel, five-second momentum chart, performance by signal, audience contexts, and the advertiser leaderboard.

The simulation runs continuously at 1× by default (about 3.3 requests per second). Use the top-bar controls to pause, single-step from the simulator, or change speed (0.5×, 1×, 2×, 4×). State is saved in local storage about once per second and on exit. **Reset lab** restores the initial state and retrains the model.

## Signals are independent switches

Each signal has its own sidebar switch. A switch controls two things at the same time:

1. **Campaign eligibility** — a campaign that needs the signal cannot bid when the switch is off.
2. **Model inputs** — that signal's feature block is held at zero in training, retraining, and serving.

| Signal | Feature block | Inputs | Campaign gate | What the inputs are |
| --- | --- | --- | --- | --- |
| Contextual | `contextual` | 16 | Context must match a target category | Context match flag, 8 category flags, 4 time-of-day flags, 3 device flags |
| First-party behavioral | `firstParty` | 3 | Top category affinity must reach the campaign threshold | Category affinity, engagement score, loyalty score |
| Consented cross-app | `crossApp` | 9 | Consent must be granted and a partner segment must match | Segment match flag, 8 partner segment flags |
| Broad / ad baseline | `base` (always active) | 13 | No gate; always eligible while active and funded | Bias plus one identity input for each of the 12 ads |

Total: 41 inputs. Campaigns only use one signal gate each, so the effect of each family can be measured alone and in combination.

Consent is per player. When consent is revoked, the cross-app block is zero for that player, cross-app campaigns are excluded from their auction, and no partner segment reaches the model. The profile changes apply to the next ad request.

## Model

The model is a logistic click regression trained with mini-batch Adam on synthetic request examples.

- Initial batch fit: 16,000 training requests, 4,000 held-out requests, 22 epochs, learning rate 0.05, batch 96.
- Online learning: when enabled, each live click or skip updates the weights with one small SGD step. **Retrain model** refits the batch model on a fresh sample using only the active signals.
- Click truth: `p(click) = 0.3 × sigmoid(logit)`. The logit adds effects from all three signal families. This keeps the model well calibrated while giving realistic click rates (live CTR is around 10–11% for auction winners).
- **Signal study**: eight models train on the same 24,000 requests and are scored on the same 5,000 held-out requests, one for every combination of the three signals. Results are deterministic (fixed seed). Current study values on seed 4242:

| Model | Holdout AUC |
| --- | --- |
| Ad baseline only | 0.546 |
| + Contextual only | 0.619 (isolated lift +0.074) |
| + First-party only | 0.576 (isolated lift +0.031) |
| + Cross-app only | 0.638 (isolated lift +0.093) |
| Context + first-party | 0.619 |
| Context + cross-app | 0.642 |
| First-party + cross-app | 0.648 |
| All three | 0.679 (+0.134 over baseline) |

The isolated lifts show the gain when a signal is the only one available. The incremental lifts show the extra gain when a signal is added to the other two. All are positive on this seed.

## Auction

- Eligible bids are active campaigns with remaining daily budget that pass their signal gate.
- Score = `bid CPM × predicted CTR`.
- The highest score wins and pays its own bid (first-price), so revenue = impressions × bid CPM / 1,000. If no campaign is eligible, the request is unfilled.

## Live signal holdout

The Overview page includes a live randomized holdout. A random share of automatic live requests (10% by default) gets no signals. Only broad campaigns can bid on these requests. This gives a control group for the live market outcomes.

- **Signal rows** count filled automatic impressions won by campaigns that use that signal: contextual, first-party behavioral, or consented cross-app.
- **Holdout row** counts filled automatic impressions from the no-signal holdout. Only broad campaigns bid there.
- **Click rate** is clicks divided by impressions. **Conversion rate** is conversions divided by impressions. **Revenue** is dollars per 1,000 impressions.
- **Lift** compares each signal group with the holdout. The large number is the relative change. The small line is the gap in percentage points for rates, or dollars per 1,000 impressions for revenue. If the holdout value is zero, the card shows the absolute gap and notes that the base is zero.
- **Holdout share** buttons in the card switch the share between 5%, 10%, and 20% for new requests. Numbers are cumulative since reset.
- **Manual and Unity game requests** keep the full auction. They do not join the holdout experiment.
- Holdout requests carry a `Holdout` tag in the Live Simulator log. If the selected player's latest automatic ad came from the holdout, the Simulator shows a Holdout chip and explains why only broad campaigns could bid.

The holdout uses its own random stream, so the existing click, conversion, and player draws keep their order. The live holdout is separate from the batch test set and signal study in Model Lab.

## Unity test game

The Unity project is in `unity/AdTargetTestGame`. It is a small game-side ad client: pick one of the eight simulated personas, request an ad, then report a click or skip.

1. Start AdTarget Lab (the Windows app or `npm start`). The Electron main process starts a local bridge at `http://127.0.0.1:4317`.
2. Open `unity/AdTargetTestGame` in Unity 2022.3 LTS or newer. Open any scene, or make a new basic scene, and press **Play**. The demo creates its own camera and interface at runtime, so no saved scene is needed.
3. Choose a persona and select **Request ad for ...**.
4. Select **Click ad** or **Skip ad**. The game sends the outcome to AdTarget Lab.
5. Open **Live Simulator** in the desktop app. The game request appears in the live log with a `Unity` tag. It also updates Overview, Analytics, campaign budgets, and the click model.

Game requests use the same engine as the desktop simulator. Campaign eligibility, signal switches, consent, bids, budgets, model weights, online learning, and logs all come from the running app. Unity game requests keep the full auction and do not join the live signal holdout, which applies only to automatic simulated traffic.

### Bridge API

The bridge listens on `127.0.0.1` only, on port `4317` by default. Set `ADTARGET_BRIDGE_PORT` before starting the desktop app to use another port.

| Method and path | Body | Result |
| --- | --- | --- |
| `GET /api/health` | none | App name, version, and bridge status |
| `POST /api/ad-request` | `{"playerId":"maya"}` | Offer with `offerId`, `filled`, player name, and ad creative or `ad: null` |
| `POST /api/ad-outcome` | `{"offerId":"game-...","clicked":true}` | Records the game click or skip and returns `{"ok":true}` |

A game request is two steps. The first step runs the auction and returns a frozen offer. The second step records the game's click or skip as the request outcome, including the impression, spend, possible conversion, online model step, and log entry. If no campaign can bid, the offer has `filled: false` and the unfilled request is logged right away. A filled offer waits for its outcome for up to 15 minutes.

Send JSON with `Content-Type: application/json`. The bridge rejects requests that have a browser `Origin` header, so a web page cannot change lab state through the local endpoint. Use the Unity game, curl, or another local HTTP client.

See `unity/AdTargetTestGame/README.md` for the Unity steps and JSON examples.

## Project layout

```
electron/        Electron main process, local Unity HTTP bridge, and preload
src/engine/      Pure TypeScript engine: data, features, model, auction, study, holdout, simulation, selectors, storage
src/bridge/      Tests for the local Unity HTTP bridge
src/hooks/       React state hook, ticker, online learning, persistence, Unity bridge handler
src/pages/       Overview, Simulator, Campaigns, ModelLab, Analytics
src/components/  Shared UI, charts, ad creative renderer, signal holdout card, Unity bridge status card
scripts/         Icon generation and Windows packaging
unity/AdTargetTestGame/  Small Unity game project that calls the bridge
build/           Icon source and generated icon files
preview/         UI screenshots at 1440 × 1000
```

The engine under `src/engine/` has no DOM dependency, so the browser UI, tests, desktop simulator, and Unity bridge all call the same code.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on port 3000 |
| `npm run build` | TypeScript check plus Vite production build |
| `npm test` | Vitest tests: feature isolation, consent gating, auction gates and scoring, online updates, model learning, signal study, warmup, simulation, live holdout, Unity game flow, HTTP bridge, and saved-state storage |
| `npm run typecheck` | TypeScript check only |
| `npm start` | Launch Electron with the built `dist/` files |
| `npm run make:icon` | Rebuild `build/icon.png`, `build/icon.ico`, and `electron/icon.png` from `build/icon.svg` |
| `npm run package:win` | Regenerate icons, build the renderer, and create the Windows x64 app and zip in `release/` |

To use a Vite dev server inside Electron, set `VITE_DEV_SERVER_URL=http://localhost:3000` before `npm start`. Without it, Electron loads `dist/index.html`.

## Scope

This repository contains the desktop app and the Unity test game. The simulated market is complete, and game-side ad requests run through the same engine and appear in the Live Simulator and Analytics.

The Unity project targets Unity 2022.3 LTS or newer. It uses only built-in Unity modules (IMGUI, JsonUtility, and UnityWebRequest) and builds its interface at runtime.
