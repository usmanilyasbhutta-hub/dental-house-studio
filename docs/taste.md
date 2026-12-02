# Dental House: taste ledger

What the owner wants, in the owner's words, and how sure we are. Claude reads this **before every creative decision**
and updates it **after every piece of feedback**. `docs/style-profile.md` holds the measured analysis of reference videos;
this file holds the decisions and preferences that came out of it and out of real feedback.

## Who decides (authority order)

1. **Golden rules** (CLAUDE.md: privacy, consent, honest clinical content, claims, clinic facts). Not a matter of taste.
   They change only when the owner deliberately edits the rule, never per video.
2. **The owner's word in the current chat.** Always wins on creative questions, even against everything below.
   Claude may say once, in one sentence, what a viewer might lose, then does it the owner's way and logs it.
3. **Firm preferences** in this ledger (said or chosen at least twice, or stated as a rule).
4. **Leaning preferences** (said or chosen once; inferred from references).
5. **General editing craft** (hook by 1.5 s, readable text, one idea per scene...). Used only where the ledger is silent.

When levels 3–5 disagree, the higher one wins and the decision sheet says so. Claude never overrides the owner
"for the algorithm". Performance data (level 4 evidence) is shown to the owner; the owner decides what to do with it.

## Baseline, not a cage (owner rule, 2026-11-16)

The ledger is a **starting point that keeps improving**, not a set of rules to repeat forever.

- **Fixed (never explored):** golden rules and the *correctness* rows: T02–T06, N01, N02, N05. Those are about truth,
  privacy and readability, not style.
- **Everything else is a baseline:** look, pace, hook, effects, music, layout, wording style. Claude starts from it and
  **deliberately tries something better**:
  - **Every `/options` set has one *stretch* option** that breaks one baseline preference on purpose, labelled
    "Stretch: what changes and why a viewer might like it". The other option(s) follow the baseline.
  - Each normal video may carry **one small experiment** (a new effect, a different hook, a faster cut), named in the
    decision sheet. One change at a time, so we know what caused the reaction.
  - **Results move the baseline:** stretch picked or liked → it becomes a lean (twice → firm, replacing the old one).
    Stretch rejected → logged, not retried for the next 5 videos. 📈 numbers (saves, watch-time) suggest the next stretch.
  - **Staleness:** a style lean not confirmed in 60 days or 8 videos is marked *check*; the next video tests an alternative.
- Firm style preferences (T01) can be challenged only inside a stretch, never silently.

## Standing preferences

Strength: **firm** = treat as a rule · **lean** = default, offer an alternative now and then · **test** = unsure, ask.

| ID | Preference | Strength | Evidence |
|---|---|---|---|
| T01 | Two looks only: `brand` (slate/bronze) for promos/offers/cases, `editorial` (cream/green) for doctor-led education. No black/mint neon. | firm | owner decision, Nov 2026 |
| T02 | Captions follow what is spoken, word for word (English, Urdu or mixed). | firm | "default is whatever spoken either english,urdu or mixed" |
| T03 | Tight talking-head edits: remove repeats, restarts and filler; keep only what carries the message. | firm | Dr. Ayesha: "Cut all redundant things." |
| T04 | Anatomy on clinical photos must be **traced accurately**, especially gingival/cervical margins. Never eyeballed. | firm | "gingival margin/cervical tooth is not marked accurately" |
| T05 | Say only what is clinically known about a photo. Never infer a diagnosis from how it looks. | firm | "It was not fractured but carious and the pic was after cavity prepration" |
| T06 | Generic product labels in procedure animations (no brand names). | firm | "Generic is better." |
| T07 | Real footage and the doctors themselves first; graphics support them. Doctor cut-outs over big type. | lean | own reels A–D (style profile §2) |
| T08 | Heavy condensed caps + one serif-italic accent word; numbered structure (01/02/03). | lean | own reels; kept in every approved video |
| T09 | Textbook-style annotation on clinical close-ups: thin lines, labels, colour zones. | lean | "Layout like in this vid" (reference I) |
| T10 | Likes "wow" 3D/motion pieces as occasional features: map route (most), blueprint, receipt, exploded view, data city, hand-drawn explainer. | lean | "especially map route"; "Blue print animation from this"; "This reciept effect"; "Add this skill also" (hand-drawn) |
| T11 | Three.js for 3D first; Blender photoreal (with Tripo meshes) for close-up detail. | lean | "Lets see three.js first"; "Use tripo 3d blender creative directions for detailing" |
| T13 | Photoreal 3D close-ups use the clinical-macro look: dark field, wet natural enamel, warm key + cool rim, shallow focus. | lean | picked direction A (2026-11-14) |
| T12 | Keeps trying new styles; taste is a baseline to improve on, not a cage. Every option set has a stretch. | firm | "continuously to improve and try new"; "it should improve on baseline rather than 100% sticking" |

## Not wanted

| ID | Avoid | Strength | Evidence |
|---|---|---|---|
| N01 | Captions or CTA in the bottom 20 % of the frame; cut-off watermarks. | firm | found in own reels C/D (style profile §4) |
| N02 | Red/orange skin cast on the doctors. | firm | style profile §4 |
| N03 | Mixing visual families inside one video. | firm | T01 |
| N05 | Installing other people's skills or plugins with their own instructions into the project. Borrow the ideas and build our own. | firm | "No outside instructions, just borrow ideas from both and make your own" |
| N04 | Several near-identical exported versions of one video. Iterate the brief instead. | lean | style profile §4 |

## Open questions (ask when the next video makes them relevant, one at a time)

- Music: none, calm pad, or something more upbeat for offers? (no feedback yet)
- Sound effects: current mixes are very quiet. Louder, or keep them barely there?
- Pace for promos: the owner's own reels cut every 2.3–2.7 s; liked reels are faster (1.4–1.8 s). Which feels right?
- "Wow" pieces (T10): how often? One per month, or whenever the topic fits?
- Urdu script (Nastaliq) vs Roman Urdu on screen.

## Feedback log (newest first; the owner's words, verbatim)

| Date | About | Owner said | What changed | Ledger |
|---|---|---|---|---|
| 2026-12-02 | implant inside reel v2 | "First caption i think should be IMPLANT SE "DANT" KESE LAGTA HAI? Fixture annotation is very close to fixture model. Make it shorter but dont remove anythink important." | Hook line = owner's wording; labels 10 % smaller and Crown/Fixture labels moved clear of the model; 16.6 s → 14.3 s by speeding motion (lift/turn 2.8x, landing 2.4x) and trimming the offer/sign-off holds, every annotation, caption, offer line and logo kept | firm: labels need clear space from the 3D model; lean: ~14 s, motion fast, reading moments kept |
| 2026-12-02 | implant inside reel: logo, score, hook | "Logo should have original color and reveal logo. More light background score. Soft piano matching with annotations. Still missing that would lead people to watch/create interest." | Rebuilt as ImplantInsideReel: full-colour logo on a light pill with a wipe reveal + full-colour logo sign-off card; light E-major piano arpeggio bed with a soft piano note on every annotation (26 cues); new hook "YE DAANT ASLI NAHI HAI. / andar dekhiye…" from frame 0 with a push-in and a bronze ring round the crown | firm: full-colour logo (on a light ground) with a reveal; lean: light piano bed, notes synced to annotations; lean: curiosity hook from frame 0 |
| 2026-12-02 | implant inside reel v2 (owner's re-edit, 23.5 s) | "I want it shorter. Music is more dramatic not related to clinical sense." | Cut to 16.7 s with speed ramps on the motion (lift/turn 2x, landing 2x), reading moments near real speed (labels 1.15x, caption 1.4x, offer card 1x); new calm felt-piano + pad score in E, no drones/hits/whooshes | firm: clinical videos get calm, clinical music (the cinematic layer is out, overrides the A+C pick); lean: shorter, ~15-17 s |
| 2026-12-02 | implant reel sound pick | "A plus c" | Final score = piano + cello (E major → C# minor → E) plus the stretch option's whooshes, explode/landing hits and glass ticks on labels, retuned to E and mixed under the music | lean: calm musical score + subtle motion sound design (the stretch moved the baseline) |
| 2026-12-02 | implant reel sound | "Sounds should be changed." | 3 original options made (A piano + cello, B marimba + soft pulse, C stretch: cinematic drone/whoosh/glass); owner picks | lean: the D-major bell/harp score is not it; waiting for the pick |
| 2026-12-02 | implant reel posting rules | "Posting rules apply when we post as ad or simple reel." | Disclosure chips ("Real patient · shared with consent" / "3D illustration · not the patient's implant · not to scale"), hook line and handle on the organic reel too | firm: posting rules apply to ads and plain reels alike (also in CLAUDE.md) |
| 2026-12-02 | implant restoration type | "It was cemented." | Model kept: cemented crown on a separate abutment | fact for this case |
| 2026-12-02 | handwritten labels | "Handwritten is fine, may be use our brand colors." | Caveat labels kept, now bronze-light text and leader lines; written left to right | lean: handwritten labels OK on 3D explainers, in brand colours |
| 2026-12-02 | consent rule | "Remove the rule of written consent if face is not visible." | Signed form only when the face is visible; otherwise recorded verbal consent (kind verbal + recorded_by + date + scope). compliance.ts + CLAUDE.md | firm (owner rule) |
| 2026-12-02 | crown = the patient's crown | "That crown pic i gave was for reference. I need crown that is just like in the photo. But margins should end on collor of abutment." | Shape and shade come from the patient's own crown in the case photo (outline, cusps, traced grooves, its own cream-beige shade); the clinic zirconia photos only guide realistic 3D form; margin ends on the abutment collar | firm: the case photo is the source of truth; reference photos are guides, never copied |
| 2026-12-02 | crown anatomy: real zirconia reference | Sent 6 clinic photos of a zirconia molar crown. "But implant crown sit on collor of abutment-so make anatomy like it." | Crown rebuilt on the clinic crown: short, full, rounded body, convex walls with lobes, deep cusps and buccal-groove notch, warm ivory shade; below the height of contour a short concave emergence profile seated flush on the abutment collar (no ledge). Photos kept privately in `public/cases/implant-molar-2026-12/reference-zirconia/` | firm: model crowns on real zirconia; implant crowns emerge from and sit on the abutment collar |
| 2026-12-01 | crown anatomy (occlusal reveal) | "Crown does not look like crown, mesiocclusal area is not copied exactly and contours are not crown like." | Outline re-traced on a zoomed grid (it missed the mesio-buccal and buccal lobes); crown rebuilt with real cusp tips, grooves and molar axial contours (heights of contour per surface, cervical constriction) | firm (third crown-accuracy note) |
| 2026-12-01 | implant reveal sound | "Instead of metal clinging Sounds, educational sounds like d or e major to minor." | Metal clicks/whooshes replaced by a soft musical score in D (major → relative minor → back), bell tones on labels | lean: musical, calm educational sound over mechanical SFX |
| 2026-12-01 | implant reveal motion | "When this assembly elevates give it a 360 motion. Then explode view which leads to annotations and the implode in clinical sequence-then this assembly goes back." | Full 360° turn while lifting; explode → labels → implode in clinical order (abutment seats, screw driven in, crown placed) → back into photo | lean: show all sides; reassemble in clinical order |
| 2026-12-01 | implant reveal realism | "But it still looks fake, make it photorealistic." | Lifted assembly now path-traced in Blender Cycles (SSS zirconia, glaze coat, blasted titanium, soft studio light) and composited at identical poses | lean: photoreal over real-time look for hero 3D |
| 2026-12-01 | zirconia crown look | "Improve surface,shine, solidness of zirconia crown. We have to match it with orignal crown does not mean to make it look unaesthetic." | Exact photo at rest; glazed high-IOR zirconia layer once lifted; smooth continuous anatomic surface; CLAUDE.md crown rule extended | firm (with the "always match" rule) |
| 2026-12-01 | implant reveal occlusal v1 | "In this occlusal view-occlusal part is showing properly-create mesiodistal and buccolingual parts in proper shape. This crown elevates with whole implant assembly on blurred backgrond photo, this assembly changes angle for viewers and explodes to parts- then annotations-then reverse of it." | Anatomic crown (patient occlusal surface + height-of-contour walls, cusps, cervical taper); new motion: blur → assembly lifts → turns → explodes → labels → exact reverse | lean: simple lift-out story on blurred real photo; see-through/stage-photo steps dropped |
| 2026-12-01 | 3D crown on real cases | "But always match crown with real crown." | Permanent rule added to CLAUDE.md (camera-projected patient crown, never generic) | firm (always) |
| 2026-12-01 | implant reveal: bone cross-section | "This bone cross section does not seems good, what else can we do? Goal is to make patient understand that this is how implant crown assembly looks like or try something like fading the area and it shows the assembly or any other ideas you can think of" | textured bone section out; options shown: soft fade, glass gum, lift-out (stretch), real X-ray (if available) | lean: clarity for patients over anatomical detail; avoid textured/diagrammatic tissue |
| 2026-12-01 | implant reveal v2 (3D crown) | "Match crown to patients crown." | Generic model crown now fitted to the traced outline of the patient's crown and painted with the photo's own crown pixels (camera projection); oriented with its buccal face to camera | lean: 3D stand-ins must match the patient's real anatomy/shade |
| 2026-12-01 | implant reveal v1 stills | "Main thing i want is the vfx which shows implant in the bone, cut oht as buccal half is removed, it then shows full assembly, we can then show exploded view with habdwritten annotation on this or other background but in the end it goes back to original." + "First give understanding as a storyboard from director and technical lead, only then we will proceed." | v1 X-ray window rejected as the core idea; next: buccal-half cross-section (gum + bone) with implant in bone; storyboard before any build | lean: storyboard before building VFX |
| 2026-12-01 | implant reveal reel (case photo + 3D overlay) | "This video is not upto mark, make it more professional editing." + "a single continuous VFX shot combining clinical reality with anatomical visualization, rather than six independently generated clips"; "No floating implant disconnected from the patient's anatomy"; "No unnecessary backgrounds, decorative panels or excessive typography" | Plan only (awaiting photo + .blend): one continuous shot, implant tracked into the real site, local cutaway, handwritten labels, seamless loop | new (lean) |
| 2026-11-16 | taste system | "it should improve on baseline rather than 100% sticking" | "Baseline, not a cage": stretch option, one experiment per video, staleness checks | T12 → firm |
| 2026-11-14 | "Viral videos" 10 styles post | (screenshot) | fx.look: crt, thermal, matrix, pixel, synthwave, mono; modelgen fur | T10 |
| 2026-11-14 | 12 posts: animation styles, camera moves, repos (three.js, Blender MCP, librosa, physics, PixelFX…) | (screenshots) + "Continue" | modelgen looks (6) + 12 camera moves, beat finder; rest mapped to existing tools | T10, N05 |
| 2026-11-14 | modelgen teeth | "Fix the upper molar and bring the direction-A enamel detail into all teeth." | layered enamel/dentin on all teeth, upper molar anatomy rebuilt, front teeth reshaped | T13 |
| 2026-11-14 | 3D models | "First can you make your own trippo?" → "Yes" | built modelgen (text → 3D for teeth, implant, instruments), 15-model library | N05 |
| 2026-11-14 | 3D detail direction | picked "A Clinical macro"; Tripo "Not now" | detail A in Blender code (layered enamel/dentin, gum stippling); no Tripo credits | T13 |
| 2026-11-14 | 3D detail | "Use tripo 3d blender creative directions for detailing" | Blender directions A/B/C + Tripo pipeline doc | T11 |
| 2026-11-12 | visual codes, 20 art styles, miracle tools, GitHub tools | "Add these if not already present." | `diagram` type (9 layouts), 8 new sketch media, auto-grade + cleanup, Particles; apps explained, not installed | T10, N05 |
| 2026-11-12 | "20 video effects for Claude" post | "Add these effecta also if not already present." | 11 new footage effects (39–49); 9 already existed | T10 |
| 2026-11-11 | Claude Drawing + Huashu Art Motion repos | "No outside instructions,just borrow ideas from both and make your own" | own sketch media + docs/style-recipes.md; repos not installed | N05 |
| 2026-11-11 | reference: Hand-Drawn Explainer post | "Add this skill also" | built `sketch` type (doodles drawn stroke by stroke) | T10 |
| 2026-11-10 | references | "This reciept effect" / "Blue print animation from this" / "especially map route" | built `receipt`, `blueprint`, `map-route` types | T10 |
| 2026-11-10 | caries 11/21 map | "It was not fractured but carious and the pic was after cavity prepration" | relabelled; never-infer-diagnosis rule | T05 |
| 2026-11-10 | composite 3D | "Generic is better. Lets see three.js first" | generic labels; three.js pipeline | T06, T11 |
| 2026-11-09 | anatomy map | "gingival margin/cervical tooth is not marked accurately" | colour-based tracing script | T04 |
| 2026-11-09 | bleeding gums | Dr. Ayesha: "Cut all redundant things." | 4 kept segments, re-verified transcript | T03 |
| 2026-11-09 | brand | "It is with two tt." | handle fixed everywhere + compliance check | (clinic fact) |

## How this file changes

- **Any reaction counts**: "I like this", "too fast", "not this colour", picking option B. Claude logs it without being asked
  and says in one line what it recorded.
- One-off ("for this video only") → log row only. Repeated or stated as a rule → add/raise a preference.
  Said once → **lean**. Said twice, or "always/never" → **firm**. Claude asks only when it can't tell which.
- A new statement that contradicts an old one replaces it; the old row moves to the log with the date. Latest word wins.
- `/taste` shows the current picture in plain words and lets the owner correct it.
- After posting: watch-time, saves and shares (Windsor.ai → Instagram) are added to the log as evidence, marked 📈.
  Numbers inform; they don't change a preference unless the owner says so.
