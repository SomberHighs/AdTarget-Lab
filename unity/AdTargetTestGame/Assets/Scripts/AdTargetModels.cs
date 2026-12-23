using System;

namespace AdTargetLab.UnityDemo
{
    [Serializable]
    public class AdRequestPayload
    {
        public string playerId;
    }

    [Serializable]
    public class AdOutcomePayload
    {
        public string offerId;
        public bool clicked;
    }

    [Serializable]
    public class AdCreativeData
    {
        public string campaignId;
        public string brand;
        public string product;
        public string headline;
        public string body;
        public string cta;
        public string signal;
        public float bidCpm;
        public float pCTR;
        public string accent;
        public string accent2;
        public string ink;
        public string motif;
    }

    [Serializable]
    public class AdOfferData
    {
        public string offerId;
        public bool filled;
        public string playerId;
        public string playerName;
        public AdCreativeData ad;
    }

    [Serializable]
    public class HealthData
    {
        public bool ok;
        public string app;
        public string version;
        public bool bridge;
    }

    [Serializable]
    public class ErrorData
    {
        public string error;
    }
}
