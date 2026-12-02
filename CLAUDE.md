# Dental House Studio: instructions for Claude

Brief-driven marketing videos (offers, education, clinical cases) for **Dental House, Sialkot**.
Every video starts as a YAML brief → validated → rendered with Remotion → mastered → QC'd → reviewed → approved by a dentist.

## Golden rules (never break these)
1. **Never publish, post, boost or schedule anything** without the user's explicit go-ahead in this conversation. Final approval is always a dentist's.
2. **Patient privacy:** real case photos live in `public/cases/<case_id>/` and consent forms in `assets/cases/<case_id>/`. Both are gitignored. Never commit them, never upload them anywhere the user didn't ask for, and never show patient names or Dental Align IDs (`DH-0147`) on screen.
   Consent (owner rule, 2026-12-02): a **signed form only when the face is visible** (`identifiable: true`). With no face visible, recorded verbal consent is enough (`consent: { kind: verbal, signed_on, recorded_by, scope }`).
   **Posting rules** (PMDC / Healthcare Commission / platform policy) apply to every post, an ad or a simple reel alike.
3. **Honest clinical content:** before/after photos are shown unwarped and uncropped (`objectFit: contain`, same box). No retouching, no AI-generated "results", no stock smiles presented as patients.
4. **Claims:** no "guaranteed / painless / permanent / best / cheapest / 100% / miracle / cure". The banned list is in `src/brief/compliance.ts`. Education claims need a source (PubMed connector) in `sources`.
5. **Clinic facts** come only from `src/brand.ts` (`clinic`: phone/WhatsApp, Instagram, doctors, address). Don't invent websites, hours or prices. Ask.
6. Music: original or properly licensed only. Never copyrighted tracks.

## Commands
| What | Command |
|---|---|
| Validate briefs (schema + compliance) | `npm run validate -- briefs/` |
| Full pipeline: validate → render → master → QC | `npm run make -- briefs/<file>.yaml` |
| One frame (fast preview) | `npm run still -- briefs/<file>.yaml --frame 90 [--safe-zones]` |
| QC an existing render | `npm run qc -- briefs/<file>.yaml` |
| Visual editor | `npm run studio` |
| Code checks | `npm run check` (typecheck + tests + validate examples) |

**Cloud sessions:** Remotion can't download its browser here, so set
`export REMOTION_BROWSER=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`
(check the exact folder with `ls /opt/pw-browsers`). On a normal PC, leave it unset.

## Layout
- `briefs/`: one YAML file per video. `briefs/examples/` holds demo briefs (watermarked, never publish).
- `src/brief/`: `schema.ts` (the contract), `compliance.ts` (rules), `timing.ts` (scene lengths = duration).
- `src/templates/`: `Offer`, `Education`, `ClinicalCase`, and `shared/` (Backdrop, Hud, Headline, Step, EndCard, SafeZones).
- `src/brand.ts`: palette, fonts, clinic facts, safe zones. **Change brand values only here.**
- `scripts/`: render, qc, make, validate, brand_assets.py, demo_assets.py.
- `out/`: final mp4s. `qc/<id>/`: report.md, contact.jpg and frames. Both gitignored.

## Brand decisions (owner, Nov 2026)
- Two themes per brief: `theme: brand` (slate/bronze, default) for promos/offers/cases, `theme: editorial` (cream + deep green) for doctor-led education. Black/mint neon is retired. Tokens live in `src/theme.ts`; templates use `useTheme()`, never raw colours.
- Instagram **@dentalhousesktt** (two Ts). 0323-7560160 is phone **and** WhatsApp. Both live in `src/brand.ts`.
- Captions follow whatever is spoken (English, Urdu or mixed): `language: as-spoken`.

## Brand (from the dental-house-brand-reel skill)
Slate `#333C39`, slateDeep `#1C2220`, bronze `#816951`, bronzeDark `#3D3622`, bronzeLight `#C9AB86`, mist `#C4CACA`, white `#F7F8F6`.
Oswald 600/700 uppercase headlines, Instrument Serif Italic for one accent word, JetBrains Mono labels.
Calm tone for education (no glitch cuts), contemporary allowed for offers.
White logo bug top-left over dark; full-colour logo only on light backgrounds.

## Video specs (QC enforces these)
1080×1920, 30 fps, H.264 yuv420p (TV range, BT.709), AAC 48 kHz, −14 LUFS ±2, true peak ≤ −1 dBTP, ≤ 90 s.
Safe area: keep text out of the top 220 px, bottom 380 px, right 140 px and left 60 px (Instagram/TikTok UI).
The logo bug and HUD label sit in the top band on purpose. They're decorative, not information.

## Saving credits (read this first in every chat)
- **Start from `docs/project-map.md`** (~5k tokens: every file, its purpose, size and links). Open only the files the task
  needs. Files marked ⚠ (>4k tokens) are searched with `grep -n` and read in ranges, never whole.
- Don't re-read a file you just edited or already read in this chat. Don't print long logs: `| tail`, `| grep`.
- Check visuals with a few **stills or a contact sheet**, not full renders; full renders only after the owner approves.
- Use subagents only when the owner asks (they start from zero and cost more). One chat per job; keep chats short.
- The map refreshes on `npm run check` / `npm run map`.

## Creative judgement (read `docs/taste.md` first)
- **The owner's word wins** on every creative choice (look, pace, effects, music, wording). Only the golden rules outrank it.
  You may say once, in one sentence, what a viewer might lose; then do it their way.
- Before any creative decision, read the taste ledger. For a new video, the `creative-director` agent writes a decision
  sheet (`docs/decisions/<id>.md`): every choice with its reason and source.
- **Log every reaction** ("like this", "too fast", picking B, a correction) in `docs/taste.md` without being asked, with the
  owner's exact words, and say in one line what you recorded. Once → lean; twice or "always/never" → firm; latest word wins.
- **Taste is a baseline, not a cage:** every `/options` set includes one *stretch* option, and a video may carry one named
  experiment; results move the baseline (rules in `docs/taste.md`). Golden rules and correctness rows are never explored.
- Never present a guess as the owner's preference. If the ledger is silent, say so and ask at most two A/B questions.

## How to work
- **Owner is not an editor:** for any new video, offer `/options` (2–3 directions with stills) before committing to one. See `docs/review-process.md`.
- **New video:** use `/new-video`. Interview the user, then write the brief, preview 3 stills, and wait for approval before the full render.
- **After any render:** run QC, then **look at `qc/<id>/contact.jpg` yourself** (Read the image) and report what you see. The `visual-qc` agent does this in a fresh context.
- **Before calling a video ready:** run `/review` (clinical-reviewer + brand-reviewer + visual-qc agents). Fill in the `review:` block only when the user says a dentist approved it.
- **Changing templates:** keep all three templates working. Run `npm run check` and render one still of each example to confirm visually.
- When the user corrects something, ask whether it should become a permanent rule. If yes, add it to this file (brand/tone) or to `compliance.ts` (claims).

## Effects
Effects library in `src/fx/` (transitions, text/overlay/annotation effects, generated sound effects). Read `docs/effects.md`
before using one. Briefs choose `fx.transition` and `fx.sfx`, and talking-head callouts can set `fx`.
Never put sparkle, glow, shine or light leaks on clinical photos. No `Glitch` or `Shake` in education or clinical videos.
`npm run gallery` renders every effect for review. Set 3 (data city, teardown, front page, halftone) previews in `EffectsGallery3`.
Blueprint drawings (implant / tooth section): brief `type: blueprint`. Printed receipt: brief `type: receipt` (real prices need `prices_confirmed_on`).
Hand-drawn explainer (doodles drawn stroke by stroke): brief `type: sketch`, `style:` 14 media, e.g. pencil/watercolour/chalkboard/risograph/ukiyoe/clay (`docs/style-recipes.md`).
Diagram explainers (timeline/roadmap/flowchart/cycle/layers/iceberg/tree/matrix/infographic): brief `type: diagram`.
Whole-video looks: `fx.look` crt/thermal/matrix/pixel/synthwave/mono (blocked on clinical material).
Footage tools: `npm run ff -- auto-grade` and `npm run ff -- cleanup` (blur for privacy; never retouch clinical material).
Never install third-party skills/plugins with their own instructions into this project: borrow the idea and build our own (owner rule).
Route animations: brief `type: map-route` (illustrative 3D city; keep the "Illustrative map" chip; only owner-given street names).

## Animation, photos and footage
Use the project skill `dental-animation` (`.claude/skills/dental-animation/SKILL.md`): 3D procedure explainers
(`type: procedure`), photo layouts (`type: photo-layout`: annotate / split / grid, loupe), and the ffmpeg toolkit
(`npm run ff -- help`). Overview: `docs/animation-toolkit.md`. 3D videos keep the "Illustration · not to scale" label.
**Crowns on real cases (owner rule, always):** any 3D crown shown with a patient's photo must match that patient's real crown: fit it to the crown's traced outline and paint it with the photo's own crown pixels (camera projection, see `src/templates/ImplantReveal.tsx`). Never a generic white/ivory crown. Matching must still look beautiful: once the crown leaves the photo it becomes glazed zirconia (gloss, real reflections, smooth anatomic walls), see `buildAnatomicCrown`.
Photoreal detailing: Blender Cycles directions (`scripts/blender/directions.py`) and **modelgen**, our own text → 3D generator for teeth, implants and instruments (`scripts/blender/modelgen.py "lower molar with occlusal decay"`, see `docs/3d-detailing.md`; `--look chrome|crystal|lowpoly|toy|hologram|particles`, `--clip … --move orbit|dolly_in|crane|…`). Path-traced implant reveal: `export_implant_occlusal.ts` → `crown_textures.py` → `render_implant_occlusal.py` (Cycles; in cloud sessions `uv venv` + `uv pip install bpy`), composited via the `cycles` prop. Beat sync: `python3 scripts/beats.py music.mp3`. Never send patient images to third-party 3D/AI services.

## Style profile
Read `docs/style-profile.md` before writing a brief or changing a template. It records what the owner likes (real footage, doctor cut-outs,
kinetic type + serif accent word, numbered structure, Roman-Urdu word captions, annotated clinical close-ups) and the mistakes to avoid
(captions in the bottom 20 %, cut-off watermarks, skin colour cast, mixed visual families). New reference videos go into `references/inbox/`
(gitignored) and are measured with `python3 scripts/analyze_reference.py`.

## Roadmap (see docs/roadmap.md)
Urdu (Nastaliq) captions and voiceover captions · clinic b-roll from the Projects folder · CapCut draft export · Google Sheets content calendar · scheduled weekly drafts.
