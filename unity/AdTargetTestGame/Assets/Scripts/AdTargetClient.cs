using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace AdTargetLab.UnityDemo
{
    /// <summary>Error from a bridge call, with a flag for an unavailable desktop app.</summary>
    public class AdTargetError
    {
        public readonly string Message;
        public readonly bool IsUnavailable;

        public AdTargetError(string message, bool isUnavailable)
        {
            Message = message;
            IsUnavailable = isUnavailable;
        }
    }

    /// <summary>Sends ad requests and outcomes to the local AdTarget Lab bridge.</summary>
    public class AdTargetClient
    {
        private const string InvalidUrlMessage =
            "Bridge URL must start with http:// or https://. Example: http://127.0.0.1:4317";

        private readonly string baseUrl;

        public AdTargetClient(string baseUrl)
        {
            this.baseUrl = (baseUrl ?? string.Empty).Trim().TrimEnd('/');
        }

        private static bool IsValidBaseUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                return false;
            }
            Uri parsed;
            if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out parsed))
            {
                return false;
            }
            return (parsed.Scheme == Uri.UriSchemeHttp || parsed.Scheme == Uri.UriSchemeHttps)
                && !string.IsNullOrEmpty(parsed.Host);
        }

        public IEnumerator CheckHealth(Action<HealthData> onSuccess, Action<AdTargetError> onError)
        {
            if (!IsValidBaseUrl(baseUrl))
            {
                onError?.Invoke(new AdTargetError(InvalidUrlMessage, false));
                yield break;
            }

            using (UnityWebRequest request = UnityWebRequest.Get(baseUrl + "/api/health"))
            {
                request.timeout = 5;
                yield return request.SendWebRequest();

                if (request.result != UnityWebRequest.Result.Success)
                {
                    onError?.Invoke(ReadError(request));
                    yield break;
                }

                HealthData health = Parse<HealthData>(request.downloadHandler.text);
                if (health == null || !health.ok)
                {
                    onError?.Invoke(new AdTargetError("Unexpected health response from AdTarget Lab.", false));
                    yield break;
                }
                onSuccess?.Invoke(health);
            }
        }

        public IEnumerator RequestAd(
            string playerId,
            Action<AdOfferData> onSuccess,
            Action<AdTargetError> onError)
        {
            if (!IsValidBaseUrl(baseUrl))
            {
                onError?.Invoke(new AdTargetError(InvalidUrlMessage, false));
                yield break;
            }

            string json = JsonUtility.ToJson(new AdRequestPayload { playerId = playerId });
            yield return Post(
                "/api/ad-request",
                json,
                text =>
                {
                    AdOfferData offer = Parse<AdOfferData>(text);
                    if (offer == null || string.IsNullOrEmpty(offer.offerId))
                    {
                        onError?.Invoke(new AdTargetError("AdTarget Lab returned an empty offer.", false));
                        return;
                    }
                    onSuccess?.Invoke(offer);
                },
                onError);
        }

        public IEnumerator ReportOutcome(
            string offerId,
            bool clicked,
            Action onSuccess,
            Action<AdTargetError> onError)
        {
            if (!IsValidBaseUrl(baseUrl))
            {
                onError?.Invoke(new AdTargetError(InvalidUrlMessage, false));
                yield break;
            }

            string json = JsonUtility.ToJson(new AdOutcomePayload { offerId = offerId, clicked = clicked });
            yield return Post("/api/ad-outcome", json, _ => onSuccess?.Invoke(), onError);
        }

        private IEnumerator Post(
            string path,
            string json,
            Action<string> onSuccess,
            Action<AdTargetError> onError)
        {
            if (!IsValidBaseUrl(baseUrl))
            {
                onError?.Invoke(new AdTargetError(InvalidUrlMessage, false));
                yield break;
            }

            byte[] body = Encoding.UTF8.GetBytes(json);
            using (UnityWebRequest request = new UnityWebRequest(baseUrl + path, "POST"))
            {
                request.uploadHandler = new UploadHandlerRaw(body);
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Content-Type", "application/json");
                // Longer than the desktop bridge timeout (8 seconds), so the
                // bridge can return its clear timeout message first.
                request.timeout = 12;
                yield return request.SendWebRequest();

                if (request.result != UnityWebRequest.Result.Success)
                {
                    onError?.Invoke(ReadError(request));
                    yield break;
                }
                onSuccess?.Invoke(request.downloadHandler.text);
            }
        }

        private static T Parse<T>(string text) where T : class
        {
            try
            {
                return JsonUtility.FromJson<T>(text);
            }
            catch
            {
                return null;
            }
        }

        private static AdTargetError ReadError(UnityWebRequest request)
        {
            bool isUnavailable =
                request.result == UnityWebRequest.Result.ConnectionError
                || request.responseCode == 0
                || request.responseCode == 503
                || request.responseCode == 504;

            string text = request.downloadHandler != null ? request.downloadHandler.text : string.Empty;
            if (!string.IsNullOrEmpty(text))
            {
                ErrorData data = Parse<ErrorData>(text);
                if (data != null && !string.IsNullOrEmpty(data.error))
                {
                    return new AdTargetError(data.error, isUnavailable);
                }
            }
            if (!string.IsNullOrEmpty(request.error))
            {
                return new AdTargetError(
                    "Could not reach AdTarget Lab at " + request.url + " (" + request.error + ").",
                    isUnavailable);
            }
            return new AdTargetError("Could not reach AdTarget Lab at " + request.url + ".", isUnavailable);
        }
    }
}
