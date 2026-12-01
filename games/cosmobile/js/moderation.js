// Name filter: blocks slurs (racist, homophobic, transphobic) in player names,
// because names show up on scoreboards and Starboard posts.
// Chat text is NOT filtered. SpaceNet posts get the swear filter below (cleanPost).
// Add or remove stems in BLOCKED_STEMS as needed.

const LEET = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g', '6': 'g', '2': 'z' };

const BLOCKED_STEMS = [
  'nigg', 'nigga', 'niga', 'nigr', 'negro',
  'fag', 'fagg', 'faggot',
  'tranny', 'trannie',
  'kike', 'chink', 'spic', 'wetback', 'beaner', 'gook', 'raghead', 'towelhead',
  'dyke', 'retard',
  'hitler', 'nazi', 'kkk',
];

export function normalize(name) {
  let s = name.toLowerCase();
  s = s.replace(/[0-9!|@$]/g, (c) => LEET[c] || c);
  s = s.replace(/[^a-z]/g, '');          // drop spaces, dots, underscores...
  s = s.replace(/(.)\1+/g, '$1');         // "niiigg" -> "nig"
  return s;
}

export function isNameAllowed(name) {
  const raw = name.toLowerCase().replace(/[^a-z0-9!|@$]/g, '');
  const n = normalize(name);
  const collapsedStems = BLOCKED_STEMS.map((w) => w.replace(/(.)\1+/g, '$1'));
  return !collapsedStems.some((w) => n.includes(w)) && !BLOCKED_STEMS.some((w) => raw.includes(w));
}

export function cleanName(name) {
  return name.toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 9);
}

// SpaceNet posts: swear words become ****, like a real social site.
const SWEARS = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'motherfucker', 'crap', 'piss', 'tabarnak', 'tabarnac', 'calisse', 'caliss', 'osti', 'esti', 'crisse', 'ciboire', 'putain', 'merde', 'connard', 'salope'];
export function cleanPost(text) {
  let out = text;
  for (const w of [...SWEARS, ...BLOCKED_STEMS]) {
    const cls = { i: '[i1!|]', s: '[s5$]', o: '[o0]', a: '[a4@]', e: '[e3]', t: '[t7]', l: '[l1|]' };
    const re = new RegExp(w.split('').map((c) => (cls[c] || c) + '+').join('[^a-z0-9]*'), 'gi');
    out = out.replace(re, (m) => '*'.repeat(m.length));
  }
  return out;
}
