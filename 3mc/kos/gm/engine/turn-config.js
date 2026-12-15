// Relay for online rooms (players on mobile data need it to reach the GM).
// The link is your Cloudflare Worker (turn-worker.js), e.g. "https://kos-turn.YOURNAME.workers.dev".
// Left empty, rooms still work on the same network, but often not over mobile data.
window.KOS_TURN_URL = "";
