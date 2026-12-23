# AdTarget Lab Unity test game

A small Unity project that sends ad requests to the AdTarget Lab desktop app and reports the click or skip back to the same engine.

## Requirements

- AdTarget Lab desktop app running on the same computer (port 4317 by default).
- Unity 2022.3 LTS or newer. The project uses only built-in Unity modules: IMGUI, JsonUtility, and UnityWebRequest. It does not use URP, TextMeshPro, or uGUI.

## Open and run

1. Start the AdTarget Lab desktop app. Wait for the window to open. The app starts a local bridge at `http://127.0.0.1:4317`.
2. Add this folder (`unity/AdTargetTestGame`) in Unity Hub and open it. If Hub asks for a Unity version, pick the version installed on your computer.
3. Open any scene, or use **File → New Scene → Basic**. The demo does not need a saved scene. It creates its camera and interface when you press Play.
4. Press **Play**. The Game view shows the Unity test game.
5. Choose a persona, then select **Request ad for ...**. The ad comes from the running AdTarget Lab engine.
6. Select **Click ad** or **Skip ad**. The game sends that outcome to AdTarget Lab.
7. Look at AdTarget Lab: **Live Simulator → Live request log** shows the game request with a `Unity` tag. **Overview** and **Analytics** include it in totals, charts, and campaign stats.

If the bridge URL uses another port, change the **Bridge URL** field in the game, or set `ADTARGET_BRIDGE_PORT` before starting the desktop app.

## What the game sends

`POST /api/ad-request`

```json
{ "playerId": "maya" }
```

The response is the offer from the same auction engine:

```json
{
  "offerId": "game-...",
  "filled": true,
  "playerId": "maya",
  "playerName": "Maya Chen",
  "ad": {
    "campaignId": "fitfuel",
    "brand": "FitFuel",
    "product": "Protein Bars",
    "headline": "Fuel the next rep.",
    "body": "...",
    "cta": "Shop FitFuel",
    "signal": "contextual",
    "bidCpm": 11,
    "pCTR": 0.12,
    "accent": "#C7F464",
    "accent2": "#1B6B3A",
    "ink": "#0C2416",
    "motif": "stripe"
  }
}
```

If no campaign can bid, `filled` is `false` and `ad` is `null`. The unfilled request is still logged in AdTarget Lab.

`POST /api/ad-outcome`

```json
{ "offerId": "game-...", "clicked": true }
```

Use `false` for a skip. The bridge records the impression, budget spend, click, possible conversion, model update, and log entry when the outcome arrives.

## Player ids

`maya`, `leo`, `sofia`, `noah`, `aisha`, `tom`, `emma`, `jordan`.

Signals, consent, budgets, online learning, and model weights come from the desktop app at request time. Toggle a signal or revoke consent in AdTarget Lab, then request another ad from Unity to see the change. Game requests keep the full auction. The live holdout in the desktop app applies only to automatic simulated traffic, not to Unity requests.

## Files

- `Assets/Scripts/AdTargetModels.cs` — JSON data classes.
- `Assets/Scripts/AdTargetClient.cs` — HTTP calls with UnityWebRequest.
- `Assets/Scripts/AdTargetDemoGame.cs` — runtime bootstrap, persona picker, ad card, and click/skip buttons.
- `Packages/manifest.json` — built-in Unity modules only.
- `ProjectSettings/ProjectVersion.txt` — baseline Unity version.

## Notes

- The project has no saved scene asset by design. `AdTargetDemoBootstrap` creates the camera and game object after the scene loads.
- Unity creates the other ProjectSettings assets and the `.meta` files the first time it opens the project.
- The Bridge URL field must start with `http://` or `https://`. The default is `http://127.0.0.1:4317`.
- If no ad is available, the game shows a no-fill message and AdTarget Lab logs an unfilled request.
- The bridge listens only on `127.0.0.1`.
- All users, ads, and signals are simulated. No real ads are shown.
