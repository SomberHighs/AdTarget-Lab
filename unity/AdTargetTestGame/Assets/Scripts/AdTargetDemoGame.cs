using System.Collections;
using UnityEngine;

namespace AdTargetLab.UnityDemo
{
    /// <summary>
    /// Starts the demo in any scene, including an empty scene. No saved scene is needed.
    /// </summary>
    public static class AdTargetDemoBootstrap
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void CreateDemo()
        {
            if (Object.FindObjectOfType<AdTargetDemoGame>() != null)
            {
                return;
            }

            if (Object.FindObjectOfType<Camera>() == null)
            {
                GameObject cameraObject = new GameObject("AdTarget Demo Camera");
                Camera camera = cameraObject.AddComponent<Camera>();
                camera.clearFlags = CameraClearFlags.SolidColor;
                camera.backgroundColor = new Color(0.055f, 0.063f, 0.086f);
                camera.orthographic = true;
                Object.DontDestroyOnLoad(cameraObject);
            }

            GameObject host = new GameObject("AdTarget Demo Game");
            Object.DontDestroyOnLoad(host);
            host.AddComponent<AdTargetDemoGame>();
        }
    }

    public class AdTargetDemoGame : MonoBehaviour
    {
        private static readonly string[] PlayerIds =
        {
            "maya", "leo", "sofia", "noah", "aisha", "tom", "emma", "jordan"
        };

        private static readonly string[] PlayerLabels =
        {
            "Maya", "Leo", "Sofia", "Noah", "Aisha", "Tom", "Emma", "Jordan"
        };

        private string baseUrl = "http://127.0.0.1:4317";
        private int selectedPlayer;
        private bool busy;
        private AdOfferData activeOffer;
        private string notice = "Start the AdTarget Lab desktop app, then request an ad.";
        private string errorMessage = string.Empty;
        private string healthText = "Not checked";
        private Vector2 scrollPosition;
        private GUIStyle titleStyle;
        private GUIStyle bodyStyle;
        private GUIStyle smallStyle;
        private GUIStyle cardTitleStyle;
        private GUIStyle headlineStyle;

        private void Start()
        {
            StartCoroutine(CheckHealthRoutine());
        }

        private void CheckHealth()
        {
            healthText = "Checking...";
            StartCoroutine(CheckHealthRoutine());
        }

        private IEnumerator CheckHealthRoutine()
        {
            AdTargetClient client = new AdTargetClient(baseUrl);
            yield return client.CheckHealth(
                health =>
                {
                    healthText = "Connected to " + health.app + " " + health.version;
                },
                error =>
                {
                    healthText = error.IsUnavailable ? "Offline" : "Check URL";
                });
        }

        private void RequestAd()
        {
            if (busy || activeOffer != null)
            {
                return;
            }
            busy = true;
            errorMessage = string.Empty;
            notice = "Requesting an ad for " + PlayerLabels[selectedPlayer] + "...";
            StartCoroutine(RequestAdRoutine());
        }

        private IEnumerator RequestAdRoutine()
        {
            AdTargetClient client = new AdTargetClient(baseUrl);
            bool answered = false;
            yield return client.RequestAd(
                PlayerIds[selectedPlayer],
                offer =>
                {
                    answered = true;
                    healthText = "Connected";
                    if (offer.filled && offer.ad != null)
                    {
                        activeOffer = offer;
                        notice = "Ad served by AdTarget Lab. Click the ad or skip it to report the outcome.";
                    }
                    else
                    {
                        activeOffer = null;
                        notice = "No fill. AdTarget Lab recorded an unfilled request.";
                    }
                },
                error =>
                {
                    answered = true;
                    activeOffer = null;
                    errorMessage = error.Message;
                    if (error.IsUnavailable) healthText = "Offline";
                });

            if (!answered)
            {
                errorMessage = "No response from AdTarget Lab.";
            }
            busy = false;
        }

        private void ReportOutcome(bool clicked)
        {
            if (busy || activeOffer == null)
            {
                return;
            }
            busy = true;
            errorMessage = string.Empty;
            StartCoroutine(ReportOutcomeRoutine(activeOffer.offerId, clicked));
        }

        private IEnumerator ReportOutcomeRoutine(string offerId, bool clicked)
        {
            AdTargetClient client = new AdTargetClient(baseUrl);
            bool answered = false;
            yield return client.ReportOutcome(
                offerId,
                clicked,
                () =>
                {
                    answered = true;
                    activeOffer = null;
                    healthText = "Connected";
                    notice = clicked
                        ? "Click recorded. AdTarget Lab updated its log and model."
                        : "Skip recorded. AdTarget Lab logged no click.";
                },
                error =>
                {
                    answered = true;
                    // The outcome did not reach the lab, so the offer can no longer
                    // be completed. Clear it and let the player request a new ad.
                    activeOffer = null;
                    errorMessage = error.Message;
                    if (error.IsUnavailable) healthText = "Offline";
                });

            if (!answered)
            {
                activeOffer = null;
                errorMessage = "No response from AdTarget Lab.";
            }
            busy = false;
        }

        private void EnsureStyles()
        {
            if (titleStyle != null)
            {
                return;
            }

            titleStyle = new GUIStyle(GUI.skin.label)
            {
                fontSize = 26,
                fontStyle = FontStyle.Bold,
                wordWrap = true
            };
            titleStyle.normal.textColor = Color.white;

            bodyStyle = new GUIStyle(GUI.skin.label)
            {
                fontSize = 14,
                wordWrap = true
            };
            bodyStyle.normal.textColor = new Color(0.86f, 0.88f, 0.92f);

            smallStyle = new GUIStyle(GUI.skin.label)
            {
                fontSize = 12,
                wordWrap = true
            };
            smallStyle.normal.textColor = new Color(0.62f, 0.66f, 0.74f);

            cardTitleStyle = new GUIStyle(GUI.skin.label)
            {
                fontSize = 15,
                fontStyle = FontStyle.Bold,
                wordWrap = true
            };

            headlineStyle = new GUIStyle(GUI.skin.label)
            {
                fontSize = 23,
                fontStyle = FontStyle.Bold,
                wordWrap = true
            };
        }

        private void DrawAdCard(AdCreativeData ad)
        {
            Color accent = ParseColor(ad.accent, new Color(0.86f, 0.95f, 0.4f));
            Color ink = ParseColor(ad.ink, new Color(0.06f, 0.08f, 0.1f));

            GUIStyle brandStyle = new GUIStyle(cardTitleStyle);
            brandStyle.normal.textColor = ink;
            GUIStyle adHeadlineStyle = new GUIStyle(headlineStyle);
            adHeadlineStyle.normal.textColor = ink;
            GUIStyle adBodyStyle = new GUIStyle(bodyStyle);
            adBodyStyle.normal.textColor = ink;
            GUIStyle adMetaStyle = new GUIStyle(smallStyle);
            adMetaStyle.normal.textColor = ink;

            string brand = string.IsNullOrEmpty(ad.brand) ? "Sponsored" : ad.brand;
            string product = string.IsNullOrEmpty(ad.product) ? string.Empty : "  ·  " + ad.product;
            string cta = string.IsNullOrEmpty(ad.cta) ? "Learn more" : ad.cta;
            string signal = string.IsNullOrEmpty(ad.signal) ? "broad" : ad.signal;

            Color previousBackground = GUI.backgroundColor;
            GUI.backgroundColor = accent;
            GUILayout.BeginVertical(GUI.skin.box);
            GUI.backgroundColor = previousBackground;

            GUILayout.Label((brand + product).ToUpperInvariant(), brandStyle);
            GUILayout.Space(3f);
            GUILayout.Label(ad.headline ?? string.Empty, adHeadlineStyle);
            GUILayout.Space(4f);
            GUILayout.Label(ad.body ?? string.Empty, adBodyStyle);
            GUILayout.Space(8f);
            GUILayout.Label(
                cta + "  ·  " + signal + "  ·  pCTR " + (ad.pCTR * 100f).ToString("0.0") + "%",
                adMetaStyle);

            GUILayout.EndVertical();
        }

        private void OnGUI()
        {
            EnsureStyles();

            GUI.color = new Color(0.055f, 0.063f, 0.086f, 1f);
            GUI.DrawTexture(new Rect(0f, 0f, Screen.width, Screen.height), Texture2D.whiteTexture);
            GUI.color = Color.white;

            float width = Mathf.Min(780f, Screen.width - 24f);
            float height = Mathf.Min(780f, Screen.height - 24f);
            Rect area = new Rect((Screen.width - width) * 0.5f, (Screen.height - height) * 0.5f, width, height);

            GUILayout.BeginArea(area, GUI.skin.box);
            scrollPosition = GUILayout.BeginScrollView(scrollPosition);

            GUILayout.BeginHorizontal();
            GUILayout.Label("AdTarget Lab · Unity test game", titleStyle);
            GUILayout.FlexibleSpace();
            GUILayout.Label(healthText, smallStyle, GUILayout.Width(260f));
            GUILayout.EndHorizontal();
            GUILayout.Label(
                "Every ad request goes to the running AdTarget Lab desktop app. The same engine picks the ad, then records the click or skip you report.",
                bodyStyle);
            GUILayout.Space(10f);

            bool controlsEnabled = !busy && activeOffer == null;
            bool previousEnabled = GUI.enabled;

            GUI.enabled = controlsEnabled;
            GUILayout.BeginHorizontal();
            GUILayout.Label("Bridge URL", GUILayout.Width(72f));
            string nextUrl = GUILayout.TextField(baseUrl, GUILayout.Height(26f));
            if (nextUrl != baseUrl)
            {
                baseUrl = nextUrl.Trim();
                healthText = "Not checked";
            }
            if (GUILayout.Button("Check", GUILayout.Width(68f), GUILayout.Height(28f)))
            {
                CheckHealth();
            }
            GUILayout.EndHorizontal();
            GUI.enabled = previousEnabled;

            GUILayout.Space(6f);
            GUILayout.Label("Player persona", smallStyle);
            GUI.enabled = controlsEnabled;
            int nextPlayer = GUILayout.SelectionGrid(selectedPlayer, PlayerLabels, 4, GUILayout.Height(62f));
            GUI.enabled = previousEnabled;
            if (nextPlayer != selectedPlayer)
            {
                selectedPlayer = nextPlayer;
                notice = "Ready to request an ad for " + PlayerLabels[selectedPlayer] + ".";
                errorMessage = string.Empty;
            }
            GUILayout.Space(8f);

            GUI.enabled = controlsEnabled;
            if (GUILayout.Button(
                    busy ? "Talking to AdTarget Lab..." : "Request ad for " + PlayerLabels[selectedPlayer],
                    GUILayout.Height(40f)))
            {
                RequestAd();
            }
            GUI.enabled = previousEnabled;
            GUILayout.Space(8f);

            if (!string.IsNullOrEmpty(errorMessage))
            {
                GUIStyle errorStyle = new GUIStyle(bodyStyle);
                errorStyle.normal.textColor = new Color(1f, 0.62f, 0.56f);
                GUILayout.Label("Error: " + errorMessage, errorStyle);
            }
            else if (!string.IsNullOrEmpty(notice))
            {
                GUILayout.Label(notice, smallStyle);
            }

            if (activeOffer != null && activeOffer.filled && activeOffer.ad != null)
            {
                GUILayout.Space(10f);
                DrawAdCard(activeOffer.ad);
                GUILayout.Space(8f);
                GUI.enabled = !busy;
                GUILayout.BeginHorizontal();
                if (GUILayout.Button("Click ad", GUILayout.Height(42f)))
                {
                    ReportOutcome(true);
                }
                if (GUILayout.Button("Skip ad", GUILayout.Height(42f)))
                {
                    ReportOutcome(false);
                }
                GUILayout.EndHorizontal();
                GUI.enabled = previousEnabled;
                GUILayout.Label("The engine logs your choice and uses it for one online learning step.", smallStyle);
            }

            GUILayout.EndScrollView();
            GUILayout.EndArea();
        }

        private static Color ParseColor(string hex, Color fallback)
        {
            Color parsed;
            if (!string.IsNullOrEmpty(hex) && ColorUtility.TryParseHtmlString(hex, out parsed))
            {
                return parsed;
            }
            return fallback;
        }
    }
}
