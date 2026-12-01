// Moving stars inside each window. The window glass shape is a mask image (rooms.json "windows").
// Modes:
//   warpx     stars fly out to the left and right from the middle (cockpit, looking forward)
//   warpdown  stars stream from the top and spread downward (hub floor window draws the NAV view over it)
//   dir       stars drift in one direction, dir = [x, y] (side windows)
// speed: multiplied by the ship speed (navigation will change it in v2).
const COLORS = ['#ffffff', '#ffffff', '#cfd8ff', '#a8c0ff', '#ffe2b0'];

export function makeField(win) {
  const n = Math.max(40, Math.min(320, Math.round((win.w * win.h) / 320)));
  win.size = /hub_floor|bunks/.test(win.src) ? 2 : 1;      // bigger stars in the hub floor and bunks windows
  win.speed = win.mode === 'dir' ? 2.6 : 1;                // side windows (bunks, cafeteria) go faster
  const stars = Array.from({ length: n }, () => spawn(win, {}, true));
  const off = document.createElement('canvas');
  off.width = Math.ceil(win.w); off.height = Math.ceil(win.h);
  return { win, stars, off, octx: off.getContext('2d') };
}

function spawn(win, s, anywhere) {
  const { w, h } = win;
  s.z = 0.35 + Math.random() * 0.65;
  s.c = COLORS[(Math.random() * COLORS.length) | 0];
  if (win.mode === 'warpx') {
    s.x = anywhere ? Math.random() * w : w / 2 + (Math.random() - 0.5) * w * 0.12;
    s.y = Math.random() * h;
  } else if (win.mode === 'warpdown') {
    s.x = w / 2 + (Math.random() - 0.5) * w * (anywhere ? 1 : 0.35);
    s.y = anywhere ? Math.random() * h : Math.random() * h * 0.08;
  } else {
    const [dx, dy] = win.dir;
    if (anywhere) { s.x = Math.random() * w; s.y = Math.random() * h; }
    else if (Math.abs(dx) * h > Math.abs(dy) * w * Math.random()) { s.x = dx > 0 ? -4 : w + 4; s.y = Math.random() * h; }
    else { s.y = dy > 0 ? -4 : h + 4; s.x = Math.random() * w; }
  }
  s.px = s.x; s.py = s.y;
  return s;
}

export function drawField(ctx, f, mask, dt, speed, extra) {
  const { win, stars, off, octx } = f, { w, h } = win;
  octx.globalCompositeOperation = 'source-over';
  octx.fillStyle = '#05030b'; octx.fillRect(0, 0, off.width, off.height);   // plain deep space, no painted background
  for (const s of stars) {
    s.px = s.x; s.py = s.y;
    let vx, vy;
    if (win.mode === 'warpx') {
      const d = s.x - w / 2; vx = Math.sign(d || 1) * (8 + Math.abs(d) * 1.6) * s.z; vy = 0;
    } else if (win.mode === 'warpdown') {
      vy = (10 + s.y * 1.3) * s.z; vx = (s.x - w / 2) * 0.9 * s.z;
    } else {
      const [dx, dy] = win.dir, l = Math.hypot(dx, dy); vx = (dx / l) * 45 * s.z; vy = (dy / l) * 45 * s.z;
    }
    s.x += vx * dt * speed * win.speed; s.y += vy * dt * speed * win.speed;
    if (s.x < -8 || s.y < -8 || s.x > w + 8 || s.y > h + 8) { spawn(win, s, false); continue; }
    octx.strokeStyle = s.c; octx.globalAlpha = 0.45 + s.z * 0.55;
    octx.lineWidth = (s.z > 0.75 ? 2.5 : 1.6) * win.size;
    const tail = win.mode === 'dir' ? 2.5 : 4;
    octx.beginPath(); octx.moveTo(s.x - (s.x - s.px) * tail - 0.6, s.y - (s.y - s.py) * tail); octx.lineTo(s.x + 0.6, s.y); octx.stroke();
  }
  octx.globalAlpha = 1;
  if (extra) extra(octx, w, h);
  if (mask && mask.complete && mask.naturalWidth) {
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(mask, 0, 0, off.width, off.height);
  }
  ctx.drawImage(off, win.x, win.y, win.w, win.h);
}
