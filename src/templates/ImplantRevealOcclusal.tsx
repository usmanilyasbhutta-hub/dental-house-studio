/**
 * Implant reveal, OCCLUSAL view (owner's sequence, 2026-12-01): one continuous shot on the patient's real
 * occlusal photo.
 * 1 real photo → 2 background softly blurs; the patient's crown (anatomic: real occlusal surface + proper axial
 * walls) takes over invisibly → 3 the crown rises out of the mouth carrying the whole implant assembly, tipping to
 * the side and making one full 360° turn so every surface is seen → 4 explodes along the long axis →
 * 5 handwritten labels → 6 reassembles in clinical order (abutment seats on the fixture, abutment screw is driven
 * in, crown goes on) → 7 turns back, descends into the photo, background sharpens → last frame == first.
 * (Owner, 2026-12-01: "give it a 360 motion … implode in clinical sequence".)
 *
 * Shares the engine (GLB, crown build, labels) with ImplantReveal. The photo is never regenerated or retouched.
 */
import React, { useMemo } from "react";
import { AbsoluteFill, Easing, Img, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { clinic, colors } from "../brand";
import {
  ANCHOR_Y, Assembly, CameraRig, Env, FOV, H, Label, W, r, rig, useModel,
  type Explode, type ImplantRevealProps, type Part,
} from "./ImplantReveal";

export const IMPLANT_OCCLUSAL_FRAMES = 600; // 20 s @ 30 fps

export type ImplantOcclusalProps = ImplantRevealProps & {
  liftTo: { x: number; y: number }; // where the lifted assembly hangs (px)
  liftPxPerMm: number; // how big it gets once lifted (closer to the viewer)
  viewTiltDeg: number; // tilt once turned (90 = straight down the axis, 0 = side-on)
  viewSpinDeg: number; // extra turn about the long axis so it reads as 3D
  labelOffsets: Record<Part, { dx: number; dy: number; side?: "left" | "right" }>;
  /** Path-traced frames (scripts/blender/render_implant_occlusal.py): folder under public/ and which frames exist.
   *  Where present they replace the real-time zirconia/titanium; the exact-photo crown still handles the rest pose. */
  cycles?: { dir: string; frames: "all" | number[] };
  /** Logo, disclosure chips, hook and handle. Off when a wrapper (ImplantInsideReel) draws its own. */
  hud?: boolean;
  /** Plain-language second line under each label, e.g. Roman Urdu. */
  subLabels?: Partial<Record<Part, string>>;
  /** Drive the shot from a wrapper's time map (source frame), beyond this composition's own length. */
  frame?: number;
};

export const implantOcclusalDefaults: ImplantOcclusalProps = {
  photo: "cases/implant-molar-2026-12/occlusal-final-916.jpg",
  model: "models/dhs-implant-assembly.glb",
  site: { x: 680, y: 1125 },
  pxPerMm: 26,
  axisDeg: 90, // once turned, the crown is up and the fixture points down
  tiltDeg: 90, // at rest: looking straight down the long axis
  spinDeg: 0,
  // re-traced 2026-12-01 on a 2× gridded crop: includes the mesio-buccal and buccal lobes the first trace cut off
  crownOutline: [
    [524, 1040], [535, 1020], [560, 1005], [600, 1000], [640, 985], [670, 960], [690, 950], [705, 940], [730, 930],
    [760, 927], [790, 935], [815, 955], [830, 980], [837, 1005], [838, 1030], [850, 1040], [860, 1060], [867, 1090],
    [870, 1130], [867, 1160], [860, 1180], [855, 1205], [840, 1240], [820, 1265], [790, 1280], [750, 1295], [700, 1305],
    [650, 1310], [610, 1300], [580, 1275], [555, 1240], [535, 1200], [525, 1160], [519, 1105], [520, 1070],
  ],
  // lower molar, mesial up, buccal right: three buccal cusps (MB, DB, D) and two taller lingual cusps (ML, DL)
  crownCusps: [
    { x: 750, y: 1000, h: 2.0 }, { x: 800, y: 1110, h: 1.8 }, { x: 772, y: 1222, h: 1.4 },
    { x: 585, y: 1078, h: 2.3 }, { x: 595, y: 1200, h: 2.1 },
  ],
  // traced on a 2x gridded crop of the photo: central groove (mesial pit → central fossa → distal pit), the two
  // buccal grooves out to the buccal notches, and the lingual groove
  crownGrooves: [
    { pts: [[688, 985], [690, 1030], [693, 1075], [703, 1130], [708, 1185], [712, 1240]], d: 0.6 },
    { pts: [[703, 1125], [760, 1085], [830, 1050]], d: 0.4 },
    { pts: [[708, 1150], [790, 1165], [858, 1172]], d: 0.35 },
    { pts: [[700, 1130], [640, 1135], [560, 1140]], d: 0.3 },
  ],
  crownFacing: { buccal: [1, 0], mesial: [0, -1] },
  crownBuild: "anatomic",
  section: { halfWidth: 130, gumAbove: 70, belowApex: 140 }, // unused in this view
  liftTo: { x: 540, y: 820 },
  liftPxPerMm: 34,
  viewTiltDeg: 18,
  viewSpinDeg: 35,
  labelOffsets: {
    Crown: { dx: 200, dy: -60 },
    "Abutment screw": { dx: -90, dy: -40, side: "right" },
    Abutment: { dx: 170, dy: -30 },
    "Implant fixture": { dx: -90, dy: -40, side: "right" },
  },
};

const T = {
  blur: [32, 80], unblur: [545, 590],
  takeover: [18, 28], crownOff: [590, 596],
  lift: [60, 130], land: [520, 565],
  turn: [95, 160], turnBack: [480, 530],
  spin: [95, 215], // one full turn about the long axis while it rises
  explode: [222, 262],
  labels: [262, 278, 294, 310], labelsOut: [396, 406],
  // clinical order: abutment onto the fixture, abutment screw driven home (it turns as it threads in), then the crown
  seatAbutment: [408, 432], seatScrew: [430, 470], screwTurns: [440, 470], seatCrown: [470, 496], centre: [408, 496],
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const SEAT = Easing.bezier(0.5, 0, 0.3, 1);

/** Everything that moves, for frame f. Pure, so the Blender (Cycles) export uses exactly the same motion. */
export function occlusalState(p: ImplantOcclusalProps, f: number) {
  const lift = r(f, T.lift[0], T.lift[1], 0, 1, Easing.bezier(0.5, 0, 0.2, 1)) * (1 - r(f, T.land[0], T.land[1], 0, 1, Easing.bezier(0.6, 0, 0.3, 1)));
  const turn = r(f, T.turn[0], T.turn[1]) * (1 - r(f, T.turnBack[0], T.turnBack[1]));
  const spin = r(f, T.spin[0], T.spin[1], 0, 1, Easing.bezier(0.45, 0, 0.35, 1));
  const out = r(f, T.explode[0], T.explode[1], 0, 1, Easing.bezier(0.45, 0, 0.2, 1));
  const seat = (w: number[]) => out * (1 - r(f, w[0], w[1], 0, 1, SEAT));
  const explode: Explode = {
    parts: { "Implant fixture": out, Abutment: seat(T.seatAbutment), "Abutment screw": seat(T.seatScrew), Crown: seat(T.seatCrown) },
    centre: out * (1 - r(f, T.centre[0], T.centre[1])),
    screwTurn: -2 * Math.PI * 3 * r(f, T.screwTurns[0], T.screwTurns[1], 0, 1, Easing.bezier(0.3, 0, 0.6, 1)), // 3 whole turns
  };
  const blur = r(f, T.blur[0], T.blur[1]) * (1 - r(f, T.unblur[0], T.unblur[1]));
  const crownOn = r(f, T.takeover[0], T.takeover[1]) * (1 - r(f, T.crownOff[0], T.crownOff[1]));
  const labelFade = 1 - r(f, T.labelsOut[0], T.labelsOut[1]);
  // zirconia lighting comes on as the crown leaves the photo, and goes back to the exact photo before it lands
  const lit = r(f, T.lift[0] + 5, T.lift[0] + 45) * (1 - r(f, T.land[0], T.land[0] + 28));

  const pNow: ImplantOcclusalProps = {
    ...p,
    site: { x: mix(p.site.x, p.liftTo.x, lift), y: mix(p.site.y, p.liftTo.y, lift) },
    pxPerMm: mix(p.pxPerMm, p.liftPxPerMm, lift),
    tiltDeg: mix(p.tiltDeg, p.viewTiltDeg, turn),
    spinDeg: p.spinDeg + p.viewSpinDeg * turn + 360 * spin, // a whole turn ends where it began
  };
  return { lift, turn, explode, blur, crownOn, labelFade, lit, pNow };
}

export const ImplantRevealOcclusal: React.FC<ImplantOcclusalProps> = (p) => {
  const cur = useCurrentFrame();
  const f = p.frame ?? cur;
  const model = useModel(p.model, p); // builds the patient's crown at rest (straight-down view)

  const { lift, explode, blur, crownOn, labelFade, lit, pNow: pState } = occlusalState(p, f);
  const pNow = useMemo(() => pState, [pState.site.x, pState.site.y, pState.pxPerMm, pState.tiltDeg, pState.spinDeg]); // eslint-disable-line react-hooks/exhaustive-deps
  const { dist, toScreen } = useMemo(() => rig(pNow), [pNow]);

  // the whole assembly travels with the crown; it is hidden under the crown until the turn shows it
  const cyclesFrame = p.cycles && (p.cycles.frames === "all" || p.cycles.frames.includes(f)) ? f : null;
  const hidden = crownOn * (1 - r(f, 556, 566)); // the implant parts never show over the real crown once it has landed
  const show: Record<Part, number> = { Crown: crownOn, "Abutment screw": hidden, Abutment: hidden, "Implant fixture": hidden };
  // warm the zirconia toward the photo's crown near both swaps, so the tone change is gradual
  const warm = Math.max(1 - r(f, 67, 130), r(f, 495, 547));
  const bgFilter = blur > 0 ? `blur(${14 * blur}px) brightness(${1 - 0.4 * blur}) saturate(${1 - 0.25 * blur})` : undefined;
  const crownPath = "M" + p.crownOutline.map(([x, y]) => `${x},${y}`).join(" L") + " Z";
  const gone = r(lift, 0.02, 0.25, 0, 1); // once the crown has left, its place in the (blurred) photo fills in

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ filter: bgFilter, transform: `scale(${1 + 0.04 * blur})` }}>
        <Img src={staticFile(p.photo)} style={{ width: W, height: H, objectFit: "cover" }} />
        {gone > 0 && (
          <AbsoluteFill style={{ clipPath: `path('${crownPath}')`, opacity: gone }}>
            <Img src={staticFile(p.photo)} style={{ width: W, height: H, filter: "blur(30px) brightness(.8)", transform: "scale(1.15)", transformOrigin: `${p.site.x}px ${p.site.y}px` }} />
          </AbsoluteFill>
        )}
      </AbsoluteFill>
      {model && crownOn > 0 && (
        <ThreeCanvas width={W} height={H} style={{ position: "absolute", inset: 0, opacity: cyclesFrame !== null ? 1 - lit : 1 }} gl={{ antialias: true, alpha: true }} camera={{ fov: FOV, position: [0, 0, dist] }}>
          <CameraRig dist={dist} />
          <Env />
          <ambientLight intensity={0.25} />
          <directionalLight position={[-60, 120, 160]} intensity={2.2} />
          <directionalLight position={[120, -40, 60]} intensity={0.6} color={"#ffd9b0"} />
          <Assembly p={pNow} model={model} explode={explode} show={show} lit={cyclesFrame !== null ? 0 : lit} />
        </ThreeCanvas>
      )}
      {cyclesFrame !== null && lit > 0.001 && (
        <Img src={staticFile(`${p.cycles!.dir}/f${String(cyclesFrame).padStart(4, "0")}.png`)} style={{ position: "absolute", width: W, height: H, opacity: lit, filter: warm > 0 ? `sepia(${0.28 * warm}) saturate(${1 + 0.15 * warm})` : undefined }} />
      )}
      {(Object.keys(p.labelOffsets) as Part[]).map((part, i) => {
        const to = toScreen(part, ANCHOR_Y[part], explode);
        const o = p.labelOffsets[part];
        return <Label key={part} text={part} sub={p.subLabels?.[part]} side={o.side ?? "left"} to={to} at={{ x: to.x + o.dx, y: to.y + o.dy }} start={T.labels[i]} fade={labelFade} frame={f} />;
      })}
      {p.hud !== false && <>
      <Img src={staticFile("brand/logo-white.png")} style={{ position: "absolute", top: 70, left: 60, width: 190, opacity: 0.92 }} />
      <Chip opacity={1 - r(lift, 0.05, 0.3)}>Real patient · shared with consent</Chip>
      <Chip opacity={r(lift, 0.3, 0.8)}>3D illustration · not the patient's implant · not to scale</Chip>
      <Hook f={f} />
      <Handle f={f} />
      </>}
    </AbsoluteFill>
  );
};

const mono: React.CSSProperties = {
  position: "absolute", left: 60, fontFamily: "JetBrains Mono", fontSize: 22, letterSpacing: 2,
  color: "#F7F8F6", textTransform: "uppercase", textShadow: "0 1px 3px rgba(0,0,0,.7)",
};
const Chip: React.FC<{ opacity: number; children: React.ReactNode }> = ({ opacity, children }) =>
  opacity > 0.001 ? <div style={{ ...mono, bottom: 400, opacity }}>{children}</div> : null;

/** Mute-proof hook over the real photo, gone before the blur starts (kept clear of the crown). */
const Hook: React.FC<{ f: number }> = ({ f }) => {
  const o = r(f, 2, 10) * (1 - r(f, 58, 70));
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 60, right: 140, top: 250, opacity: o, transform: `translateY(${(1 - r(f, 2, 14)) * 18}px)`,
      fontFamily: "Oswald", fontWeight: 700, fontSize: 84, lineHeight: 1.02, color: "#F7F8F6", textTransform: "uppercase",
      textShadow: "0 3px 14px rgba(28,34,32,.8)" }}>
      What's <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, textTransform: "none", color: colors.bronzeLight, fontSize: 96 }}>inside</span>
      <br />an implant tooth?
    </div>
  );
};

/** Clinic handle and phone (from src/brand.ts) while the assembly settles back; gone again before the loop point. */
const Handle: React.FC<{ f: number }> = ({ f }) => {
  const o = r(f, 500, 515) * (1 - r(f, 575, 590));
  if (o <= 0) return null;
  return (
    <div style={{ ...mono, bottom: 440, opacity: o, fontSize: 26, color: colors.bronzeLight }}>
      {clinic.instagram} · Call / WhatsApp {clinic.phone}
    </div>
  );
};
