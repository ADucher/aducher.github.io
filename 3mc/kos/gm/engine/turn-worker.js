// Cloudflare Worker: hands out short-lived relay (TURN) passwords to the 3MC:KOS online rooms,
// and stops handing them out when the relay gets close to Cloudflare's free 1,000 GB.
//
// Secrets (Worker > Settings > Variables and Secrets):
//   TURN_KEY_ID          the TURN key's ID                  (Realtime > TURN Server)
//   TURN_KEY_API_TOKEN   the TURN key's secret              (only shown once, when you create the key)
//   CF_ACCOUNT_ID        your Cloudflare account ID         (Account home, right side, "Account ID")
//   CF_ANALYTICS_TOKEN   an API token with "Account Analytics: Read" (My Profile > API Tokens)
// Optional plain variable: LIMIT_GB (default 800).
//
// How the limit works: before giving out passwords, the Worker asks Cloudflare how much the relay sent
// in the last 30 days. At LIMIT_GB or more, it refuses, and passwords already given out expire within 8 hours.
// Open the Worker's link + "/status" in a browser to see the usage.
// Only pages on archibaldducher.com (and localhost, for testing) can get passwords.
const ALLOWED = [/^https:\/\/(www\.)?archibaldducher\.com$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const TTL_SECONDS = 8 * 3600;
const CHECK_EVERY_MS = 5 * 60 * 1000;
let lastCheck = {at: 0, bytes: null};

async function relayBytesLast30Days(env) {
  if (Date.now() - lastCheck.at < CHECK_EVERY_MS && lastCheck.bytes !== null) return lastCheck.bytes;
  const end = new Date(), start = new Date(end.getTime() - 30 * 86400 * 1000);
  const query = `query ($account: string!, $start: Time!, $end: Time!) {
    viewer { accounts(filter: {accountTag: $account}) {
      callsTurnUsageAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { egressBytes } }
    } }
  }`;
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {"Authorization": `Bearer ${env.CF_ANALYTICS_TOKEN}`, "Content-Type": "application/json"},
    body: JSON.stringify({query, variables: {account: env.CF_ACCOUNT_ID, start: start.toISOString(), end: end.toISOString()}}),
  });
  const data = await res.json();
  if (!res.ok || data.errors?.length) throw new Error("Usage check failed: " + JSON.stringify(data.errors || res.status));
  const groups = data.data?.viewer?.accounts?.[0]?.callsTurnUsageAdaptiveGroups || [];
  const bytes = groups.reduce((n, g) => n + (g.sum?.egressBytes || 0), 0);
  lastCheck = {at: Date.now(), bytes};
  return bytes;
}

const json = (body, status, headers) => new Response(JSON.stringify(body, null, 2), {status, headers: {...headers, "Content-Type": "application/json", "Cache-Control": "no-store"}});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const ok = ALLOWED.some(re => re.test(origin));
    const cors = {"Access-Control-Allow-Origin": ok ? origin : "https://archibaldducher.com", "Vary": "Origin"};
    if (request.method === "OPTIONS") return new Response(null, {headers: {...cors, "Access-Control-Allow-Methods": "GET"}});
    const limitGB = Number(env.LIMIT_GB) || 800;

    // Status page: how much the relay used, and whether it's paused. Safe to open in a browser.
    if (url.pathname === "/status") {
      try {
        const used = (await relayBytesLast30Days(env)) / 1e9;
        return json({relayUsedLast30DaysGB: +used.toFixed(3), limitGB, paused: used >= limitGB}, 200, cors);
      } catch (e) { return json({error: String(e.message || e)}, 500, cors); }
    }

    if (!ok) return new Response("Not allowed", {status: 403, headers: cors});
    try {
      if ((await relayBytesLast30Days(env)) / 1e9 >= limitGB) return json({error: "Relay paused: monthly limit reached"}, 429, cors);
    } catch (e) {
      return json({error: "Relay off: couldn't check usage"}, 503, cors); // when unsure, don't hand out passwords
    }
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: {"Authorization": `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json"},
      body: JSON.stringify({ttl: TTL_SECONDS}),
    });
    if (!res.ok) return json({error: "Relay unavailable"}, 502, cors);
    const {iceServers} = await res.json();
    // Browsers complain about port 53 addresses: leave them out.
    const clean = iceServers.map(s => ({...s, urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u))})).filter(s => s.urls.length);
    return json(clean, 200, cors);
  },
};
