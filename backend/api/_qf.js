const TOKEN_URLS = {
  production: "https://oauth2.quran.foundation/oauth2/token",
  prelive: "https://prelive-oauth2.quran.foundation/oauth2/token"
};
const API_URLS = {
  production: "https://apis.quran.foundation/content/api/v4",
  prelive: "https://apis-prelive.quran.foundation/content/api/v4"
};
let cachedToken = null;
let tokenExpiresAt = 0;

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "https://syncrozz.github.io");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.end(JSON.stringify(body));
}

async function getToken() {
  const now = Date.now();
  if (cachedToken && tokenExpiresAt > now + 30000) return cachedToken;
  const clientId = process.env.QF_CLIENT_ID;
  const clientSecret = process.env.QF_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("QF credentials are not configured");
  const env = (process.env.QF_ENV || "production").toLowerCase();
  const tokenUrl = TOKEN_URLS[env];
  if (!tokenUrl) throw new Error("QF_ENV must be production or prelive");
  const scopes = process.env.QF_SCOPES || "content.quran.read content.translations.read content.tafsirs.read";
  const basic = Buffer.from(clientId + ":" + clientSecret).toString("base64");
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      Authorization: "Basic " + basic,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: scopes })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error("Quran Foundation token request failed (" + response.status + "): " + (payload.error_description || payload.message || "authentication error"));
  }
  cachedToken = payload.access_token;
  tokenExpiresAt = now + (Number(payload.expires_in) || 3600) * 1000;
  return cachedToken;
}

async function qf(path) {
  const env = (process.env.QF_ENV || "production").toLowerCase();
  const base = API_URLS[env];
  if (!base) throw new Error("QF_ENV must be production or prelive");
  const clientId = process.env.QF_CLIENT_ID;
  let token = await getToken();
  let response = await fetch(base + path, {
    headers: { "x-auth-token": token, "x-client-id": clientId, Accept: "application/json" }
  });
  if (response.status === 401) {
    cachedToken = null;
    tokenExpiresAt = 0;
    token = await getToken();
    response = await fetch(base + path, {
      headers: { "x-auth-token": token, "x-client-id": clientId, Accept: "application/json" }
    });
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("Quran Foundation API returned " + response.status);
    error.status = response.status;
    error.details = payload;
    throw error;
  }
  return payload;
}

module.exports = { json, qf };