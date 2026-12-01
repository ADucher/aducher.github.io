/* =========================================================
   MINI 3MC — shared data (used by the game AND the map editor)
   Tiles, sprites, enemies, items, and every map.
   Maps made in editor.html use exactly this format.
   ========================================================= */
window.M3 = {};

/* ---------- palette: black & white, with a little gray ---------- */
M3.PAL = { k:'#000000', w:'#fcfcfc', d:'#7c7c7c', l:'#bcbcbc' };
M3.DOT = { player:'#fcfcfc', enemy:'#f83800', friendly:'#3c7cfc', neutral:'#9c9c9c' };

/* ---------- tiles (8x8). '.' in art = the base colour ----------
   block: can't walk on it.  speck: random dots for variety.  anim: frames */
M3.TILES = {
  '.': { name:'Grass', base:'w', speck:[['d',2],['k',1]] },
  ',': { name:'Ash', base:'w', speck:[['d',5],['k',2]] },
  '=': { name:'Road', base:'w', speck:[['d',2]], road:true },
  'T': { name:'Forest', base:'w', art:['..k.....','.kkk....','kkkkk...','..k..k..','....kkk.','...kkkkk','.....k..','........'] },
  '^': { name:'Mountain', base:'w', block:true, art:['........','...k....','..kwk...','..kwdk..','.kwwddk.','.kwdddk.','kwwddddk','kkkkkkkk'] },
  '~': { name:'Water', base:'k', block:true, keep:true, anim:[
          ['........','.ww..ww.','........','...ww..w','........','ww..ww..','........','..ww..ww'],
          ['........','..ww..ww','........','w..ww...','........','.ww..ww.','........','ww..ww..'] ] },
  'b': { name:'Bridge', base:'w', art:['kkkkkkkk','wwwwwwww','wwkwwwkw','wwkwwwkw','wwkwwwkw','wwkwwwkw','wwwwwwww','kkkkkkkk'] },
  'R': { name:'Ruins', base:'w', art:['k.......','k...k...','k.k.k...','kkk.k.k.','kdkkkkk.','kkdk.kkk','.d......','........'] },
  'K': { name:'Keep', base:'w', art:['k.k..k.k','kkk..kkk','kwk..kwk','kkkkkkkk','kkkwwkkk','kkkwwkkk','kkkwwkkk','........'] },
  'H': { name:'Village', base:'w', art:['........','..k.....','.kkk.k..','kkkkkkk.','.kwk.kkk','.kwk.kwk','.kkk.kkk','........'] },
  'M': { name:'Cave', base:'w', art:['...k....','..kwk...','.kwddk..','.kwkkdk.','kwkkkkdk','kwkkkkdk','kwkkkkdk','kkkkkkkk'] },
  'h': { name:'Shack', base:'w', block:true, art:['........','...kk...','..kddk..','.kddddk.','..kwwk..','..kwkk..','..kwkk..','........'] },
  '*': { name:'Shrine', base:'w', block:true, art:['...kk...','..kddk..','...kk...','...kk...','...kk...','..kkkk..','.kkkkkk.','........'] },
  '#': { name:'Stone wall', base:'k', block:true, art:['dddddddd','kkkdkkkk','kkkdkkkk','dddddddd','kdkkkkdk','kdkkkkdk','dddddddd','kkkkkkkk'] },
  '_': { name:'Stone floor', base:'w', speck:[['d',2]] },
  '+': { name:'Door', base:'w', art:['kkkkkkkk','kddddddk','kdkddkdk','kdkddkdk','kdkddkwk','kdkddkdk','kdkddkdk','kddddddk'] },
  'X': { name:'Bars', base:'w', block:true, art:['kkkkkkkk','kwwkwwkw','kwwkwwkw','kwwkwwkw','kwwkwwkw','kwwkwwkw','kwwkwwkw','kkkkkkkk'] },
  'E': { name:'Stairs', base:'w', art:['kkkkkkkk','kddddddk','kdkkkkdk','kdkwwkdk','kdkwwkdk','kdkkkkdk','kddddddk','kkkkkkkk'] },
  'p': { name:'Pillar', base:'w', block:true, art:['..kkkk..','.kddddk.','..kwwk..','..kwwk..','..kwwk..','..kwwk..','.kddddk.','..kkkk..'] },
  't': { name:'Table', base:'w', block:true, art:['........','kkkkkkkk','kddddddk','kkkkkkkk','.k....k.','.k....k.','.k....k.','........'] },
  'g': { name:'Grave', base:'w', block:true, speck:[['d',1]], art:['........','...kk...','.kkkkkk.','...kk...','...kk...','..kkkk..','.dddddd.','........'] },
  'B': { name:'Roof', base:'w', block:true, art:['kkkkkkkk','dkdddkdd','dkdddkdd','kkkkkkkk','dddkdddk','dddkdddk','kkkkkkkk','dkdddkdd'] },
  '<': { name:'Roof (left edge)', base:'w', block:true, art:['.......k','......kd','.....kdd','....kkkk','...kdddk','..kddddk','.kkkkkkk','kdddkddd'] },
  '>': { name:'Roof (right edge)', base:'w', block:true, art:['k.......','dk......','ddk.....','kkkk....','kdddk...','kddddk..','kkkkkkk.','dddkdddk'] },
  'W': { name:'House wall', base:'w', block:true, art:['kkkkkkkk','k......k','k.kkkk.k','k.kddk.k','k.kkkk.k','k......k','k......k','kkkkkkkk'] },
  'o': { name:'Well', base:'w', block:true, art:['........','..kkkk..','.kddddk.','.kdkkdk.','.kddddk.','..kkkk..','........','........'] },
  'F': { name:'Fence', base:'w', block:true, art:['........','k..k..k.','kkkkkkkk','k..k..k.','k..k..k.','kkkkkkkk','k..k..k.','........'] },
  'Q': { name:'Machine (solid)', base:'k', block:true, keep:true },
  ' ': { name:'Void', base:'k', block:true, keep:true },
};
/* roads get a white outline (contour) on every side that doesn't touch more road */
M3.ROADLIKE='=bHKM';
M3.roadEdges=function(ctx,chAt,x,y,px,py,s){const u=Math.max(1,Math.round(s/8));ctx.fillStyle='#fcfcfc';
  const no=(dx,dy)=>{const c=chAt(x+dx,y+dy);return c!=null&&!M3.ROADLIKE.includes(c)};
  if(no(0,-1))ctx.fillRect(px,py,s,u);if(no(0,1))ctx.fillRect(px,py+s-u,s,u);
  if(no(-1,0))ctx.fillRect(px,py,u,s);if(no(1,0))ctx.fillRect(px+s-u,py,u,s)};
/* the machine: 24x16 pixels (3x2 tiles), glowing. frame = any counting number */
M3.drawMachine=function(ctx,px,py,s,frame){const P=(x,y,c)=>{ctx.fillStyle=c;ctx.fillRect(px+x*s,py+y*s,s,s)};
  const W='#fcfcfc',G='#7c7c7c',L='#bcbcbc',K='#000000',ph=frame%4,glow=[G,L,W,L][ph],red=['#a81000','#f83800','#ff7a50','#f83800'][ph];
  for(let x=0;x<24;x++)for(let y=0;y<16;y++)P(x,y,K);
  for(let x=1;x<23;x++){P(x,1,W);P(x,14,W)}for(let y=1;y<15;y++){P(1,y,W);P(22,y,W)}
  for(let x=2;x<22;x+=3){P(x,0,W);P(x+1,0,W)}for(let x=0;x<24;x++)P(x,15,G);
  for(let y=3;y<13;y+=3){P(0,y,W);P(23,y,W)}
  [[3,3],[20,3],[3,12],[20,12]].forEach(([x,y])=>P(x,y,G));
  for(let x=4;x<20;x++){const t=(x-11.5)/8,h=Math.round(4.2*Math.sqrt(Math.max(0,1-t*t)));
    P(x,8-h,W);P(x,7+h,W);if(h>=1){P(x,8-h-1,glow);P(x,7+h+1,glow)}}
  P(3,7,W);P(3,8,W);P(20,7,W);P(20,8,W);P(2,7,glow);P(21,8,glow);
  for(let x=9;x<15;x++)for(let y=5;y<11;y++){const dx=x-11.5,dy=y-7.5;if(dx*dx+dy*dy<=8.5)P(x,y,red)}
  P(11,6,K);P(12,6,K);P(11,7,K);P(12,7,K);P(11,8,K);P(12,8,K);P(11,9,K);P(12,9,K);P(13,6,W)};

/* little icons drawn on top of tiles for objects */
M3.ICONS = {
  chest:['........','........','.kkkkkk.','.kddddk.','.kkwwkk.','.kddddk.','.kkkkkk.','........'],
  chestOpen:['........','.kkkkkk.','.kwwwwk.','.kkkkkk.','.kddddk.','.kkkkkk.','........','........'],
  sign:['........','.kkkkkk.','.kwwwwk.','.kkkkkk.','...kk...','...kk...','...kk...','........'],
};

/* ---------- map style: black background, white details, gray spots ----------
   The tile art above is drawn ink-on-paper; this flips black and white
   (except tiles marked keep:true, which are already drawn light-on-dark). */
(function(){const sw={k:'w',w:'k'},f=r=>r.replace(/[kw]/g,c=>sw[c]);
  for(const t of Object.values(M3.TILES)){if(t.keep)continue;t.base=sw[t.base]||t.base;
    if(t.art)t.art=t.art.map(f);if(t.anim)t.anim=t.anim.map(a=>a.map(f));if(t.speck)t.speck=t.speck.map(([c,n])=>[sw[c]||c,n])}
  for(const k in M3.ICONS)M3.ICONS[k]=M3.ICONS[k].map(f)})();

/* ---------- 16x16 sprites (white, '+' = gray, 'r' = red) ---------- */
M3.SPRITES = {
hooded:['......####......','....########....','...####++####...','...###....###...','..###.+..+.###..','..###......###..','..####....####..','..#####..#####..','...##########...','..############..','.######++######.','.#####.++.#####.','.#####.++.#####.','######.++.######','######.++.######','................'],
prisoner:['................','......####......','.....#....#.....','.....#+..+#.....','.....#....#.....','......#..#......','.......##.......','....##.##.##....','...#..####..#...','...#..####..#...','......####......','......#..#......','......#..#......','......#..#......','.....##..##.....','................'],
villager:['................','......####......','.....######.....','.....#.##.#.....','.....######.....','......#..#......','.......##.......','....########....','...##########...','...#.######.#...','...#.######.#...','...#.######.#...','.....######.....','.....##..##.....','.....##..##.....','....###..###....'],
child:['................','................','................','................','................','.......###......','......#####.....','......#.#.#.....','......#####.....','.......###......','.....#######....','....#.#####.#...','......#####.....','......##.##.....','......##.##.....','.....###.###....'],
priest:['......####......','.....######.....','.....#.##.#.....','.....######.....','......####......','....########....','...##########...','...####++####...','...###++++###...','...####++####...','...####++####...','...##########...','...##########...','..############..','..############..','.##############.'],
merchant:['................','....########....','......####......','.....######.....','.....#.##.#.....','.....######.....','......####......','...#########++..','..##########+++.','..#.######.#+++.','..#.######.#+++.','....######..++..','....######......','....##..##......','....##..##......','...###..###.....'],
caravan:['................','................','....########....','...#++++++++#...','..#++++++++++#..','..############..','..#..........#..','..############..','..##.######.##..','.#..#......#..#.','.#..#......#..#.','..##........##..','................','................','................','................'],
hermit:['......####......','.....######.....','....###++###....','....##+++++#....','....###++###....','.....######.....','...##########...','..############..','..##.######.##..','..##.######.##..','..##.######.##..','....########....','....########....','....########....','....###..###....','...####..####...'],
jailer:['................','.....######.....','....########....','....#+####+#....','....########....','.....######.....','...##########...','..############..','..############..','..##.######.##..','..##.######.##..','..#+.######.##..','..++.######.....','.....###.###....','.....###.###....','....####.####...'],
knight:['......####......','.....######.....','.....######.....','.....#.##.#.....','.....######.....','......####......','...##########...','..#.########.#..','..#.########.#..','..#.###++###.#.#','..#.########.##.','....########.#..','....###..###.#..','....###..###.#..','....###..###....','...####..####...'],
rat:['................','................','................','................','................','................','..........###...','........#######.','......#####r###.','..#..##########.','.#.###########..','.#.##########...','..#.###.###.....','....#.#.#.#.....','................','................'],
wolf:['................','................','...........#.#..','..........#####.','.........###r##.','.........#######','#.......######..','.#.....######...','..###########...','..###########...','..##########....','..###.....###...','..#.#.....#.#...','..#.#.....#.#...','.##.##...##.##..','................'],
bandit:['......####......','.....######.....','....###++###....','....##r++r##....','....###++###....','.....######.....','...##########...','..############..','..##.######.##..','..##.######.##.#','..##.######.###.','....########..#.','....###..###....','....###..###....','....###..###....','...####..####...'],
skeleton:['......####......','.....######.....','.....#r##r#.....','.....######.....','......#.#.#.....','.......##.......','....########....','...#.#.##.#.#...','...#.######.#...','...#.#.##.#.#...','...#..####..#...','.......##.......','......#..#......','.....#....#.....','.....#....#.....','....##....##....'],
husk:['................','......####......','.....#.##.#.....','.....#....#.....','.....#.##.#.....','......####......','.......##.......','..##########....','.#..######..#...','.#..######...#..','....######......','.....#..#.......','.....#...#......','....#.....#.....','....#.....#.....','...##.....##....'],
wraith:['.....######.....','....########....','...###r##r###...','...##########...','...####++####...','..############..','.##############.','#..##########..#','...##########...','...##########...','....########....','....#######.#...','.....######.....','......####.#....','.......##.......','........#.......'],
troll:['................','.....######.....','....########....','....#r####r#....','....########....','....##+##+##....','..############..','.##############.','###.########.###','##..########..##','##..########..##','....########....','....###..###....','....###..###....','...####..####...','..#####..#####..'],
wizard:['.......#........','......###.......','.....#####......','....#######...#.','...#########.###','..###########.#.','.....#r##r#...#.','.....######...#.','.....#.##.#...#.','....########..#.','...##########.#.','..############..','..############..','...##########...','....########....','...##########...'],
dragon:['#..............#','##............##','###..######..###','####.#r##r#.####','#####.####.#####','.####.####.####.','..###.#..#.###..','...##.####.##...','.....######.....','....########....','...##########...','...###....###...','..###......###..','..##........##..','.##..........##.','................'],
golem:['................','.....######.....','.....#+##+#.....','.....######.....','.##############.','################','###.########.###','###.##++++##.###','###.########.###','###.########.###','....########....','....###..###....','....###..###....','...####..####...','...####..####...','................'],
machine:['................','................','..##..##..##....','.##############.','.#............#.','.#...######...#.','.#..##+rr+##..#.','.#.##+rrrr+##.#.','.#.##+r##r+##.#.','.#..##+rr+##..#.','.#...######...#.','.#............#.','.##############.','..+..+..+..+..+.','................','................'],
shrine:['................','......####......','.....#++++#.....','......####......','.......##.......','......####......','.....######.....','.....##++##.....','.....##++##.....','.....######.....','.....######.....','.....######.....','....########....','...##########...','..############..','................'],
grave:['................','......####......','.....######.....','....###++###....','....#++++++#....','....###++###....','....###++###....','....###++###....','....########....','....########....','....########....','....########....','..############..','.##############.','................','................'],
sign:['................','..############..','..#..........#..','..#.######...#..','..#..........#..','..#.#####....#..','..#..........#..','..############..','.......##.......','.......##.......','.......##.......','.......##.......','.......##.......','......####......','................','................'],
door:['....########....','...#........#...','..#..######..#..','..#.#......#.#..','..#.#......#.#..','..#.#......#.#..','..#.#......#.#..','..#.#....#.#.#..','..#.#......#.#..','..#.#......#.#..','..#.#......#.#..','..#.#......#.#..','..#.#......#.#..','..#.########.#..','..############..','................'],
chest:['................','................','................','...##########...','..#++++++++++#..','..############..','..#....++....#..','..#....++....#..','..############..','................','................','................','................','................','................','................'],
bag:['................','......####......','.......##.......','......####......','.....######.....','....########....','...##########...','...###++++###...','...##########...','...##########...','...##########...','....########....','.....######.....','................','................','................'],
eye:['................','................','................','................','.....######.....','...##......##...','..#...####...#..','.#...######...#.','.#...##rr##...#.','..#...####...#..','...##......##...','.....######.....','................','................','................','................'],
};
M3.SPRITE_COL = { '#':'#fcfcfc', '+':'#7c7c7c', 'r':'#f83800' };

/* ---------- items ---------- */
M3.WEAPONS = [ {name:'Bare Fists',die:4}, {name:'Rusty Sword',die:6}, {name:'Longsword',die:8}, {name:'Greatsword',die:10} ];
M3.ARMORS  = [ {name:'Prison Rags',def:0}, {name:'Leather Armor',def:1}, {name:'Chain Mail',def:2} ];
M3.SHOPITEMS = {
  potion:{name:'Potion',desc:'Heal 2d4+4'}, smoke:{name:'Smoke Bomb',desc:'Escape any fight but a boss'},
  longsword:{name:'Longsword',desc:'d8 damage',weapon:2}, leather:{name:'Leather Armor',desc:'+1 defense',armor:1}, chain:{name:'Chain Mail',desc:'+2 defense',armor:2},
};

/* ---------- enemies ---------- */
M3.ENEMIES = {
  rat:{name:'Rat',body:1,spirit:0,mind:0,hp:5,dmg:[1,3,0],xp:3,gold:[0,1],atk:'body',talk:true,sprite:'rat',
    talkWin:'You stamp your foot. The rat squeaks and flees.',talkFail:'The rat is not impressed.'},
  jailer:{name:'Jailer',body:2,spirit:1,mind:0,hp:8,dmg:[1,4,0],xp:6,gold:[2,5],atk:'body',talk:true,sprite:'jailer',
    talkWin:'"Just a dream," you whisper. He grunts and slumps back into his chair.',talkFail:'"OI! Back in your cell!"'},
  wolf:{name:'Wolf',body:2,spirit:0,mind:1,hp:8,dmg:[1,4,1],xp:5,gold:[0,2],atk:'body',talk:true,sprite:'wolf',
    talkWin:'You hold its gaze and speak low. The wolf tilts its head... and pads away.',talkFail:'The wolf bares its teeth.'},
  bandit:{name:'Bandit',body:2,spirit:1,mind:1,hp:10,dmg:[1,6,0],xp:7,gold:[4,10],atk:'body',talk:true,sprite:'bandit',bribe:true,
    talkWin:'"Fine, fine! Not worth it." The bandit tosses you some coins and runs.',talkFail:'"Nice try. Your purse. Now."'},
  husk:{name:'Husk',body:2,spirit:0,mind:1,hp:9,dmg:[1,4,1],xp:7,gold:[1,4],atk:'body',talk:false,sprite:'husk',
    noTalk:'Its mouth moves. Only a low hum comes out.'},
  skeleton:{name:'Skeleton',body:3,spirit:0,mind:0,hp:12,dmg:[1,6,0],xp:9,gold:[2,6],atk:'body',talk:false,sprite:'skeleton',
    noTalk:'It has no ears left to hear you.'},
  wraith:{name:'Ash Wraith',body:1,spirit:3,mind:3,hp:10,dmg:[1,6,1],xp:11,gold:[5,12],atk:'spirit',talk:true,sprite:'wraith',
    talkWin:'You name the dead and wish them rest. The wraith sighs into ash.',talkFail:'It shrieks straight through you.'},
  troll:{name:'Ash Troll',body:5,spirit:1,mind:0,hp:22,dmg:[1,8,1],xp:20,gold:[12,25],atk:'body',talk:true,sprite:'troll',
    talkWin:'You convince the troll you taste awful. It believes you.',talkFail:'"HUNGRY," it rumbles.'},
  knight:{name:'Knight',body:3,spirit:2,mind:2,hp:16,dmg:[1,8,0],xp:15,gold:[8,15],atk:'body',talk:true,sprite:'knight',
    talkWin:'He lowers his blade. "Go. Before I change my mind."',talkFail:'"Words won\'t save you now."'},
  wizard:{music:'wizard',name:'The Wizard',body:1,spirit:3,mind:3,hp:18,dmg:[1,6,1],xp:20,gold:[10,10],atk:'mixed',talk:false,sprite:'wizard',boss:true,
    noTalk:'"Words? I wrote the words on your skin, prisoner."',
    intro:['The wizard does not turn around.','"You were not supposed to wake. The machine prefers its meals asleep."','"Lie down, prisoner. The machine is patient. I am not."'],
    onWin:{flag:'wizard',text:['The wizard crumples like burnt paper.','"Fool," he whispers. "The machine was hungry. You were... supper."','"Now it will be hungry... for you."','His eyes go dark. Behind him, the gate of the Keep groans open.']},
    ways:{
      talk:{dc:13,win:['"You have served it for years. Look at your hands, old man. It is eating you too."','The wizard looks down. His hands are grey to the wrist.','He sinks to his knees and does not get up. Behind him, the gate groans open.'],lose:'"Pity, from a prisoner? The machine will enjoy you."'},
      sneak:{dc:16,win:['You keep to the shadows behind the pillars while he chants.','The gate stands open a crack. You slip through before he ever turns around.'],lose:'Your bare foot scrapes the stone. He turns.'},
      outwit:{dc:13,win:['The writing on your arms is his binding spell. You read it backwards, out loud.','The spell snaps back on him like a whip. He freezes mid-word, bound by his own ink.','You take the gate key from his belt.'],lose:'You stumble over the words. He laughs. "My spell, prisoner. My rules."'}}},
  dragon:{music:'dragon',name:'The Dragon',body:6,spirit:5,mind:4,hp:48,dmg:[1,10,2],xp:60,gold:[80,80],atk:'mixed',talk:false,noTalk:'"Words had their chance."',sprite:'dragon',boss:true,
    intro:['The mountain moves. Then it opens its eyes.','"Turn back, little thing. What sleeps below must not wake."'],
    talkWin:'The dragon studies you for a long time. "So it calls you too. Go, then. End it, or become it." It unfurls its wings and is gone.',
    talkFail:'"I have heard every lie the world can tell."',
    onWin:{flag:'dragon',text:['The dragon falls, and the mountainside shakes.','Its last breath is not fire, only ash.','The cave mouth stands open.']},
    ways:{
      talk:{dc:16,win:['You tell the dragon the truth: what the wizard did, what waits below, and that you mean to end it.','The dragon studies you for a long time. "So it calls you too. Go, then. End it, or become it."','It unfurls its wings and is gone.'],lose:'"I have heard every lie the world can tell, and that one twice."'},
      sneak:{dc:20,win:['You wait for the dragon to breathe out, and move with the smoke.','You are past its claws and into the cave before the mountain opens its eyes again.'],lose:'A pebble rolls under your foot. One golden eye opens.'},
      outwit:{dc:16,win:['"A riddle, then," says the dragon. "What grows hungrier the more it is fed?"','"The machine," you say.','The dragon is silent a long time. "Correct. Go, then." It unfurls its wings and is gone.'],lose:'"Wrong. And I am hungry too."'}}},
  golem:{music:'golem',name:'The Golem',body:6,spirit:2,mind:1,hp:42,dmg:[1,10,1],xp:70,gold:[0,0],atk:'body',talk:false,sprite:'golem',boss:true,resistFire:true,
    noTalk:'It has no ears. Only purpose.',
    intro:['Stone grinds on stone. The golem steps between you and the machine.','Carved into its chest, one word: SERVE.'],
    onWin:{flag:'golem',text:['The golem cracks down the middle and falls in two.','Nothing stands between you and the machine now.']},
    ways:{
      talk:{dc:19,win:['You stand in front of it and do not move. "I will not serve."','The golem has never heard those words before. Something deep in its stone cracks.','It kneels, and does not rise.'],lose:'It does not care what you will or won\'t do.'},
      sneak:{dc:24,win:['You wait in the golem\'s blind spot. You step when it steps. You breathe when it grinds.','It never sees you reach the machine.'],lose:'Stone turns on stone. It sees you.'},
      outwit:{dc:19,win:['Its orders are not spoken. They are carved: SERVE.','You cut into its chest until the letters read REST.','The golem reads its new command, and lies down.'],lose:'Your blade skitters off the stone. The golem looks down at what you tried to do.'}}},
};

/* ---------- reusable scripts ---------- */
M3.SCRIPTS = {
  knight:{name:'Knight',sprite:'knight',text:['A knight in black-lacquered armour blocks your path.','"Halt. These roads are closed by order of the Count. What business have you here?"'],
    choices:[
      {label:'"Just a pilgrim."',check:{stat:'spirit',dc:13},win:{text:'"...Fine. Keep your head down, pilgrim."',remove:true,xp:4},lose:{text:'"I don\'t believe you. You must die."',fight:'knight'}},
      {label:'"I escaped the Keep."',check:{stat:'spirit',dc:16},win:{text:['He is quiet for a long time.','"Then the wizard is dead. Gods help us all." He presses a potion into your hand and rides away.'],potion:1,remove:true,xp:8},lose:{text:'"Then you belong back in it. You must die."',fight:'knight'}},
      {label:'Stare him down',check:{stat:'body',dc:14},win:{text:'He measures you, and decides you are not worth it.',remove:true,xp:4},lose:{text:'"Brave. Stupid. You must die."',fight:'knight'}},
      {label:'Attack',then:{fight:'knight'}}]},
  caravan:{name:'Caravan',sprite:'caravan',text:['A covered wagon creaks to a stop. The driver keeps one hand on a crossbow.'],
    choices:[
      {label:'Trade',repeat:true,then:{shop:[{item:'potion',price:9},{item:'smoke',price:11}]}},
      {label:'News',repeat:true,then:{random:['"Third village this month gone quiet. Doors open, beds made, nobody home."','"The knights stop everyone now. Lie well, or don\'t lie at all."','"Something lives at the mouth of the mountain. Big. Old. Patient."','"Don\'t drink from the river after dark. It hums."']}},
      {label:'Move on'}]},
  pilgrim:{name:'Pilgrim',sprite:'hermit',text:['A pilgrim walks barefoot toward the mountain, eyes fixed on nothing.'],
    choices:[
      {label:'Ask for a blessing',check:{stat:'spirit',dc:11},win:{text:'"Go in peace. There is so little of it left." You feel lighter. (+5 HP)',hp:5,remove:true},lose:{text:'"It is calling. Can\'t you hear it?" They walk on without you.',remove:true}},
      {label:'Ask where they\'re going',then:{random:['"Home," they say, and point at the mountain.','"It sings. You hear it too. I can tell."','"The machine forgives everything."'],remove:true}},
      {label:'Leave them be'}]},
};

/* ---------- world encounter spawning (open-world maps only) ---------- */
M3.SPAWN = {
  max:{enemy:5, neutral:2, friendly:2},
  enemy:{ ',':[['wraith',55],['husk',30],['troll',15]], 'T':[['wolf',70],['bandit',30]], '.':[['wolf',40],['bandit',40],['husk',20]], '=':[['bandit',70],['wolf',30]] },
  neutral:[['knight',100]],
  friendly:[['caravan',55],['pilgrim',45]],
};

/* =========================================================
   MAPS
   object types: start, door, npc, enemy, chest, sign, event
   ========================================================= */
M3.MAPS = {};

/* ---------------- 1. THE BLACK KEEP (tutorial) ---------------- */
M3.MAPS.castle = {
  id:'castle', name:'The Black Keep', dark:true, music:'castle',
  tiles:[
'##############################',
'#___#___#___#_______#________#',
'#___#___#___#_______#________#',
'##_###_###_##_______+________#',
'#___________+_______#________#',
'#___________#_______#________#',
'################+#############',
'#____________________________#',
'#__p______p______p______p____#',
'#____________________________#',
'#__p______p______p______p____#',
'#____________________________#',
'##########################+###',
'###############_____________##',
'###############_____________##',
'###############_____________##',
'###############_____________##',
'###############_____________##',
'###############_____________##',
'#####################+########'],
  objects:[
    {type:'start',x:2,y:1},
    {type:'event',id:'wake',x:2,y:1,once:true,script:{sprite:'hooded',text:['You wake on cold stone.','You do not remember your name. You do not remember this place. You do not remember how you got here.','Your arms are covered in writing. Ash, smeared. You can\'t read it.']}},
    {type:'npc',id:'cellA',x:2,y:3,hidden:true,tile:'X',name:'Cell door',script:{sprite:'door',text:['Rusted bars. The lock is old, and the hinges are older.','(Every action is a check: roll a d20, add one of your stats, and try to beat the difficulty.)'],
      choices:[
        {label:'Force it',check:{stat:'body',dc:9},win:{text:'The lock snaps with a sound like a breaking bone.',remove:true,xp:3},lose:{text:'Your arms are weak from the cell. Try again.'},repeatOnLose:true},
        {label:'Pick the lock',check:{stat:'mind',dc:9},win:{text:'A splinter of bone, a careful twist... click.',remove:true,xp:3},lose:{text:'The splinter slips. Try again.'},repeatOnLose:true},
        {label:'Wait',then:{text:'Nothing comes. Nothing ever comes.'}}]}},
    {type:'npc',id:'cellB',x:6,y:3,hidden:true,tile:'X',name:'Empty cell',script:{sprite:'sign',text:['The cell beside yours is empty.','Scratched into the stone, over and over and over: IT HUMS BELOW THE MOUNTAIN.']}},
    {type:'npc',id:'cellC',x:10,y:3,hidden:true,tile:'X',name:'Prisoner',script:{ref:'prisoner'}},
    {type:'npc',id:'prisoner',x:10,y:1,faction:'friendly',name:'Prisoner',sprite:'prisoner',script:{ref:'prisoner'}},
    {type:'event',id:'tut1',x:11,y:4,once:true,script:{sprite:'jailer',text:['Through the doorway, a jailer slumps in a chair, snoring.','(Red dots are enemies. You won\'t know what they are until they\'re on you.)','(Every fight starts with a STEALTH check: d20 + Body + Mind against 10 + their Mind. Win it and you can slip away or strike first.)']}},
    {type:'enemy',id:'jailer',x:16,y:5,enemy:'jailer',still:true},
    {type:'chest',id:'armory',x:27,y:2,weapon:1,potion:1,text:'An old weapon rack, mostly bare. A rusty sword still hangs on it, and a potion sits beside it.'},
    {type:'sign',x:22,y:1,text:['A list of names, nailed to the wall. Most are crossed out.','The last one is fresh. The ink is still wet. It is smeared, and you cannot read it.']},
    {type:'event',id:'hall',x:16,y:7,once:true,script:{text:['A great hall. The tapestries have been burned, all but one.','It shows a mountain. Beneath it, a wheel of teeth.']}},
    {type:'enemy',id:'rat1',x:5,y:9,enemy:'rat'},
    {type:'enemy',id:'rat2',x:22,y:9,enemy:'rat'},
    {type:'chest',id:'hallchest',x:1,y:11,gold:6,potion:1,text:'Under a fallen banner: a coin purse and a potion.'},
    {type:'event',id:'tut2',x:26,y:11,once:true,script:{text:['Cold light spills up the stair. Someone below is chanting.','(SPELLS: Firebolt costs 1 Spell. Your Spells come back when you rest.)','(Level ups: win fights to earn XP. Each level, you raise a stat.)']}},
    {type:'enemy',id:'wizard',x:21,y:17,enemy:'wizard',still:true},
    {type:'door',x:21,y:19,to:'world',tx:25,ty:15,need:'wizard',locked:'The gate is sealed with sorcery.',text:['You step through the gate.','For the first time you can remember, you see the sky.','It is the colour of ash.']},
  ],
};

/* ---------------- 2. THE WORLD ---------------- */
M3.MAPS.world = {
  id:'world', name:'The Ashen Reach', dark:false, music:'world', open:true, fill:'^',
  tiles:[
'^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
'^..............^^^^^^^^^^^^^^^^^^^^^~~...........^',
'^..............^^^^^^^^^^^^^^^^^^^^^.~~..........^',
'^................^^^^^^^^^^^^^^^^^...~~..........^',
'^..ThTTTT......,,,,^^^^^^M^^^^^^,,,,,~~..........^',
'^.TTTTTTTT....,,,,,,,,,,,=,,,,,,,,,,.~~..........^',
'^.TTTTTTTTT...,,,,,,,,,,,=,,,,,,,,,,,~~.......h..^',
'^.TTTTTTTTT..,,,,,,,,,,,,=,,,,,,,,,,,~~..........^',
'^.TTTTTTTTT...*..,,,,,,,,=,,,,,,,,,,.~~..........^',
'^.TTTTTTTTT....,,,,,,,,,,=,,,,,,,,,..~~..........^',
'^...TTTTT.........,...,,,=,,,,TTT...~~...........^',
'^........................=....TTT...~~.....TTTT..^',
'^........................=....TTT...~~....TTTTT..^',
'^........................=.........~~.....TTTTT..^',
'^........................=.........~~.....TTTTT..^',
'^.......H================K.........~~......TTTT..^',
'^........................=.........~~............^',
'^........................=.........~~............^',
'^........................=.........~~............^',
'^........................=.........~~............^',
'^........................=.........~~............^',
'^........................===========bb=====......^',
'^...................................~~....=......^',
'^........TTTTT......................~~....=......^',
'^.......TTTTTTT......................~~...H......^',
'^.......TTTTTTT...TTTTT..............~~..........^',
'^.......TTTTTTT.R.TTTTT..............~~..........^',
'^........TTTTT....TTTTT..............~~.......gg.^',
'^....h........................h......~~........g.^',
'^....................................~~..........^',
'^....................................~~..........^',
'^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^'],
  objects:[
    {type:'start',x:25,y:15},
    {type:'door',x:25,y:15,button:'ENTER',need:'__never',locked:['The gate of the Keep has sealed itself behind you.','Through the bars, the halls are dark. Something inside is breathing.']},
    {type:'door',x:8,y:15,button:'ENTER',to:'town',tx:12,ty:14,text:'You walk into Grimhollow.'},
    {type:'door',x:42,y:24,button:'ENTER',to:'mire',tx:19,ty:14,text:'You walk into Mirewick. Fog sits on the water like it\'s waiting for something.'},
    {type:'door',x:25,y:4,button:'ENTER',to:'deep',tx:2,ty:1,need:'dragon',locked:'The dragon blocks the way.',text:['You step into the mountain.','The hum is everywhere now. In the stone. In your teeth.']},
    {type:'enemy',id:'dragon',x:25,y:5,enemy:'dragon',still:true},
    {type:'npc',id:'shackNW',x:4,y:4,hidden:true,name:'The Hermit',script:{ref:'hermit'}},
    {type:'npc',id:'shackNE',x:46,y:6,hidden:true,name:'Trapper\'s shack',script:{ref:'trapper'}},
    {type:'npc',id:'shackSW',x:5,y:28,hidden:true,name:'Empty shack',script:{ref:'emptyShack'}},
    {type:'npc',id:'shackS',x:30,y:28,hidden:true,name:'Witch\'s shack',script:{ref:'witch'}},
    {type:'npc',id:'shrine',x:14,y:8,hidden:true,name:'Old Shrine',script:{name:'Old Shrine',sprite:'shrine',text:['An old stone shrine. It hums against your palm, a different hum from the mountain. A kinder one.'],
      choices:[
        {label:'Pray',unless:'shrineUsed',check:{stat:'spirit',dc:13},win:{text:'Warmth floods through you. The shrine offers a gift.',stat:'choose',flag:'shrineUsed'},lose:{text:'Only silence. The shrine goes cold under your hand.',flag:'shrineUsed'}},
        {label:'Leave'}]}},
    {type:'sign',x:24,y:14,text:['A road sign outside the Keep.','WEST: GRIMHOLLOW.   SOUTH-EAST: MIREWICK.   NORTH: THE MOUNTAIN.','Someone has scratched out MOUNTAIN and written DON\'T.']},
    {type:'event',id:'ruins',x:16,y:26,once:true,script:{text:['A chapel, burned from the inside out.','All the pews have been turned to face the mountain.']}},
    {type:'chest',id:'ruinchest',x:17,y:26,weapon:3,gold:12,text:'Under the altar stone: a greatsword, wrapped in a burial shroud, and a few coins.'},
    {type:'sign',x:46,y:28,text:['Three graves, freshly dug. Empty.','Someone has carved the same word into every stone: SOON.']},
  ],
};

/* ---------------- 3. GRIMHOLLOW (village) ---------------- */
M3.MAPS.town = {
  id:'town', name:'Grimhollow', dark:false, music:'town',
  tiles:[
'FFFFFFFFFFFFFFFFFFFFFFFF',
'F......................F',
'F.<BB>....<BB>....<BB>.F',
'F.BBBB....BBBB....BBBB.F',
'F.WWWW....WWWW....WWWW.F',
'F......................F',
'F.........=====........F',
'F.........=.o.=........F',
'F.........=====........F',
'F...........=..........F',
'F..<BB>.....=...TT.....F',
'F..BBBB.....=..TTT..g..F',
'F..WWWW.....=...T...g..F',
'F...........=..........F',
'F...........=..........F',
'FFFFFFFFFFFF=FFFFFFFFFFF'],
  objects:[
    {type:'start',x:12,y:14},
    {type:'door',x:12,y:15,to:'world',tx:8,ty:15,text:'You leave Grimhollow behind.'},
    {type:'npc',id:'inn',x:3,y:4,hidden:true,tile:'+',name:'The Hanged Lantern',script:{name:'Odda, innkeeper',sprite:'villager',text:['"A bed is 6 gold. Keep the shutters closed, whatever you hear."'],
      choices:[
        {label:'Rest',cost:6,then:{heal:true,save:true,text:['You sleep badly. Something hums under the floorboards all night.','(HP and Spells restored. Game saved.)']}},
        {label:'Rumors',repeat:true,then:{random:['"The Count\'s knights stop everyone on the road now. Have a story ready."','"Pilgrims keep walking up to the mountain. None walk back."','"The chapel bell stopped ringing the day the hum started."','"Someone saw lights in the Keep. Blue ones. Like an eye."']}},
        {label:'Leave'}]}},
    {type:'npc',id:'smith',x:12,y:4,hidden:true,tile:'+',name:'Smithy',script:{name:'Bram, smith',sprite:'jailer',text:['"Steel. The only thing that still keeps its promises."'],
      choices:[{label:'Buy',repeat:true,then:{shop:[{item:'longsword',price:35},{item:'leather',price:25},{item:'chain',price:60}]}},{label:'Leave'}]}},
    {type:'npc',id:'apoth',x:20,y:4,hidden:true,tile:'+',name:'Apothecary',script:{name:'Wyn, apothecary',sprite:'merchant',text:['"Roots, tonics, and a little smoke for when running is wiser."'],
      choices:[{label:'Buy',repeat:true,then:{shop:[{item:'potion',price:8},{item:'smoke',price:10}]}},{label:'Leave'}]}},
    {type:'npc',id:'chapel',x:5,y:12,hidden:true,tile:'+',name:'Chapel',script:{name:'Father Coll',sprite:'priest',text:['The chapel is cold. The priest has not lit the candles in a long time.'],
      choices:[
        {label:'Ask about the hum',repeat:true,then:{text:['"It started in the spring. Low. Under everything."','"Then the dreams. Everyone in the village dreams of the same wheel, turning."','"The wizard in the Keep said he would stop it. Then he went quiet too."']}},
        {label:'Ask about the Keep',repeat:true,then:{text:['"The wizard took prisoners up to the Keep. Dozens. He never said why."','He looks at the writing on your arms, and then away.']}},
        {label:'Ask for a blessing',unless:'blessed',then:{text:'He blesses you with shaking hands. (Full heal.)',heal:true,flag:'blessed'}},
        {label:'Leave'}]}},
    {type:'npc',id:'guard',x:13,y:13,faction:'friendly',name:'Gate guard',sprite:'knight',script:{name:'Gate guard',sprite:'knight',random:['"Curfew at dusk. Not that it helps."','"Stay off the ash. Things walk there that shouldn\'t."','"If a knight stops you on the road, don\'t run. They\'re faster."']}},
    {type:'npc',id:'pip',x:7,y:8,faction:'friendly',name:'Pip',sprite:'child',wander:true,script:{name:'Pip',sprite:'child',random:['"I dreamed about you. You were inside a big wheel. You were smiling."','"If you\'re strong AND clever you can sneak past anything. Body and Mind, my dad says."','"There\'s a hermit in the north-west woods. He talks to the trees."']}},
    {type:'npc',id:'oldwoman',x:18,y:9,faction:'friendly',name:'Old Mag',sprite:'villager',script:{name:'Old Mag',sprite:'villager',random:['"My son went up the mountain to see what hums. He came back. He just isn\'t... him."','"The graves by the trees? We dug them. We don\'t know who for yet."','"Your arms. That writing. I\'ve seen it before. On the wizard."']}},
  ],
};

/* ---------------- 3b. MIREWICK (second village, south-east) ---------------- */
M3.MAPS.mire = {
  id:'mire', name:'Mirewick', dark:false, music:'mire',
  tiles:[
'FFFFFFFFFFFFFFFFFFFFFFFF',
'F......................F',
'F.<BB>.....<BB>...~~~..F',
'F.BBBB.....BBBB..~~~~~.F',
'F.WWWW.....WWWW..~~~~~.F',
'F.................~~~..F',
'F..=================...F',
'F..=...................F',
'F..=...<BB>....TT......F',
'F..=...BBBB...TTT...g..F',
'F..=...WWWW....T...gg..F',
'F..=...................F',
'F..=================...F',
'F..................=...F',
'F..................=...F',
'FFFFFFFFFFFFFFFFFFF=FFFF'],
  objects:[
    {type:'start',x:19,y:14},
    {type:'door',x:19,y:15,to:'world',tx:42,ty:24,text:'You leave Mirewick. The fog follows you a little way, then lets go.'},
    {type:'npc',id:'m_inn',x:3,y:4,hidden:true,tile:'+',name:'The Drowned Bell',script:{name:'Sela, innkeeper',sprite:'villager',text:['"Five gold a bed. The fog gets in under the door, but it\'s only fog. Mostly."'],
      choices:[
        {label:'Rest',cost:5,then:{heal:true,save:true,text:['You dream of a red eye opening under the mountain.','(HP and Spells restored. Game saved.)']}},
        {label:'Rumors',repeat:true,then:{random:['"They say whoever holds the machine holds the whole Reach. Kings would kill for that."','"The fishermen won\'t row out anymore. The water hums."','"The witch in the southern shack will give you anything. For a price."','"A trapper lives up past the river, north-east. Knows the dragon better than anyone alive."']}},
        {label:'Leave'}]}},
    {type:'npc',id:'m_trader',x:13,y:4,hidden:true,tile:'+',name:'Trading post',script:{name:'Hob, trader',sprite:'merchant',text:['"Everything\'s cheaper here. Nobody\'s left to buy it."'],
      choices:[{label:'Buy',repeat:true,then:{shop:[{item:'potion',price:7},{item:'smoke',price:9},{item:'longsword',price:32},{item:'chain',price:55}]}},{label:'Leave'}]}},
    {type:'npc',id:'m_seer',x:9,y:10,hidden:true,tile:'+',name:'The Seer',script:{name:'Old Wenna, seer',sprite:'hermit',text:['A blind woman sits in the dark, facing the mountain through the wall.','"Sit. Give me your hand."'],
      choices:[
        {label:'Let her read it',unless:'seerRead',check:{stat:'spirit',dc:12},win:{text:['"I see an eye. It will offer you everything."','"Power over every village, every road, every soul in the Reach. Or freedom for all of them. Not both."'],xp:10,flag:'seerRead'},lose:{text:'She lets go of your hand quickly. "No. I don\'t want to see that."',flag:'seerRead'}},
        {label:'Ask about the golem',repeat:true,then:{text:'"Stone does not fear fire. And what is carved can be carved again."'}},
        {label:'Leave'}]}},
    {type:'npc',id:'m_fisher',x:16,y:6,faction:'friendly',name:'Fisherman',sprite:'villager',wander:true,script:{name:'Fisherman',sprite:'villager',random:['"Haven\'t caught a fish since spring. Caught a hand last week. Just a hand."','"The water hums at night. Same note as the mountain."','"Keep off the road at dusk. The knights don\'t ask twice."']}},
    {type:'npc',id:'m_girl',x:6,y:11,faction:'friendly',name:'Girl',sprite:'child',script:{name:'Girl',sprite:'child',random:['"My mum went up the mountain. She said it was calling her name."','"If you get the power, will you be nice?"','"There\'s an eye in my dreams. It\'s red in the middle."']}},
    {type:'npc',id:'m_watch',x:20,y:13,faction:'friendly',name:'Watchman',sprite:'knight',script:{name:'Watchman',sprite:'knight',random:['"Mirewick. Mind the fog."','"If you see a gray rider on the road, have your story straight."']}},
  ],
};

/* ---------------- 4. THE HOLLOW DEEP (under the mountain) ---------------- */
M3.MAPS.deep = {
  id:'deep', name:'The Hollow Deep', dark:true, music:'deep',
  tiles:[
'##############################',
'#E___#_________#_____________#',
'#____#_________#_____________#',
'#____+_________+_____________#',
'#____#_________#_____________#',
'############################+#',
'#______________#_____________#',
'#______________+_____________#',
'#______________#_____________#',
'#______________#_____________#',
'#+############################',
'#_____________________#______#',
'#_____________________+______#',
'#__g__g__g__g__g______#______#',
'#_____________________#______#',
'#######################___####',
'#____________________________#',
'#__p____________________p____#',
'#____________________________#',
'#____________________________#',
'#__p_________QQQ_________p___#',
'#____________QQQ_____________#',
'##############################'],
  tileScripts:{ 'Q':{ref:'machine'} },
  objects:[
    {type:'start',x:2,y:1},
    {type:'door',x:1,y:1,to:'world',tx:25,ty:5,text:'You climb back into the grey daylight.'},
    {type:'event',id:'deep1',x:7,y:2,once:true,script:{text:['The walls are warm.','Somewhere far below, something hums. You can feel it in your teeth.']}},
    {type:'enemy',id:'d_sk1',x:11,y:2,enemy:'skeleton'},
    {type:'enemy',id:'d_hu1',x:22,y:2,enemy:'husk'},
    {type:'chest',id:'d_c1',x:27,y:1,potion:2,gold:20,text:'A miner\'s pack. Two potions and some coin. The owner is nowhere. Probably.'},
    {type:'enemy',id:'d_wr1',x:24,y:7,enemy:'wraith'},
    {type:'enemy',id:'d_hu2',x:8,y:8,enemy:'husk'},
    {type:'sign',x:14,y:9,text:['Tally marks cover the wall. Hundreds of them.','Under them, scratched deep: THE WHEEL EATS MINDS. THE WHEEL GIVES POWER.']},
    {type:'event',id:'deep2',x:2,y:11,once:true,script:{text:['Bodies line the walls, sitting upright, eyes open.','Their lips move in time with the hum.']}},
    {type:'enemy',id:'d_sk2',x:12,y:12,enemy:'skeleton'},
    {type:'enemy',id:'d_rt1',x:26,y:13,enemy:'rat'},
    {type:'chest',id:'d_c2',x:27,y:11,smoke:1,potion:1,armor:2,text:'A collapsed guard post. Chain mail, a smoke bomb, a potion.'},
    {type:'event',id:'deep3',x:24,y:15,once:true,script:{sprite:'machine',text:['The cavern opens.','At the bottom of the mountain, a great iron eye stares out of the rock.','It has been waiting a long time for someone strong enough to reach it.']}},
    {type:'enemy',id:'golem',x:14,y:18,enemy:'golem',still:true},
    {type:'machine',x:13,y:20},
  ],
};

/* scripts referenced by {ref:'...'} */
M3.REFS = {
  prisoner:{name:'Prisoner',sprite:'prisoner',text:['A thin man presses his face to the bars of the next cell.','"You\'re awake. Gods. They dragged you in three nights ago, screaming."'],
    choices:[
      {label:'Who am I?',repeat:true,then:{text:['"You don\'t know? Then it took that too."','"The wizard came every night. Wrote on your arms in ash. Asked you questions in a voice like wet stone."']}},
      {label:'What was I screaming?',repeat:true,then:{text:['"About a machine. Under the mountain."','"Every week they take one of us down there. None come back. You were next."']}},
      {label:'How do I get out?',repeat:true,then:{text:['"The jailer sleeps by the stair. Step soft, or don\'t step at all."','"The wizard keeps the gate. You won\'t get past him with words."']}},
      {label:'Come with me',unless:'prisonerGift',then:{text:['"My legs are gone, friend. Take this. Better you than the rats."','(He passes you a potion through the bars.)'],potion:1,flag:'prisonerGift'}},
      {label:'Leave'}]},
  hermit:{name:'The Hermit',sprite:'hermit',text:['Inside the shack, a hermit looks up from a fire made of bones.','"Ah. The Keep let one go. Or one let itself out."'],
    choices:[
      {label:'The dragon?',repeat:true,then:{text:['"Old. Older than the Keep."','"It guards the mountain from what\'s inside, not the other way around. A brave tongue might move it, if you have Spirit enough."']}},
      {label:'The machine?',repeat:true,then:{text:['"Old as the mountain. It drinks minds and gives back power. The wizard served it."','"It is guarded by stone that does not burn. Fire is wasted on the golem. Bring force."']}},
      {label:'Who am I?',repeat:true,then:{text:'"A name is a small thing. The wizard took yours to bind you. Maybe the mountain has it."'}},
      {label:'Any supplies?',unless:'hermitGift',then:{text:'The hermit presses two potions and a smoke bomb into your hands.',potion:2,smoke:1,flag:'hermitGift'}},
      {label:'Leave'}]},
  trapper:{name:'Orla, trapper',sprite:'villager',text:['Pelts hang from every beam. A woman with one eye sharpens a knife and doesn\'t look up.','"Shut the door. The hum gets in."'],
    choices:[
      {label:'The dragon?',repeat:true,then:{text:['"It can talk, you know. Most folk never try."','"It\'s not guarding the machine for us. It\'s guarding us from the machine. Tell it the truth and it might let you pass."']}},
      {label:'Share her fire',unless:'trapperFire',then:{text:'You eat, and sleep, and for one night nothing hums. (Full heal.)',heal:true,flag:'trapperFire'}},
      {label:'Trade',repeat:true,then:{shop:[{item:'potion',price:8},{item:'leather',price:20}]}},
      {label:'Leave'}]},
  emptyShack:{name:'Empty shack',sprite:'door',text:['The door is open. The table is set for two. The food has been there a long time.','A journal lies open: "It is calling. It says it can make me strong. It says the whole Reach could be mine."','The last page just says: "Going up."'],
    choices:[
      {label:'Search the shack',unless:'emptySearched',then:{text:'Under the bed: a purse and two potions.',gold:15,potion:2,flag:'emptySearched'}},
      {label:'Leave'}]},
  witch:{name:'The Witch',sprite:'hermit',text:['Jars of things that might be eyes line the walls of the shack.','"A prisoner with no name. How delicious. I can make you stronger, little nobody. For gold."'],
    choices:[
      {label:'Buy a gift',cost:25,unless:'witchGift',then:{text:'She whispers into your ear. Something in you grows.',stat:'choose',flag:'witchGift'}},
      {label:'Ask about the machine',repeat:true,then:{text:['"It will offer you the Reach. Every road, every village, every frightened little soul."','"Take it or break it. I\'ll sell to whoever wins."']}},
      {label:'Leave'}]},
  machine:{name:'The Machine',sprite:'machine',need:'golem',locked:'The golem\'s eyes turn to you. It will not let you near.',
    text:['The eye opens. Its red heart turns toward you.','The words are not spoken. They are simply in your head.','TAKE MY POWER, AND THE REACH WILL KNEEL TO YOU.'],
    choices:[
      {label:'Take its power',then:{ending:'power'}},
      {label:'Destroy it',check:{stat:'body',dc:14},win:{ending:'free'},lose:{text:'Your blow rings off the iron. Something inside it laughs. (-5 HP)',hp:-5},repeatOnLose:true},
      {label:'Unmake it',check:{stat:'mind',dc:14},win:{ending:'free'},lose:{text:'You reach for its pattern and it reaches back. (-5 HP)',hp:-5},repeatOnLose:true},
      {label:'Step back'}]},
};
