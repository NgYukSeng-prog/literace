# LiteRace — Cross-Platform Malaysian Car Racing & Tuning

**Crafted by LiteWork Group** · `group.litework@gmail.com`

A zero-backend, procedural 3D Malaysian car racing and tuning web game built with **Vite + React 19 + TypeScript (`strict`) + Tailwind CSS + Three.js + Web Audio API**. Designed for **PC, iPad (Portrait & Landscape), and Mobile (iOS Safari & Android Chrome)** with full PWA `Add to Home Screen` support.

## Features
- **42 Authentic Malaysian Cars** across 7 procedural 3D body silhouettes (`kei`, `hatchback`, `sedan`, `fastback`, `suv`, `mpv`, `pickup`):
  - **15 National Cars** (Perodua Kancil 660T, Axia, Bezza, Myvi 1.5, Ativa, Alza; Proton Saga i-GT, Persona, Iriz, S70 NA, S70 1.5T RS, X50, X70 AWD, Wira 1.8 GSR, Satria Neo R3)
  - **15 JP / CN / Continental Petrol, Hybrid & Diesel Cars** (Almera 1.0T, City, City e:HEV, Civic FE, Type R FL5, Vios, Yaris, GR Yaris, GR Corolla, Hilux 2.8 GR-S, Mazda 3, Omoda 5, Jaecoo J7, J7 PHEV, Golf GTI Mk8)
  - **12 Electric Vehicles** (Proton e.MAS 5 RWD, Perodua QV-E, e.MAS 7, BYD Dolphin, Atto 3, Seal AWD, Sealion 7, Tesla Model 3/Y Perf, Smart #1 Brabus, Zeekr X, Hyundai Ioniq 5 N with simulated 8-speed N e-Shift)
- **Deep Tuning & Live SVG Dyno Lab:** CC swaps (`660–3,000 cc`), Forced Induction (`NA`, `Single Turbo`, `Twin Turbo`, `Supercharger`, `0.0–2.4 bar`), Hybrid E-Launch, EV motor kW upgrades (`+0–150 kW`), AWD conversions, Tires, Weight Reduction, Paint & custom Malaysian license plates, and **Free Play (Unlock All 42 Cars)**.
- **Selectable Engine & Exhaust Sound System:** 6 ICE/Diesel/Hybrid profiles (`Stock OEM`, `VTEC Screamer`, `Straight-Pipe Pops & Bangs`, `Big Turbo Flutter "Stututu"`, `Deep V6 / Boxer Rumble`, `Turbodiesel Spool`) + 3 EV profiles (`Stealth Silent`, `Hyper-EV Turbine`, `N-Active Synthetic Exhaust`) with interactive **`HOLD TO REV`** pedal & live 3D exhaust flames.
- **4 Playable Modes:**
  1. **Highway + Tolls (PLUS / Karak):** AI traffic (lorries, buses, flashing Myvis/Hiluxes), 4-lane color-coded **Touch 'n Go Toll Plazas** (`MYRFID ≤50`, `SmartTAG ≤30`, `TnG Card ≤12 + Tap`, `BAKI TIDAK MENCUKUPI` blocked lane), TnG eWallet, R&R refuel/DC fast-charge & AES camera traps.
  2. **0–100 km/h:** Green RPM Launch Control & `0.000s` precision telemetry (plus optional `0–200 km/h`).
  3. **Quarter Mile (402m):** Christmas Tree lights, Red Light Foul detection, and Head-to-Head drag vs **any of the 42 cars**.
  4. **Sepang Circuit:** 2-Lap Time Attack with stylized lotus-leaf grandstand canopy, FIA kerbs, gravel traps, toggleable dynamic racing line, sector splits, and SVG minimap.

## Controls
- **PC Keyboard:** `W`/`↑` Gas · `S`/`↓` Brake · `A`/`D` or `←`/`→` Steer · `Space` Launch / Boost / Surge · `Shift`/`E` Shift Up · `Ctrl`/`Q` Shift Down · `T` Tap TnG Card · `C` Camera · `P`/`Esc` Pause · `R` Rev in Garage
- **Phone / iPad:** Multi-touch thumb zones with optional **Virtual Steering Wheel** in Settings.

## Local Development & Testing on Phone/iPad
```bash
npm install
npm run dev:host   # Exposes local LAN URL for iPhone / iPad Safari testing
npm run typecheck
npm test
npm run build
npm run build:gh-pages
```

## GitHub Pages Deployment (`NgYukSeng-prog/literace`)
Push to `main`—[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) automatically checks types, runs tests, builds with `--mode gh-pages` (`base: '/literace/'`), and publishes `dist/`.
