# Shadow Swap

A stealth heist with a story. The C++ program is the game engine and a tiny local web server; your browser draws it.

## Run (Windows, MinGW)
    g++ -std=c++17 -O2 main.cpp -o game -lws2_32
    .\game
Then open http://localhost:8080 (it opens by itself). Run it from the folder that contains `index.html`.

## Controls
- WASD / arrows: move      - Shift + direction: leap 2 tiles (over crates, chasms, guards)
- X: swap with your shadow - F: lamp   - C: pebble   - B: smoke bomb   - V: decoy   - H: hint (Umbra points to your goal)   - Z / Space: wait
- U / Backspace: undo last move (works after being caught too)   - R: restart   - L: levels   - M: sound   - G: difficulty (Easy / Normal / Hard)   - ? / F1: help   - Esc: pause
- Keys work on any keyboard layout (QWERTZ, Cyrillic, ...) and the numpad (8 4 6 2 move, 5 wait).
- What each difficulty changes is in `applyDifficulty()` near the top of `main.cpp`.

## Folders
- `main.cpp`  – game rules, guards, hounds, cameras, pathfinding, JSON API, file server
- `levels/`   – one `.txt` per level, loaded in filename order (legend is at the top of each file)
- `data/story.json` – all dialogue, ledger pages, comments and endings
- `js/story.js` – dialogue player; `js/game.js` – drawing, input, sound
- `css/style.css`, `index.html` – look and layout

## Making levels
Copy a file in `levels/`. Extra header lines: `smoke: 2` and `decoy: 1` set the gadgets you start with, and `theme: gallery` sets the look (mansion, gallery, vault, library, sentry, archive, manor).
Tiles: `B` crate, `~` chasm, `^` floor switch, `H` gate, `Z` hound, `s` smoke bomb pickup, `y` decoy pickup, `p` pebble bag, `L` ledger page (see the legend in each file).
Levels that can't be completed are skipped, with a message in the game window.

## Editing the story
Open `data/story.json`. Each line is `{"who":"wren","text":"..."}`; leave out `who` for narration.
Each level has `briefing`, `debrief` and a ledger `page`. Collect all the pages for the secret ending.