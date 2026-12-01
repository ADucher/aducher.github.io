# Club Cosmos

A Club Penguin-style hangout aboard the Cosmobile, a beat-up spaceship. Click to walk, chat with bubbles, visit the 4 rooms.

## Run it on your computer
The game uses JavaScript modules, so double-clicking `index.html` won't work. It needs a small local server:
- **VS Code:** install the "Live Server" extension, right-click `index.html` > *Open with Live Server*
- **or Python:** open a terminal in this folder and run `python -m http.server`, then go to http://localhost:8000

**Test multiplayer:** open the game in 2 or more tabs of the same browser. Each tab is a player.
**Test the waiting list:** open tabs with `?max=1` at the end of the address (e.g. `http://localhost:8000/?max=1`).

## Put it on your website
Copy this whole folder into your GitHub Pages repo as `cosmobile/`, commit, push.
It will be live at `archibaldducher.com/cosmobile/`.

## What's in v1
- Character select (click your own character to reopen it): name (9 characters, slur filter), guy / girl / bot, 3 skins or hulls, 3 hairs + bald, or 3 screens + screen off. Saved on the player's device.
- Chat bar and POSE button (stand, sit, sit back, turn) inside the game. Chat shows as white outlined text over the head and in the Ship Log.
- Computer / navigation / sheep windows can be dragged by their orange title bar. The look screen can be dragged by its top.

## Windoze sprites
Drop these PNGs into `assets/windoze/` and they replace the placeholders automatically:
`logo.png`, `load_block.png`, `wallpaper.png`, `taskbar.png`, `start_button.png`,
`desk_*.png` (desktop icons with labels), `icon_*.png` (start menu icons). Not used yet: SpaceNet logo, folders, mp3 file, warning, play/next.
Bunk sleeping sprite and Zs: `assets/props/`. Room window masks come from the magenta room versions (`rooms/mag/` in the build folder).
- Layout: square game; on PC it takes ~75% of the width with sidebars and slim top/bottom bars; on phones the chat bar sits right under the game so the keyboard has room.
- Hub, cafeteria, cockpit and bunks with your ChatGPT art. Walk behind the canteen counter, tables, chess table, railings and walls.
- White outline when you hover anything clickable (doors, computers, stools, beds, captain's chair, teleporter).
- Cockpit: walk out the bottom to go back to the hub. Hub teleporter: "Leaving ship, are you sure?" -> archibaldducher.com/games
- Click to walk, walk behind furniture, chat bubbles, name tags.
- Computers, stools, captain's chair and the 4 bunks are one person at a time. Bunks hide you under the red sheets.
- Windoze boots to a desktop with a Start menu > Power off. Navigation and Counting Sheep are placeholders.
- 9-player cap with a waiting list; after 2 min idle (only if people are waiting) a 1-min warning, then "thrown out of the ship for laziness".

## What's next
1. **Online multiplayer:** right now players only see each other inside the same browser. Real online play needs a free backend (Firebase, Supabase or PartyKit). Only `js/net.js` changes; the rest of the game is ready for it.
2. Room data (floors, click areas, cut-outs) lives in `assets/rooms/rooms.json`.
3. Windoze apps (music player, Starboard, files and System34), navigation map, sheep game, favicon (KOS icon).

## Files
- `js/config.js`: all the numbers (player cap, AFK timers, speed...)
- `js/net.js`: multiplayer layer (swap this for online play)
- `js/rooms.js`: room shapes, doors, furniture, click areas
- `js/sprites.js`: layered character drawing
- `js/overlays.js`: computer / navigation / sheep windows
- `js/moderation.js`: name filter word list
- `assets/sprites/`: character sheets (body + hair layers, TV robots)

## Windoze apps
- **MUSIC**: plays the songs listed in `TRACKS` in `js/config.js`. Put the .mp3 files in `assets/music/` (or link to files on your site) and add one line per song: `{ title: 'Song name', src: 'assets/music/song-name.mp3' },`
- **SPACENET**: crew message board, keeps the last 12 posts, swear words become ****. Posts are saved in each player's browser for now; they become shared for everyone once the online backend is connected.
- **FILES**: MUSIC (your songs, open = plays it), DOCUMENTS (empty), SYSTEM34 (open = no permission, delete = blue screen and you're kicked off the computer).
