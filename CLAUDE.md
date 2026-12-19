# ONION GUARD: 3D Cyber Defense

3D browser tactical defence game teaching Cisco Cybersecurity Essentials 3.0, Modules 11 and 12.
Judges play it alone from a GitHub Pages link. Criteria: **concept accuracy** and **interactivity**.

## Rules
- **Accuracy: slides first.** Source of truth is `reference/Cybersecurity_Week_4.pdf` (page number = slide number).
  No invented security behaviour. Log every simplification in `docs/CONCEPT_AUDIT.md`.
- **Never commit `reference/`.** The slides are Cisco material. Do not copy slide wording into the game at length.
- **Concept text lives in `src/data/concepts.ts`** (id, slide, EN/BM name and takeaway). UI reads it from there.
  Every badge, breach toast and debrief line shows its slide number, e.g. `Slide 16 · Diversity`.
- **Text limit:** max 12 words per string (cards: 10 for effect and takeaway). `scripts/check-words.ts` fails the build.
- **Modern Three.js only:** ES imports from `three` and `three/addons/...`; `BufferGeometry`;
  `renderer.outputColorSpace = THREE.SRGBColorSpace`; `.dispose()` on every scene reset.
- **Performance:** `InstancedMesh` for packets and particles; pixel ratio `Math.min(devicePixelRatio, 2)`; light shadows.
  Must stay smooth on integrated graphics.
- **Scope tiers:** finish every MUST before any SHOULD. STRETCH only when all SHOULD items are done and tested.
- **Verify** after each phase: `npx tsc --noEmit && npm run build && npm test`. Fix every error before continuing.
- **No backend, no personal data.** Results stay in `localStorage`; CSV export is manual.
- Never say the honeypot "trapped" an attacker: it lures, logs and distracts (Slide 134).
- Never call WEP "plaintext": the slides describe it as weak encryption (Slide 78).

## Architecture
- `src/game/` pure simulation, no DOM and no Three.js, so `tests/` can play whole campaigns headlessly.
- `src/data/` arena graph, waves, upgrades, concepts, quiz, cards.
- `src/engine/` Three.js rendering. Reads game state, never changes it.
- `src/ui/` DOM HUD and overlays. Calls game actions, listens to game events.
- `src/i18n/` EN/BM strings. Acronyms (SSH, VLAN, DMZ, UPS, STP) stay in English in BM.
