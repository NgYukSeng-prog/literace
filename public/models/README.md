# Drop-In 1:1 `.glb` 3D Car Models

LiteRace automatically probes `./models/<car-id>.glb` (relative to `BASE_URL`, so GitHub Pages `/literace/models/...` works out of the box).

When a `.glb` file is present, `modelLoader.ts` automatically:
1. Loads the model (with Draco decompression support).
2. Normalizes scale to the car's exact real-life length in meters (`src/data/cars.ts`).
3. Grounds tires flush on the asphalt at `y = 0`.
4. Applies `PMREMGenerator` / `RoomEnvironment` studio reflections.
5. Binds spinning wheel nodes (matching `wheel`, `tire`, or `rim` in node name).
6. Attaches your live editable Malaysian license plate.

If no `.glb` is present for a car, LiteRace seamlessly uses its sculpted clearcoat procedural 3D builder with model-specific `1024×512` front/rear fascia textures.

## Example Filenames
- `proton-s70-rs.glb` — Proton S70 1.5T RS (Sportline)
- `proton-s70-na.glb` — Proton S70 1.5 NA
- `perodua-myvi-15.glb` — Perodua Myvi 1.5 AV
- `perodua-kancil-660t.glb` — Perodua Kancil 660 Turbo
- `nissan-almera-10t.glb` — Nissan Almera 1.0 Turbo (VLT)
- `honda-civic-fl5.glb` — Honda Civic Type R (FL5)
- `toyota-hilux-grs.glb` — Toyota Hilux 2.8 GR Sport
- `byd-seal-perf.glb` — BYD Seal Performance AWD
- `hyundai-ioniq-5-n.glb` — Hyundai Ioniq 5 N
