# STRAND: New Meridian

**STRAND: New Meridian** is a 100% original 3D open-world superhero action-adventure game engineered specifically for ultra-low-end Android devices such as the **Samsung Galaxy A2 Core** (`1 GB RAM`, `Android 8.1 Oreo`, `ARMv7 / armeabi-v7a`, entry-level GPU).

Built with **Three.js**, **React**, **TypeScript**, and **Tailwind CSS**, it prioritizes 30–60 FPS smoothness, aggressive memory budgeting, landscape touchscreen ergonomics, and deep open-world freedom over bloated assets.

---

## Key Features

### 1. Connected Multi-Biome Open World
- **New Meridian Metropolis**: Downtown towers, Commercial neon plaza, Residential blocks, Industrial yards, parks, rooftops, bridges, police stations, safe houses, and enterable interiors.
- **Emerald Jungle**: Multi-tier canopy trees (web-swingable), rivers, waterfall cliffside, wildlife, abandoned ruins, and secret paths.
- **Sunstone Desert & Canyons**: Rolling dunes, canyon walls, desert outposts, hidden caverns, and vehicle runs.
- **Coral Beach, Ocean & Islands**: Shoreline, coral reefs, boats, underwater swimming & diving, schooling fish, and island secrets.
- **Subterranean Cave Network**: Underground tunnels, glowing crystal chambers, water pools, criminal hideouts, and boss arenas.

### 2. Hero Movement, Web-Swinging & Trick Shots
- Walk, sprint, double-jump, dodge-roll, block, wall-climb, wall-run, swim, and dive.
- **Strand / Web System**: Web Swing (buildings & jungle trees), Web Shot, Web Bullet, Web Grab & Throw, Web Pull, Web Trap, Web Stun, and Web Boom AoE.
- **Skill Trick Shots**: Mid-air chains, moving-target hits, environmental web strikes, and swing-combos awarding bonus XP, Credits, and combo multipliers.
- **Stealth & Takedowns**: Crouch stealth mode with enemy vision cones and silent rear takedowns.

### 3. Story Mode, Living World & Dual Reputation
- **7-Chapter Original Campaign**: Trackable via the dedicated **Story Mode** menu (`Title Screen -> Story Mode` or `Pause -> Story`).
- **3 Multi-Phase Bosses**: *Volt-Maw*, *Sand-Viper*, and *Abyssal Sovereign*.
- **Hero / Villain Alignment**: Every rescue, crime stop, takedown, or NPC emote shifts public perception and dialogue.
- **Dynamic Day/Night Cycle & Weather**: Bright daytime traffic/birds vs. neon-lit night patrols, elevated crime, and lightweight adaptive rain.

### 4. Social Emote Wheel, In-Game Radio & Photo Mode
- **Emote Wheel**: Perform *Wave*, *Celebrate*, *Salute*, or *Taunt* animations anytime. Triggering emotes near civilians, police, or street threats sparks unique contextual dialogue and Hero/Villain reputation shifts.
- **Dynamic In-Game Radio**: Procedural multi-genre synthesizer tracks that automatically shift by region and activity (*Meridian Synthwave*, *Emerald Pulse*, *Sunstone Acoustic*, *Coral Horizon*, *Abyssal Echo*, and *Turbo Drive FM* when piloting vehicles), with instant HUD & Audio Settings toggle.
- **Photo Mode**: Freeze the world from the Pause Menu, hide the HUD, adjust free camera zoom/FOV/angle, capture PNG screenshots, and save them straight to your device's local gallery.

### 5. Big Map, Live Mini Map & Landscape Controls
- **Live Mini Map**: Real-time radar displaying roads, biome terrain, nearby NPCs/enemies, active waypoints, and hero heading.
- **Interactive Big Map**: Full-world tactical overview with biome/mission filters, fast-travel safe houses, and custom waypoint placement.
- **Landscape Mobile Ergonomics**: One-tap landscape fullscreen lock and customizable touchscreen button clusters.

---

## Galaxy A2 Core (`1 GB RAM / ARMv7`) Optimization Architecture
- **Zero-Allocation Frame Loop**: Reusable `THREE.Vector3`, `THREE.Matrix4`, and `THREE.Color` scratch objects prevent garbage-collection stutters.
- **Tiny Procedural `CanvasTexture` Atlas**: `128×128` / `256×256` textures stay under ~15 MB VRAM instead of loading multi-megabyte image packs.
- **Composite Low-Poly 3D Rigs**: Stylized 3–12 part articulated models (`HeroRig`, NPCs, 5 Vehicles, Birds, Fish, Wildlife) with flat/Lambert shading and vertex colors.
- **Dynamic FPS Auto-Scaler**: Automatically scales pixel ratio (`0.55x–1.0x`), shadow quality, weather density, and NPC/wildlife draw distance if frame time spikes on entry-level GPUs.

---

## Building a Signed Android APK with `.keystore`

This repository includes `capacitor.config.json` and an automated GitHub Actions workflow at `.github/workflows/android-apk.yml` configured for:
- **Minimum SDK**: Android 8.1 Oreo (`minSdkVersion 27`)
- **ABI**: `armeabi-v7a` (ARMv7 32-bit for Samsung Galaxy A2 Core)
- **Orientation**: `sensorLandscape` with hardware acceleration and `largeHeap="true"`

### Step 1: Generate Your `.keystore` File Locally
Run `keytool` (included with JDK 17+) to create your release signing keystore. **Keep this file private and never commit it to Git.**

```bash
keytool -genkeypair -v \
  -keystore strand-release.keystore \
  -alias strand-key \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -storepass YOUR_STRONG_STORE_PASSWORD \
  -keypass YOUR_STRONG_KEY_PASSWORD \
  -dname "CN=STRAND New Meridian, OU=GameStudio, O=NewMeridian, L=City, ST=State, C=US"
```

### Step 2: Encode Your `.keystore` for GitHub Actions
Convert `strand-release.keystore` into a single-line base64 string:

```bash
# Linux / macOS
base64 -w 0 strand-release.keystore > keystore.base64.txt

# macOS (BSD base64)
base64 -i strand-release.keystore | tr -d '\n' > keystore.base64.txt
```

### Step 3: Add GitHub Repository Secrets
In your GitHub repository, open **Settings -> Secrets and variables -> Actions** and add:

| Secret Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Full contents of `keystore.base64.txt` |
| `KEYSTORE_PASSWORD` | Your `YOUR_STRONG_STORE_PASSWORD` |
| `KEY_ALIAS` | `strand-key` |
| `KEY_PASSWORD` | Your `YOUR_STRONG_KEY_PASSWORD` |

*(Delete `keystore.base64.txt` after pasting it into GitHub Secrets.)*

### Step 4: Trigger the APK Build
Push to `main`/`master` or open **Actions -> Build Signed Android APK -> Run workflow**.
The workflow compiles the Vite bundle, syncs Capacitor Android, applies `armeabi-v7a` + `minSdkVersion 27` + `sensorLandscape` settings, zipaligns, signs the APK with `apksigner` (v1 + v2 + v3), and uploads **`strand-new-meridian-armv7-signed.apk`** as a downloadable workflow artifact.

---

## Local Web Development

```bash
npm install
npm run dev
```

To verify TypeScript and production bundle output locally:

```bash
npm run lint
npm run build
```
