/**
 * Implant reveal, OCCLUSAL view (owner's sequence, 2026-12-01): one continuous shot on the patient's real
 * occlusal photo.
 * 1 real photo → 2 background softly blurs; the patient's crown (anatomic: real occlusal surface + proper axial
 * walls) takes over invisibly → 3 the crown rises out of the mouth carrying the whole implant assembly →
 * 4 the assembly turns so the viewer sees it from the side → 5 explodes along the long axis → 6 handwritten labels →
 * 7 exact reverse: reassembles, turns back, descends into the photo, background sharpens → last frame == first.
 *
 * Shares the engine (GLB, crown build, labels) with ImplantReveal. The photo is never regenerated or retouched.
 */
import React, { useMemo } from "react";
import { AbsoluteFill, Easing, Img, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import {
  ANCHOR_Y, Assembly, CameraRig, Env, FOV, H, Label, W, r, rig, useModel,
  type ImplantRevealProps, type Part,
} from "./ImplantReveal";

export const IMPLANT_OCCLUSAL_FRAMES = 450; // 15 s @ 30 fps

export type ImplantOcclusalProps = ImplantRevealProps & {
  liftTo: { x: number; y: number }; // where the lifted assembly hangs (px)
  liftPxPerMm: number; // how big it gets once lifted (closer to the viewer)
  viewTiltDeg: number; // tilt once turned (90 = straight down the axis, 0 = side-on)
  viewSpinDeg: number; // extra turn about the long axis so it reads as 3D
  labelOffsets: Record<Part, { dx: number; dy: number; side?: "left" | "right" }>;
  /** Path-traced frames (scripts/blender/render_implant_occlusal.py): folder under public/ and which frames exist.
   *  Where present they replace the real-time zirconia/titanium; the exact-photo crown still handles the rest pose. */
  cycles?: { dir: string; frames: "all" | number[] };
};

export const implantOcclusalDefaults: ImplantOcclusalProps = {
  photo: "cases/implant-molar-2026-12/occlusal-final-916.jpg",
  model: "models/dhs-implant-assembly.glb",
  site: { x: 680, y: 1125 },
  pxPerMm: 26,
  axisDeg: 90, // once turned, the crown is up and the fixture points down
  tiltDeg: 90, // at rest: looking straight down the long axis
  spinDeg: 0,
  crownOutline: [
    [528, 1040], [540, 1010], [580, 1000], [620, 995], [660, 985], [700, 955], [730, 945], [760, 955], [780, 980],
    [800, 1010], [815, 1045], [825, 1080], [830, 1120], [835, 1160], [830, 1190], [820, 1230], [810, 1260], [790, 1290],
    [760, 1305], [720, 1310], [690, 1305], [660, 1300], [630, 1295], [600, 1285], [580, 1270], [565, 1245], [550, 1220],
    [540, 1190], [530, 1160], [525, 1120], [525, 1080],
  ],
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
  blur: [32, 80], unblur: [400, 440],
  takeover: [18, 28], crownOff: [440, 446],
  lift: [60, 125], land: [395, 432],
  turn: [112, 170], turnBack: [362, 402],
  explode: [170, 212], reseat: [334, 366],
  labels: [212, 232, 252, 272], labelsOut: [320, 332],
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Everything that moves, for frame f. Pure, so the Blender (Cycles) export uses exactly the same motion. */
export function occlusalState(p: ImplantOcclusalProps, f: number) {
  const lift = r(f, T.lift[0], T.lift[1], 0, 1, Easing.bezier(0.5, 0, 0.2, 1)) * (1 - r(f, T.land[0], T.land[1], 0, 1, Easing.bezier(0.6, 0, 0.3, 1)));
  const turn = r(f, T.turn[0], T.turn[1]) * (1 - r(f, T.turnBack[0], T.turnBack[1]));
  const explode = r(f, T.explode[0], T.explode[1], 0, 1, Easing.bezier(0.45, 0, 0.2, 1)) * (1 - r(f, T.reseat[0], T.reseat[1], 0, 1, Easing.bezier(0.5, 0, 0.3, 1)));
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
    spinDeg: p.spinDeg + p.viewSpinDeg * turn,
  };
  return { lift, turn, explode, blur, crownOn, labelFade, lit, pNow };
}

export const ImplantRevealOcclusal: React.FC<ImplantOcclusalProps> = (p) => {
  const f = useCurrentFrame();
  const model = useModel(p.model, p); // builds the patient's crown at rest (straight-down view)

  const { lift, explode, blur, crownOn, labelFade, lit, pNow: pState } = occlusalState(p, f);
  const pNow = useMemo(() => pState, [pState.site.x, pState.site.y, pState.pxPerMm, pState.tiltDeg, pState.spinDeg]); // eslint-disable-line react-hooks/exhaustive-deps
  const { dist, toScreen } = useMemo(() => rig(pNow), [pNow]);

  // the whole assembly travels with the crown; it is hidden under the crown until the turn shows it
  const cyclesFrame = p.cycles && (p.cycles.frames === "all" || p.cycles.frames.includes(f)) ? f : null;
  const show: Record<Part, number> = { Crown: crownOn, "Abutment screw": crownOn, Abutment: crownOn, "Implant fixture": crownOn };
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
        <Img src={staticFile(`${p.cycles!.dir}/f${String(cyclesFrame).padStart(4, "0")}.png`)} style={{ position: "absolute", width: W, height: H, opacity: lit }} />
      )}
      {(Object.keys(p.labelOffsets) as Part[]).map((part, i) => {
        const to = toScreen(part, ANCHOR_Y[part], explode);
        const o = p.labelOffsets[part];
        return <Label key={part} text={part} side={o.side ?? "left"} to={to} at={{ x: to.x + o.dx, y: to.y + o.dy }} start={T.labels[i]} fade={labelFade} />;
      })}
      <Img src={staticFile("brand/logo-white.png")} style={{ position: "absolute", top: 70, left: 60, width: 190, opacity: 0.92 }} />
      <div style={{
        position: "absolute", left: 60, bottom: 400, opacity: r(lift, 0.3, 0.8), fontFamily: "JetBrains Mono", fontSize: 22,
        letterSpacing: 2, color: "#F7F8F6", textTransform: "uppercase", textShadow: "0 1px 3px rgba(0,0,0,.7)",
      }}>Illustration · not to scale</div>
    </AbsoluteFill>
  );
};
