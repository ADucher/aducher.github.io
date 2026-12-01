// Windoze apps: MUSIC player, SPACENET message board, FILES manager.
// Each app opens as a small draggable window on the Windoze desktop.
import { CONFIG } from './config.js';
import { cleanPost } from './moderation.js';
import { connectCloud } from './cloud.js';

export const APP_CSS = `
  .wz-win { position:absolute; display:flex; flex-direction:column; background:#ece9e2; color:#102040; border:3px solid #000; border-radius:10px 10px 6px 6px; overflow:hidden; box-shadow:4px 4px 0 rgba(0,0,0,.45); font-size:11px; }
  .wz-wbar { height:28px; flex:none; display:flex; align-items:center; gap:6px; padding:0 4px 0 8px; color:#fff; text-shadow:1px 1px 0 #0a1e5a; cursor:grab; touch-action:none; user-select:none;
    background:linear-gradient(#6f9cf4,#2f62d8 45%,#1d44a8 85%,#13307a); box-shadow:inset 0 2px 0 #a9c6ff, inset 0 -2px 0 #0e2a6e; border-bottom:2px solid #000; }
  .wz-wbar img { width:20px; height:20px; object-fit:contain; }
  .wz-wbar span { flex:1; font-size:12px; }
  .wz .wz-wx, .wz .wz-wx:hover { width:22px; height:20px; padding:0; margin:0; border:2px solid #000; border-radius:5px; color:#fff; font-size:11px; line-height:1; text-shadow:1px 1px 0 #600;
    background:linear-gradient(#ff8a7a,#e0302a 55%,#a81a14); box-shadow:inset 0 1px 0 #ffc0b0, 0 2px 0 #000; }
  .wz-wbody { flex:1; position:relative; overflow:auto; }
  /* music: iTunez */
  .wz-it { display:flex; flex-direction:column; height:100%; background:#e9e9ee; }
  .wz-itop { display:flex; align-items:center; gap:10px; padding:8px 10px; background:linear-gradient(#f4f4f7,#c9cad2); border-bottom:2px solid #000; }
  .wz-itbtns { display:flex; gap:4px; }
  /* white glossy transport buttons with black icons */
  .wz .wz-itbtns button, .wz .wz-itbtns button:hover { position:relative; width:34px; height:32px; padding:0; margin:0; border:3px solid #000; border-radius:8px;
    background:linear-gradient(#ffffff,#eef0f4 45%,#c9ccd6); box-shadow:inset 0 2px 0 #fff, inset 0 -3px 0 #a9adba, 0 2px 0 #000; }
  .wz .wz-itbtns button:active { transform:translateY(2px); box-shadow:inset 0 1px 0 #fff, 0 0 0 #000; }
  .wz-itbtns i { position:absolute; top:50%; transform:translateY(-50%); width:0; height:0; border-style:solid; border-color:transparent; }
  /* play: one triangle */
  .wz-itbtns .pl i:first-child { left:11px; border-width:7px 0 7px 11px; border-left-color:#111; } .wz-itbtns .pl i:last-child { display:none; }
  /* pause: two bars */
  .wz-itbtns .pl.pause i { border:0; width:5px; height:14px; background:#111; display:block; }
  .wz-itbtns .pl.pause i:first-child { left:8px; } .wz-itbtns .pl.pause i:last-child { left:17px; }
  /* next / previous: two triangles */
  .wz-itbtns .nx i { border-width:6px 0 6px 8px; border-left-color:#111; } .wz-itbtns .nx i:first-child { left:6px; } .wz-itbtns .nx i:last-child { left:14px; }
  .wz-itbtns .pv i { border-width:6px 8px 6px 0; border-right-color:#111; } .wz-itbtns .pv i:first-child { left:6px; } .wz-itbtns .pv i:last-child { left:14px; }
  .wz-lcd { flex:1; min-width:0; text-align:center; padding:5px 10px; border:2px solid #000; border-radius:10px; background:linear-gradient(#f3f6df,#d8ddb9); box-shadow:inset 0 2px 3px rgba(0,0,0,.25); color:#2b2f1c; }
  .wz-lcd .t { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:12px; }
  .wz-lcd .a { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:9px; color:#6a6d55; margin:2px 0 4px; }
  .wz-lcd .row { display:flex; align-items:center; gap:6px; font-size:9px; }
  .wz-bar2 { flex:1; height:7px; border:1px solid #2b2f1c; border-radius:4px; background:#fff; overflow:hidden; cursor:pointer; }
  .wz-bar2 i { display:block; height:100%; width:0; background:#2b2f1c; }
  .wz-itmain { flex:1; display:flex; min-height:0; }
  .wz-itside { width:132px; flex:none; padding:10px; background:linear-gradient(#dfe3ec,#c7ccd8); border-right:2px solid #000; display:flex; flex-direction:column; gap:6px; font-size:9px; color:#3a4058; }
  .wz-itside img { width:110px; height:110px; object-fit:cover; border:2px solid #000; background:#20263a; image-rendering:auto; }
  .wz-itside b { font-weight:normal; color:#102040; font-size:10px; }
  .wz-itlist { flex:1; overflow:auto; background:#fff; }
  .wz-itlist table { width:100%; border-collapse:collapse; font-size:10px; }
  .wz-itlist th { position:sticky; top:0; text-align:left; padding:5px 6px; background:linear-gradient(#fafafa,#d6d8df); border-bottom:2px solid #000; font-weight:normal; color:#3a4058; }
  .wz-itlist td { padding:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:150px; cursor:pointer; }
  .wz-itlist tr:nth-child(even) td { background:#edf3fe; }
  .wz-itlist tr:hover td { background:#cfe0ff; }
  .wz-itlist tr.on td { background:#3875d7; color:#fff; }
  .wz-itlist td.n { width:18px; color:#9aa0b0; text-align:right; } .wz-itlist tr.on td.n { color:#fff; }
  /* spacenet */
  .wz-sn { display:flex; flex-direction:column; height:100%; }
  .wz-url { display:flex; align-items:center; gap:6px; padding:5px 6px; background:#d8d4c8; border-bottom:2px solid #9a968a; }
  .wz-url b { flex:1; background:#fff; border:2px solid #7a766a; padding:3px 6px; font-weight:normal; color:#333; }
  .wz-snhead { display:flex; align-items:center; gap:8px; padding:6px 10px; background:linear-gradient(#2a1a4a,#3b2466); color:#fff; }
  .wz-snhead img { height:40px; }
  .wz-posts { flex:1; overflow:auto; padding:8px; display:flex; flex-direction:column; gap:6px; background:#f4f1ff; }
  .wz-post { background:#fff; border:2px solid #000; border-radius:6px; padding:6px 8px; box-shadow:2px 2px 0 #b9a8e6; overflow-wrap:anywhere; }
  .wz-post b { color:#6b3fb8; font-weight:normal; } .wz-post small { float:right; color:#999; }
  .wz-empty { color:#888; text-align:center; padding:20px; }
  .wz-form { display:flex; gap:6px; padding:6px; background:#d8d4c8; border-top:2px solid #9a968a; }
  .wz-form input:disabled { background:#e4e0d4; color:#888; }
  .wz-form input { flex:1; min-width:0; border:2px solid #000; border-radius:5px; padding:5px; font-family:inherit; font-size:11px; text-transform:uppercase; color:#102040; background:#fff; }
  .wz .wz-form button, .wz .wz-form button:hover { margin:0; padding:4px 10px; border:2px solid #000; border-radius:6px; color:#fff; font-size:11px; text-shadow:1px 1px 0 #105010;
    background:linear-gradient(#5cd65c,#2fa52f 50%,#1d7f1d); box-shadow:inset 0 1px 0 #b0f0b0, 0 2px 0 #000; }
  /* files */
  .wz-fm { display:flex; flex-direction:column; height:100%; background:#fff; }
  .wz-path { padding:5px 8px; background:#d8d4c8; border-bottom:2px solid #9a968a; display:flex; gap:8px; align-items:center; }
  .wz .wz-path button, .wz .wz-path button:hover { margin:0; padding:2px 8px; border:2px solid #000; border-radius:5px; background:linear-gradient(#fff,#cfcabd); color:#102040; box-shadow:0 2px 0 #000; font-size:10px; }
  .wz-grid { flex:1; min-height:0; overflow:auto; background:#fff; display:flex; flex-wrap:wrap; align-content:flex-start; gap:10px; padding:12px; position:relative; }
  .wz .wz-item, .wz .wz-item:hover { width:84px; display:flex; flex-direction:column; align-items:center; gap:4px; background:none; border:2px solid transparent; box-shadow:none; color:#102040; padding:4px; margin:0; border-radius:6px; font-size:10px; text-align:center; overflow-wrap:anywhere; }
  .wz .wz-item:hover { background:#dbe7ff; border-color:#7aa2ff; }
  .wz-item img { width:52px; height:44px; object-fit:contain; }
  .wz-drop { position:absolute; z-index:5; background:#fff; border:2px solid #000; border-radius:6px; box-shadow:3px 3px 0 rgba(0,0,0,.4); overflow:hidden; }
  .wz .wz-drop button, .wz .wz-drop button:hover { display:block; width:100%; margin:0; padding:7px 16px; border:none; border-radius:0; box-shadow:none; background:#fff; color:#102040; text-align:left; font-size:11px; }
  .wz .wz-drop button:hover { background:#2a5ad0; color:#fff; }
  /* dialog + bsod */
  .wz-dlg { position:absolute; z-index:50; left:50%; top:42%; transform:translate(-50%,-50%); width:300px; }
  .wz-dlg .wz-wbody { padding:14px; display:flex; gap:12px; align-items:center; }
  .wz-dlg img { width:48px; }
  .wz-dlg .ok { display:flex; justify-content:center; padding:0 0 12px; }
  .wz-bsod { position:absolute; inset:0; z-index:99; background:#1030b0; color:#fff; padding:40px 34px; font-size:13px; line-height:1.8; }
  .wz-bsod h2 { display:inline-block; background:#c8c8c8; color:#1030b0; padding:0 8px; font-size:14px; font-weight:normal; margin:0 0 16px; }
`;

const fmtTime = (s) => (isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createApps(desk, ctx) {
  const { W, api, shutdown } = ctx;
  const wins = {};
  let z = 10;
  const audio = new Audio(); let track = 0;

  function scale() { return desk.getBoundingClientRect().width / desk.offsetWidth || 1; }

  function win(id, title, icon, w, h, x, y) {
    if (wins[id]) { wins[id].style.zIndex = ++z; return wins[id]; }
    const el = document.createElement('div');
    el.className = 'wz-win'; Object.assign(el.style, { width: w + 'px', height: h + 'px', left: x + 'px', top: y + 'px', zIndex: ++z });
    el.innerHTML = `<div class="wz-wbar"><img src="${W}${icon}" alt=""><span>${title}</span><button class="wz-wx" aria-label="Close">X</button></div><div class="wz-wbody"></div>`;
    desk.appendChild(el); wins[id] = el;
    el.addEventListener('pointerdown', () => (el.style.zIndex = ++z));
    el.querySelector('.wz-wx').onclick = (e) => { e.stopPropagation(); el.remove(); delete wins[id]; if (id === 'music') audio.pause(); if (id === 'spacenet') bc && bc.close(); };
    const bar = el.querySelector('.wz-wbar'); let d = null;
    bar.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const k = scale(); d = { x: e.clientX / k - el.offsetLeft, y: e.clientY / k - el.offsetTop }; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointermove', (e) => {
      if (!d) return; const k = scale();
      el.style.left = Math.max(-w + 60, Math.min(desk.offsetWidth - 60, e.clientX / k - d.x)) + 'px';
      el.style.top = Math.max(0, Math.min(desk.offsetHeight - 64, e.clientY / k - d.y)) + 'px';
    });
    bar.addEventListener('pointerup', () => (d = null));
    return el;
  }

  function dialog(title, msg, icon = 'warning.png') {
    const el = document.createElement('div'); el.className = 'wz-win wz-dlg'; el.style.zIndex = ++z + 20;
    el.innerHTML = `<div class="wz-wbar"><span>${title}</span><button class="wz-wx">X</button></div><div class="wz-wbody"><img src="${W}${icon}" alt=""><div>${msg}</div></div><div class="ok wz-form" style="background:none;border:none"><button>OK</button></div>`;
    desk.appendChild(el);
    el.querySelectorAll('button').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); el.remove(); }));
  }

  // ---------- MUSIC (iTunes-style player) ----------
  function music(start) {
    const el = win('music', 'MUSIC', 'icon_music.png', 450, 320, 50, 20), body = el.querySelector('.wz-wbody');
    const T = CONFIG.TRACKS;
    if (!body.firstChild) {
      body.innerHTML = `<div class="wz-it">
        <div class="wz-itop"><div class="wz-itbtns"><button class="pv" aria-label="Previous"><i></i><i></i></button><button class="pl" aria-label="Play"><i></i><i></i></button><button class="nx" aria-label="Next"><i></i><i></i></button></div>
          <div class="wz-lcd"><div class="t">MUSIC</div><div class="a">PICK A SONG</div><div class="row"><span class="c">0:00</span><div class="wz-bar2"><i></i></div><span class="d">0:00</span></div></div></div>
        <div class="wz-itmain"><div class="wz-itside"><img alt=""><b class="al"></b><span class="yr"></span></div>
          <div class="wz-itlist"><table><thead><tr><th></th><th>NAME</th><th>TIME</th><th>ALBUM</th></tr></thead><tbody>
          ${T.map((t, i) => `<tr data-i="${i}"><td class="n">${i + 1}</td><td>${esc(t.title.toUpperCase())}</td><td>${t.time}</td><td>${esc(t.album.toUpperCase())}</td></tr>`).join('')}
          </tbody></table></div></div></div>`;
      const q = (s) => body.querySelector(s), pl = q('.pl');
      const setBtn = () => { pl.className = 'pl' + (audio.paused ? '' : ' pause'); };
      body._load = (i, go) => {
        if (!T.length) return; track = (i + T.length) % T.length; const t = T[track];
        audio.src = t.src; q('.t').textContent = t.title.toUpperCase(); q('.a').textContent = 'ARCHIBALD DUCHER - ' + t.album.toUpperCase();
        q('.wz-itside img').src = `assets/covers/${t.cover}.jpg`; q('.al').textContent = t.album.toUpperCase(); q('.yr').textContent = 'ARCHIBALD DUCHER';
        body.querySelectorAll('tbody tr').forEach((r) => r.classList.toggle('on', +r.dataset.i === track));
        if (go) audio.play().catch(() => { q('.a').textContent = "CAN'T PLAY THIS SONG HERE"; });
      };
      pl.onclick = () => { if (!audio.src) return body._load(track, true); audio.paused ? audio.play().catch(() => {}) : audio.pause(); };
      q('.nx').onclick = () => body._load(track + 1, true);
      q('.pv').onclick = () => (audio.currentTime > 3 ? (audio.currentTime = 0) : body._load(track - 1, true));
      body.querySelectorAll('tbody tr').forEach((r) => (r.onclick = () => body._load(+r.dataset.i, true)));
      q('.wz-bar2').onclick = (e) => { if (audio.duration) { const r = e.currentTarget.getBoundingClientRect(); audio.currentTime = (e.clientX - r.left) / r.width * audio.duration; } };
      audio.onplay = audio.onpause = setBtn; audio.onended = () => body._load(track + 1, true);
      audio.ontimeupdate = () => { q('.c').textContent = fmtTime(audio.currentTime); q('.d').textContent = '-' + fmtTime(audio.duration - audio.currentTime); q('.wz-bar2 i').style.width = (audio.currentTime / audio.duration * 100 || 0) + '%'; };
      setBtn(); body._load(track, false);
    }
    if (start != null) body._load(start, true);
  }

  // ---------- SPACENET (message board, last 12 posts) ----------
  const SN_KEY = 'cosmobile.spacenet.v3';   // bump the number to wipe all posts
  try { ['cosmobile.spacenet.v1', 'cosmobile.spacenet.v2', 'cosmobile.spacenet.lastpost'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
  // Online: everyone shares the board (cosmo/spacenet in the database). Offline: this browser only.
  let bc = null, cloud = null, posts = null, onPosts = null;
  const readPosts = () => posts || (() => { try { return JSON.parse(localStorage.getItem(SN_KEY)) || []; } catch (e) { return []; } })();
  const savePosts = (p) => { try { localStorage.setItem(SN_KEY, JSON.stringify(p.slice(-12))); } catch (e) { /* ignore */ } };
  connectCloud().then((db) => {
    cloud = db;
    if (db) db.last('cosmo/spacenet', 12, (v) => { posts = Object.values(v || {}).filter((x) => x && x.text); if (onPosts) onPosts(); });
  });
  function spacenet() {
    const el = win('spacenet', 'SPACENET EXPLORER', 'icon_spacenet.png', 380, 330, 100, 12), body = el.querySelector('.wz-wbody');
    if (body.firstChild) return;
    body.innerHTML = `<div class="wz-sn"><div class="wz-url">ADDRESS <b>space://spacenet.cosmo/board</b></div>
      <div class="wz-snhead"><img src="${W}spacenet_logo.png" alt="SpaceNet"><span>CREW BOARD</span></div>
      <div class="wz-posts"></div>
      <form class="wz-form"><input maxlength="80" placeholder="WRITE A POST..."><button>POST</button></form></div>`;
    const list = body.querySelector('.wz-posts');
    const render = () => {
      const p = readPosts();
      list.innerHTML = p.length ? p.slice().reverse().map((x) => `<div class="wz-post"><small>${esc(new Date(x.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</small><b>${esc(x.name)}</b><br>${esc(x.text)}</div>`).join('') : '<div class="wz-empty">NO POSTS YET. BE THE FIRST!</div>';
    };
    onPosts = render;
    try { bc = new BroadcastChannel('cosmobile-spacenet'); bc.onmessage = render; } catch (e) { bc = null; }
    // one post per hour per device
    const LIMIT_KEY = 'cosmobile.spacenet.lastpost3', HOUR = 3600000;
    const lastPost = () => { try { return +localStorage.getItem(LIMIT_KEY) || 0; } catch (e) { return 0; } };
    const inp = body.querySelector('input'), btn = body.querySelector('.wz-form button');
    const lock = () => {
      const left = HOUR - (Date.now() - lastPost());
      const locked = left > 0; inp.disabled = btn.disabled = locked;
      inp.placeholder = locked ? `NEXT POST IN ${Math.ceil(left / 60000)} MIN` : 'WRITE A POST...';
      btn.style.opacity = locked ? 0.5 : 1;
    };
    lock(); const li = setInterval(lock, 15000);
    const wx = el.querySelector('.wz-wx'), oldX = wx.onclick; wx.onclick = (e) => { clearInterval(li); oldX(e); };
    body.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); if (Date.now() - lastPost() < HOUR) return lock();
      const text = cleanPost(inp.value.trim().toUpperCase());
      if (!text) return;
      if (cloud) cloud.push('cosmo/spacenet', { name: api.name, text, at: cloud.STAMP });
      else { const p = readPosts(); p.push({ name: api.name, text, at: Date.now() }); savePosts(p); }
      inp.value = ''; render();
      try { localStorage.setItem(LIMIT_KEY, String(Date.now())); } catch (err) { /* ignore */ }
      lock(); if (bc) bc.postMessage(1);
    };
    render();
  }

  // ---------- FILES ----------
  const FOLDERS = { MUSIC: 'folder.png', DOCUMENTS: 'folder.png', SYSTEM34: 'folder_system.png' };
  function files(path = '') {
    const el = win('files', 'FILES', 'icon_files.png', 360, 250, 150, 70), body = el.querySelector('.wz-wbody');
    const items = path === '' ? Object.keys(FOLDERS).map((n) => ({ n, img: FOLDERS[n], kind: 'folder' }))
      : path === 'MUSIC' ? CONFIG.TRACKS.map((t, i) => ({ n: t.file.toUpperCase() + '.MP3', img: 'file_mp3.png', kind: 'song', i })) : [];
    body.innerHTML = `<div class="wz-fm"><div class="wz-path">${path ? '<button class="up">&lt; BACK</button>' : ''}<span>C:\\${path}</span></div>
      <div class="wz-grid">${items.length ? items.map((it, k) => `<button class="wz-item" data-k="${k}"><img src="${W}${it.img}" alt="">${esc(it.n)}</button>`).join('') : '<div class="wz-empty" style="width:100%">THIS FOLDER IS EMPTY</div>'}</div></div>`;
    if (path) body.querySelector('.up').onclick = () => files('');
    const grid = body.querySelector('.wz-grid');
    grid.querySelectorAll('.wz-item').forEach((b) => (b.onclick = (e) => {
      e.stopPropagation(); grid.querySelector('.wz-drop')?.remove();
      const it = items[+b.dataset.k], dd = document.createElement('div'); dd.className = 'wz-drop';
      dd.style.left = b.offsetLeft + 30 + 'px'; dd.style.top = b.offsetTop + 40 + 'px';
      dd.innerHTML = '<button class="o">OPEN</button><button class="d">DELETE</button>'; grid.appendChild(dd);
      dd.querySelector('.o').onclick = (ev) => {
        ev.stopPropagation(); dd.remove();
        if (it.kind === 'song') return music(it.i);
        if (it.n === 'SYSTEM34') return dialog('ACCESS DENIED', "YOU DON'T HAVE PERMISSION TO OPEN THIS FOLDER.");
        files(it.n);
      };
      dd.querySelector('.d').onclick = (ev) => {
        ev.stopPropagation(); dd.remove();
        if (it.n === 'SYSTEM34') return bsod();
        dialog('ACCESS DENIED', "YOU DON'T HAVE PERMISSION TO DELETE THIS.");
      };
    }));
    grid.addEventListener('click', () => grid.querySelector('.wz-drop')?.remove());
  }

  function bsod() {
    audio.pause();
    const el = document.createElement('div'); el.className = 'wz-bsod';
    el.innerHTML = `<h2>WINDOZE</h2><p>A FATAL EXCEPTION HAS OCCURRED. YOU DELETED THE SYSTEM FOLDER.</p><p>* WHY WOULD YOU DO THAT</p><p>PLEASE WAIT...</p>`;
    desk.appendChild(el); setTimeout(shutdown, 3200);
  }

  return { open(name) { ({ MUSIC: music, SPACENET: spacenet, FILES: files }[name])(); }, stop() { audio.pause(); audio.src = ''; if (bc) bc.close(); } };
}
