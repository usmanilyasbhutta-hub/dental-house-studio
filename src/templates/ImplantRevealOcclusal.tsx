/**
 * Implant reveal, OCCLUSAL view: one continuous shot looking down on the patient's real crown
 * (storyboard approved 2026-12-01).
 * 1 real photo → 2 gum fades + crown turns see-through (patient's crown, camera-projected) → 3 the gum dissolves
 * into the patient's real cover-screw photo (same site, hand-aligned) → 4 photo defocuses, the 3D view tips ~35°
 * → 5 parts rise along the long axis + handwritten labels → 6 reseat → 7 tips back, crown lands on the real crown →
 * 8 last frame == first frame.
 *
 * Shares the engine (GLB, crown projection, labels) with ImplantReveal. Photos are never regenerated or retouched;
 * the cover-screw photo is only rotated/scaled uniformly to line up with the neighbouring teeth.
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
  stagePhoto?: string; // the same site at an earlier stage, already aligned to `photo` (optional)
  orbitDeg: number; // how far the 3D view tips for the exploded view
  ghostRadius: number; // px: soft circle around the crown where the gum fades
  labelOffsets: Record<Part, { dx: number; dy: number; side?: "left" | "right" }>;
};

export const implantOcclusalDefaults: ImplantOcclusalProps = {
  photo: "cases/implant-molar-2026-12/occlusal-final-916.jpg",
  stagePhoto: "cases/implant-molar-2026-12/occlusal-coverscrew-aligned.jpg",
  model: "models/dhs-implant-assembly.glb",
  site: { x: 680, y: 1125 },
  pxPerMm: 26,
  axisDeg: 90, // when the view tips, the crown end rises up the screen
  tiltDeg: 90, // looking straight down the long axis
  spinDeg: 0,
  crownOutline: [
    [528, 1040], [540, 1010], [580, 1000], [620, 995], [660, 985], [700, 955], [730, 945], [760, 955], [780, 980],
    [800, 1010], [815, 1045], [825, 1080], [830, 1120], [835, 1160], [830, 1190], [820, 1230], [810, 1260], [790, 1290],
    [760, 1305], [720, 1310], [690, 1305], [660, 1300], [630, 1295], [600, 1285], [580, 1270], [565, 1245], [550, 1220],
    [540, 1190], [530, 1160], [525, 1120], [525, 1080],
  ],
  section: { halfWidth: 130, gumAbove: 70, belowApex: 140 }, // unused in this view
  look: "fade",
  orbitDeg: 75,
  ghostRadius: 250,
  labelOffsets: {
    Crown: { dx: 170, dy: -110 },
    "Abutment screw": { dx: -70, dy: -40, side: "right" },
    Abutment: { dx: 150, dy: -30 },
    "Implant fixture": { dx: -70, dy: -40, side: "right" },
  },
};

const T = {
  pushIn: [15, 110], pullOut: [400, 444],
  takeover: [45, 55], seeThrough: [55, 100], partsIn: [60, 100],
  stageIn: [115, 140], stageOut: [165, 188],
  dim: [185, 210], undim: [395, 420],
  orbit: [190, 235], orbitBack: [380, 410],
  explode: [225, 262], reseat: [362, 392],
  labels: [262, 282, 302, 322], labelsOut: [352, 364],
  ghostClose: [398, 425], partsOut: [395, 412], crownOff: [424, 434],
};

export const ImplantRevealOcclusal: React.FC<ImplantOcclusalProps> = (p) => {
  const f = useCurrentFrame();
  const model = useModel(p.model, p); // projects the patient's crown at the straight-down view (tilt 90°)

  const orbit = r(f, T.orbit[0], T.orbit[1]) * (1 - r(f, T.orbitBack[0], T.orbitBack[1]));
  const pNow = useMemo(() => ({ ...p, tiltDeg: p.tiltDeg - p.orbitDeg * orbit }), [p, orbit]);
  const { dist, toScreen } = useMemo(() => rig(pNow), [pNow]);

  const cam = r(f, T.pushIn[0], T.pushIn[1]) * (1 - r(f, T.pullOut[0], T.pullOut[1]));
  const ghost = r(f, T.seeThrough[0], T.seeThrough[1]) * (1 - r(f, T.ghostClose[0], T.ghostClose[1]));
  const stage = p.stagePhoto ? r(f, T.stageIn[0], T.stageIn[1]) * (1 - r(f, T.stageOut[0], T.stageOut[1])) : 0;
  const dim = r(f, T.dim[0], T.dim[1]) * (1 - r(f, T.undim[0], T.undim[1]));
  const explode = r(f, T.explode[0], T.explode[1], 0, 1, Easing.bezier(0.45, 0, 0.2, 1)) * (1 - r(f, T.reseat[0], T.reseat[1], 0, 1, Easing.bezier(0.5, 0, 0.3, 1)));
  const labelFade = 1 - r(f, T.labelsOut[0], T.labelsOut[1]);

  // crown: takes over invisibly (it is the patient's crown), turns see-through, steps aside for the real stage photo,
  // turns solid for the exploded view, and hands back to the photo at the end
  const crownOn = r(f, T.takeover[0], T.takeover[1], 0, 1) * (1 - r(f, T.crownOff[0], T.crownOff[1]));
  const see = r(f, T.seeThrough[0], T.seeThrough[1]) * (1 - r(f, T.dim[0], T.orbit[1]));
  const crownAlpha = crownOn * (1 - 0.55 * see) * (1 - stage);
  const parts = r(f, T.partsIn[0], T.partsIn[1]) * (1 - r(f, T.partsOut[0], T.partsOut[1])) * (1 - stage);
  const show: Record<Part, number> = { Crown: crownAlpha, "Abutment screw": parts, Abutment: parts, "Implant fixture": parts };

  const sc = 1 + 0.12 * cam;
  const stageT = `perspective(2400px) rotateX(${2 * cam}deg) scale(${sc})`;
  const bgFilter = dim > 0 ? `blur(${8 * dim}px) brightness(${1 - 0.45 * dim}) saturate(${1 - 0.3 * dim})` : undefined;
  const c = p.site;
  const soft = (rad: number) => `radial-gradient(circle ${rad}px at ${c.x}px ${c.y}px, #000 0%, #000 35%, transparent 100%)`;

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ transformOrigin: `${c.x}px ${c.y}px`, transform: stageT }}>
        <AbsoluteFill style={{ filter: bgFilter }}>
          <Img src={staticFile(p.photo)} style={{ width: W, height: H, objectFit: "cover" }} />
          {ghost > 0.001 && (
            <AbsoluteFill style={{ WebkitMaskImage: soft(p.ghostRadius), maskImage: soft(p.ghostRadius), opacity: ghost }}>
              <AbsoluteFill style={{ background: "#5a2f2c" }} />
              <Img src={staticFile(p.photo)} style={{ position: "absolute", width: W, height: H, filter: "blur(3px) saturate(.75) brightness(.9)", opacity: 0.42 }} />
            </AbsoluteFill>
          )}
          {stage > 0.001 && p.stagePhoto && (
            <AbsoluteFill style={{ WebkitMaskImage: soft(p.ghostRadius * 0.9), maskImage: soft(p.ghostRadius * 0.9), opacity: stage }}>
              <Img src={staticFile(p.stagePhoto)} style={{ width: W, height: H }} />
            </AbsoluteFill>
          )}
        </AbsoluteFill>
        {model && (crownAlpha > 0 || parts > 0) && (
          <ThreeCanvas width={W} height={H} style={{ position: "absolute", inset: 0 }} gl={{ antialias: true, alpha: true }} camera={{ fov: FOV, position: [0, 0, dist] }}>
            <CameraRig dist={dist} />
            <Env />
            <ambientLight intensity={0.25} />
            <directionalLight position={[-60, 120, 160]} intensity={2.2} />
            <directionalLight position={[120, -40, 60]} intensity={0.6} color={"#ffd9b0"} />
            <Assembly p={pNow} model={model} explode={explode} show={show} />
          </ThreeCanvas>
        )}
        {(Object.keys(p.labelOffsets) as Part[]).map((part, i) => {
          const to = toScreen(part, ANCHOR_Y[part], explode);
          const o = p.labelOffsets[part];
          return <Label key={part} text={part} side={o.side ?? "left"} to={to} at={{ x: to.x + o.dx, y: to.y + o.dy }} start={T.labels[i]} fade={labelFade} />;
        })}
      </AbsoluteFill>
      <Img src={staticFile("brand/logo-white.png")} style={{ position: "absolute", top: 70, left: 60, width: 190, opacity: 0.92 }} />
      <div style={{
        position: "absolute", left: 60, bottom: 400, opacity: ghost * labelFade, fontFamily: "JetBrains Mono", fontSize: 22,
        letterSpacing: 2, color: "#F7F8F6", textTransform: "uppercase", textShadow: "0 1px 3px rgba(0,0,0,.7)",
      }}>{stage > 0.5 ? "Real photo · same site, before the crown" : "Illustration · not to scale"}</div>
    </AbsoluteFill>
  );
};
