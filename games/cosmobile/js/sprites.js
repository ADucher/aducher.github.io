// Layered character sprites.
// Humans = body layer (per skin tone) + hair layer (per hair colour).
// TV robots = one layer per hull colour + screen face.
// Every atlas is one row of cells in the same order (see sprites.json "frames").
let META = null;
const cache = new Map();

export async function loadSpriteMeta() {
  META = await (await fetch('assets/sprites/sprites.json')).json();
  META.index = Object.fromEntries(META.frames.map((f, i) => [f, i]));
  return META;
}

function img(name) {
  if (!cache.has(name)) {
    const im = new Image();
    im.src = `assets/sprites/${name}.webp`;
    cache.set(name, im);
  }
  return cache.get(name);
}

export function layersFor(look) {
  if (look.body === 'tv') return [img(`tv_${look.skin}${look.hair}`)];
  const layers = [img(`body_${look.body}${look.skin}`)];
  if (look.hair < 3) layers.push(img(`hair_${look.body}${look.hair}`));   // 3 = no hair
  return layers;
}

export function preload(look) { layersFor(look); }

// frame: 'd0'..'d3' (down), 'u0'..'u3' (up), 'l0'..'l3' (left), 'sitback', 'sitside'
// flip: mirror horizontally (right-facing walk, or a seat facing left)
export function drawCharacter(ctx, look, frame, x, y, scale, flip = false) {
  if (!META) return;
  const i = META.index[frame] ?? 1;
  const { cellW, cellH, anchorX, anchorY } = META;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -scale : scale, scale);
  for (const im of layersFor(look)) {
    if (im.complete && im.naturalWidth) ctx.drawImage(im, i * cellW, 0, cellW, cellH, -anchorX, -anchorY, cellW, cellH);
  }
  ctx.restore();
}

export function spriteHeight() { return META ? META.anchorY : 200; }

// Pick the right frame from movement direction + animation time.
export function frameFor(dir, moving, t, fps) {
  const n = moving ? Math.floor(t * fps) % 4 : 1;
  if (dir === 'up') return { frame: 'u' + n, flip: false };
  if (dir === 'left') return { frame: 'l' + n, flip: false };
  if (dir === 'right') return { frame: 'l' + n, flip: true };
  return { frame: 'd' + n, flip: false };
}
