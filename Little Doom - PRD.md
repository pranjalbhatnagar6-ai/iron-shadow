# Little Doom: PRD.md

Note: use original names and art for the villain and heroes (for example, a masked tyrant called Lord Vexor) to avoid trademark issues with Marvel’s Doctor Doom and the Avengers.

## 1. Overview

Little Doom is a lightweight 3D endless-runner browser game. The player controls a masked, caped villain who runs forward through a ruined kingdom, dodging obstacles and fighting superheroes who rush in from the front. The goal is to reach the Cosmic Heart (Brahmand Hriday), a glowing artifact in the castle. When the player reaches it, a final cutscene shows the villain using its power to destroy Earth.

## 2. Goals

- Runs smoothly in a browser on mid-range laptops and phones.
- Total download size under 15 MB, initial load under 5 seconds.
- Shipped as a static build to upload on my gaming website.
- Playable on desktop (keyboard) and mobile (touch).

## 3. Target Platform

Modern browsers: Chrome, Edge, Firefox, Safari. Desktop and mobile.

## 4. Core Gameplay

- Camera: third person, behind and above the character.
- Movement: auto-run forward on three lanes. Left and right to switch lanes, up or space to jump, down to slide.
- Obstacles: broken pillars, fire pits, barriers.
- Enemies: superhero NPCs come from the front in waves. The player can dodge, jump over, or hit them with a basic energy blast on one button.
- Health bar, score (distance plus enemies defeated), and speed that increases over time.
- Pickups: health orbs and a temporary shield.
- Finish: after about 3 to 4 minutes, the castle appears and a final boss hero blocks the gate. Get past them to reach the Cosmic Heart.
- Ending: short cinematic. The heart glows, the camera pulls back, Earth cracks and explodes. Then a Play Again screen.

## 5. Levels

One long level in three zones: ruined city, bridge, castle courtyard. Each zone changes fog colour, lighting and obstacle style.

## 6. Art and Audio

- Low-poly 3D models in compressed GLB format.
- Reference images (villain, castle, and a reference 3D game) are for style only.
- Background music loop and sound effects for jump, hit, blast, pickup and the final explosion.

## 7. UI Screens

Main menu, how to play, HUD (health, score, distance), pause, game over, and ending screen.

## 8. Backend Features

- Save and fetch a top 10 leaderboard.
- Simple player name, no login at first.
- Basic anti-cheat: the server validates score limits.

## 9. Non-Goals (version 1)

No multiplayer, no accounts, no in-app purchases.

## 10. Success Criteria

60 FPS on a mid-range laptop, 30 FPS or better on an average phone. The game is fully completable and the leaderboard works.
