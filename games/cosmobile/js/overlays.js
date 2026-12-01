// Windows that open over the game (75% of the game window).
// v1: Windoze boots to a placeholder desktop; navigation and sheep game are placeholders.
// Each opener receives the panel element and a close() function.

import { createApps, APP_CSS } from './windoze_apps.js';
import { openNav } from './nav.js';
import { openShleep } from './shleep.js';

// preload Windoze sprites so the desktop appears complete
for (const f of ['logo','load_block','wallpaper','taskbar','start_button','desk_music','desk_spacenet','desk_files','icon_music','icon_spacenet','icon_files','power','folder','folder_system','file_mp3','warning','btn_play','btn_next','spacenet_logo']) { const i = new Image(); i.src = `assets/windoze/${f}.png`; }

export const OVERLAYS = {
  // Windoze. Every look has a sprite slot in assets/windoze/ (see README); until the
  // sprite exists, the CSS fallback behind it is shown.
  computer(outer, close, api) {
    // Windoze is laid out on a fixed 560px-wide screen and scaled to fit, so it looks the same on phone and PC
    const VW = 560, stage = document.createElement('div');
    stage.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden';
    const fit = () => { const w = outer.clientWidth, h = outer.clientHeight, k = w / VW; stage.style.width = VW + 'px'; stage.style.height = (h / k) + 'px'; stage.style.transform = `scale(${k})`; };
    const ro = new ResizeObserver(fit); ro.observe(outer);
    const panel = new Proxy(stage, { get: (t, p) => (p === '_cleanup' ? outer._cleanup : (typeof t[p] === 'function' ? t[p].bind(t) : t[p])),
      set: (t, p, v) => { if (p === '_cleanup') outer._cleanup = () => { ro.disconnect(); v(); }; else t[p] = v; return true; } });
    outer.appendChild(stage); fit();
    const W = 'assets/windoze/';
    const css = `
      .wz { position:absolute; inset:0; color:#fff; font-size:11px; }
      .wz-boot { background:#000; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:20px; }
      .wz-logo { width:52%; aspect-ratio:4.6/1; background:url(${W}logo.png) center/contain no-repeat; display:flex; align-items:center; justify-content:center; font-size:30px; color:#fff; text-shadow:3px 3px 0 #2a5ad0; }
      .wz-logo.has { color:transparent; text-shadow:none; }
      .wz-track { width:44%; height:20px; border:3px solid #8d97ab; border-radius:6px; padding:3px; position:relative; overflow:hidden; background:#05070d; }
      .wz-seg { position:absolute; top:2px; bottom:2px; width:14px; background:url(${W}load_block.png) center/contain no-repeat; }
      .wz-desk { background: url(${W}wallpaper.png) center/cover, linear-gradient(#3a2a6a 0%, #7a4a9a 45%, #f0a060 62%, #5aa040 63%, #3a7a2a 100%); }
      .wz-icons { position:absolute; left:10px; top:10px; display:grid; gap:12px; }
      .wz .wz-ico img { width:64px; display:block; image-rendering:auto; }
      .wz .wz-ico, .wz .wz-mlist button { width:80px; display:flex; flex-direction:column; align-items:center; gap:4px; background:none; border:none; box-shadow:none; padding:4px; color:#fff; text-shadow:1px 1px 0 #000; font-size:10px; border-radius:6px; }
      .wz .wz-ico:hover { background:rgba(80,140,255,.35); }
      .wz-ico i { width:40px; height:40px; display:block; image-rendering:pixelated; background-size:contain; background-repeat:no-repeat; background-position:center; }
      .wz-task { position:absolute; left:0; right:0; bottom:0; height:34px; display:flex; align-items:stretch;
        background:url(${W}taskbar.png) 0 0/100% 100% no-repeat, linear-gradient(#5b8bf0, #2a5ad0 40%, #1d44a8 85%, #13307a); border-top:2px solid #8db0ff; }
      .wz .wz-start, .wz .wz-start:hover { margin:0 0 0 2px; align-self:center; height:30px; aspect-ratio:3.3/1; border:none; border-radius:10px; padding:0; color:#fff; font-size:13px; text-shadow:1px 1px 0 #105010; box-shadow: inset 0 2px 0 #9be39b, inset 0 -3px 0 #145a14;
        background:url(${W}start_button.png) center/100% 100% no-repeat; }
      .wz .wz-start:active { transform:none; filter:brightness(.9); }
      .wz-clock { margin-left:auto; padding:0 12px; display:flex; align-items:center; background:linear-gradient(#3fa0f0,#1b6fd0); border-left:2px solid #0e3c8a; box-shadow: inset 1px 1px 0 #8fd0ff; }
      .wz-menu { position:absolute; left:0; bottom:34px; width:62%; max-width:300px; border:2px solid #0e2a6e; border-radius:10px 10px 0 0; overflow:hidden; box-shadow:4px 0 0 rgba(0,0,0,.4); }
      .wz-mhead { height:54px; display:flex; align-items:center; gap:10px; padding:0 10px; background:linear-gradient(#4f7fe8,#2a5ad0 50%,#1d44a8); border-bottom:2px solid #f08a2a; font-size:13px; text-shadow:1px 1px 0 #0a1e5a; }
      .wz-mhead canvas { width:44px; height:44px; background:#fff; border:2px solid #fff; border-radius:6px; box-shadow:0 0 0 2px #0e2a6e; }
      .wz-mbody { display:flex; gap:10px; padding:10px; background:#4aa3e6; min-height:170px; }
      .wz-mlist { flex:1.2; background:#fff; border-radius:4px; padding:6px; display:flex; flex-direction:column; gap:2px; box-shadow: inset 0 0 0 1px #9bb8d8; }
      .wz .wz-mlist button { width:auto; flex-direction:row; display:flex; align-items:center; gap:8px; background:none; border:none; box-shadow:none; color:#102040; padding:5px; border-radius:4px; font-size:10px; text-align:left; }
      .wz .wz-mlist button:hover { background:#2a5ad0; color:#fff; }
      .wz-mlist i { width:30px; height:26px; background-position:center; flex:none; background-size:contain; background-repeat:no-repeat; }
      .wz-mside { flex:1; display:flex; align-items:center; justify-content:center; }
      .wz .wz-off, .wz .wz-off:hover { width:64px; height:64px; padding:0; border-radius:10px; border:2px solid #4a0a0a; font-size:26px; color:#7a0a0a;
        background:url(${W}power.png) center/100% 100% no-repeat; box-shadow:none; image-rendering:pixelated; }
      .wz .wz-off:hover { filter:brightness(1.1); }
      .wz .wz-off.has, .wz-start.has { color:transparent; text-shadow:none; }
      ${APP_CSS}
      .wz-toast { position:absolute; left:50%; top:40%; transform:translateX(-50%); background:#ece9d8; color:#000; border:2px solid #0a246a; padding:10px; white-space:nowrap; }
    `;
    const icon = (n) => `background-image:url(${W}icon_${n.toLowerCase()}.png)`;
    const apps = ['MUSIC', 'SPACENET', 'FILES'];
    const has = (file, el) => { const im = new Image(); im.onload = () => el.classList.add('has'); im.src = W + file; };

    panel.innerHTML = `<style>${css}</style><div class="wz wz-boot"><div class="wz-logo"></div><div class="wz-track"><div class="wz-seg"></div><div class="wz-seg"></div><div class="wz-seg"></div></div></div>`;
    const segs = [...panel.querySelectorAll('.wz-seg')];
    let x = -20; const anim = setInterval(() => { x = x > 105 ? -20 : x + 3; segs.forEach((s, i) => (s.style.left = `calc(${x}% + ${i * 16}px)`)); }, 45);
    const t = setTimeout(() => { clearInterval(anim); desktop(); }, 2800);
    panel._cleanup = () => { clearInterval(anim); clearTimeout(t); };

    function desktop() {
      panel.innerHTML = `<style>${css}</style>
        <div class="wz wz-desk">
          <div class="wz-icons">${apps.map((n) => `<button class="wz-ico" data-app="${n}" title="${n}"><img src="${W}desk_${n.toLowerCase()}.png" alt="${n}"></button>`).join('')}</div>
          <div class="wz-menu" hidden>
            <div class="wz-mhead"><canvas width="88" height="88"></canvas><span class="wz-name"></span></div>
            <div class="wz-mbody">
              <div class="wz-mlist">${apps.map((n) => `<button data-app="${n}"><i style="${icon(n)}"></i>${n}</button>`).join('')}</div>
              <div class="wz-mside"><button class="wz-off" title="POWER OFF" aria-label="POWER OFF"></button></div>
            </div>
          </div>
          <div class="wz-task"><button class="wz-start" aria-label="START"></button><span class="wz-clock"></span></div>
        </div>`;
      const menu = panel.querySelector('.wz-menu');
      panel.querySelector('.wz-name').textContent = api.name;
      api.drawHead(panel.querySelector('.wz-mhead canvas'));
      panel.querySelector('.wz-start').onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
      panel.querySelector('.wz-desk').addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.hidden = true; });
      const desk = panel.querySelector('.wz-desk');
      const apps2 = createApps(desk, { W, api, shutdown: () => close() });
      panel.querySelectorAll('[data-app]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); menu.hidden = true; apps2.open(b.dataset.app); }));
      panel.querySelector('.wz-off').onclick = () => { apps2.stop(); panel.innerHTML = '<div class="wz" style="background:#000"></div>'; setTimeout(close, 700); };
      const clock = panel.querySelector('.wz-clock');
      const tick = () => { const d = new Date(); clock.textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
      tick(); const ci = setInterval(tick, 10000); panel._cleanup = () => { clearInterval(ci); apps2.stop(); };
    }
  },

  captain(panel) { openNav(panel); },

  bed(panel, close, api) { openShleep(panel, api); },
};

function placeholder(title, sub, note) {
  return `<div style="position:absolute;inset:0;background:#05061a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:10px">
    <div style="font-size:20px;color:#e2762a">${title}</div><div style="color:#e8e6ee">${sub}</div><div style="color:#ffd25a">${note}</div></div>`;
}

function toast(panel, msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  t.className = 'wz-toast';
  panel.appendChild(t); setTimeout(() => t.remove(), 1600);
}
