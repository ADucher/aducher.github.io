// Central settings. Change numbers here, not in the code.
export const CONFIG = {
  WORLD: 1024,              // the game is drawn in a 1024x1024 world, scaled to fit any screen
  MAX_PLAYERS: Number(new URLSearchParams(location.search).get('max')) || 9, // more than this = waiting list (?max=1 to test the line)
  NAME_MAX: 9,
  CHAT_MAX: 60,
  BUBBLE_MS: 6000,          // how long a chat bubble stays up
  SPEED: 300,               // walking speed, world units per second
  CHAR_SCALE: 0.576,          // character size in the world
  ANIM_FPS: 8,
  AFK_WARN_MS: 120000,      // 2 min idle -> warning (only if people are waiting)
  AFK_KICK_MS: 60000,       // then 1 min countdown
  // Online play goes through the database in js/cloud.js. Add ?offline to a link to play tabs-only, ?mock=1 to test.
  // Songs for the Windoze music player (same list as the main page of archibaldducher.com).
  // On archibaldducher.com the songs play from the site's /audio/ folder; elsewhere from assets/music/.
  TRACKS: [
    { title: 'Liberty in Exile', album: 'Protocol Karma Eternal', file: 'liberty-in-exile', cover: 'pke', time: '2:08' },
    { title: 'Peace Hug', album: 'Protocol Karma Eternal', file: 'peace-hug', cover: 'pke', time: '3:06' },
    { title: 'Break The Codes', album: "The 3rd Man's Conspiracy", file: 'break-the-codes', cover: 'the3rd', time: '2:38' },
    { title: 'Red', album: 'Continue', file: 'red', cover: 'continue', time: '3:23' },
    { title: 'The Bridge', album: 'Awaken Death Requiem', file: 'the-bridge', cover: 'adr', time: '3:29' },
    { title: 'Above The Mountains', album: 'Broken Mind Symphony', file: 'above-the-mountains', cover: 'bms', time: '1:50' },
    { title: 'Temple Of Vengeance', album: 'Unbound Shadows', file: 'temple-of-vengeance', cover: 'unbound', time: '3:52' },
  ],
  STORAGE_KEY: 'cosmobile.profile.v1',
};

export const LOOKS = {
  bodies: [
    { id: 'm', label: 'GUY' },
    { id: 'f', label: 'GIRL' },
    { id: 'tv', label: 'BOT' },
  ],
  skins: ['#f6c39c', '#d99a6c', '#7e4e34'],     // light, medium, dark
  hulls: ['#c4cad4', '#5c616c', '#22242c'],     // pale grey, dark grey, black
  hairs: ['#f0d060', '#e0602e', '#3a2a1e', null], // blond, red, near-black, no hair
  faces: ['BARS', 'SMILE', 'EYE', 'OFF'],       // bot screens
};

const ON_SITE = /archibaldducher\.com$/.test(location.hostname);
for (const t of CONFIG.TRACKS) t.src = (ON_SITE ? '/audio/' : 'assets/music/') + t.file + '.mp3';
