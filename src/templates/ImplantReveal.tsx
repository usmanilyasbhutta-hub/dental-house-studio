/**
 * Implant reveal: ONE continuous shot on a real clinical photo.
 * photo → camera move (2.5D, the photo's own pixels) → local cutaway over the implant crown →
 * the owner's Blender implant assembly (GLB) registered at the site → explode along the long axis →
 * handwritten labels → reassemble → cutaway closes → last frame == first frame (seamless loop).
 *
 * Honesty: the photo is never regenerated or retouched. Outside the cutaway it is untouched; inside it
 * is only darkened (an X-ray style window). The 3D is labelled "Illustration · not to scale".
 */
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Easing, Img, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { colors, video } from "../brand";

export const IMPLANT_REVEAL_FRAMES = 360; // 12 s @ 30 fps

export type ImplantRevealProps = {
  photo: string; // public/ path of the clinical photo (1080×1920)
  model: string; // public/ path of the GLB
  /** Registration of the model on the photo (tuned by eye against stills). */
  site: { x: number; y: number }; // pixel where the crown centre sits
  pxPerMm: number;
  axisDeg: number; // screen angle of the crown→apex axis (0 = pointing right, +ve = clockwise/down)
  tiltDeg: number; // how far the crown end tips toward the camera
  crown: { rx: number; ry: number; rot: number }; // ellipse around the real crown (px)
  window: { rx: number; ry: number; along: number }; // cutaway ellipse (px); along = centre shift toward apex
};

/** Case implant-molar-2026-12: buccal photo of the finished implant crown (photo is gitignored). */
export const implantRevealDefaults: ImplantRevealProps = {
  photo: "cases/implant-molar-2026-12/buccal-final.jpg",
  model: "models/dhs-implant-assembly.glb",
  site: { x: 365, y: 968 },
  pxPerMm: 22,
  axisDeg: 36,
  tiltDeg: 50,
  crown: { rx: 85, ry: 135, rot: 0 },
  window: { rx: 270, ry: 270, along: 110 },
};

const W = video.width;
const H = video.height;
const FOV = 20;
const XRAY = "saturate(.45) brightness(.7) contrast(1.05)";
const TISSUE = "blur(26px) saturate(.45) brightness(.62)"; // under the crown once the 3D crown takes over
const io = Easing.bezier(0.65, 0, 0.35, 1);
const out = Easing.bezier(0.16, 1, 0.3, 1);
const r = (f: number, a: number, b: number, from = 0, to = 1, e = io) =>
  interpolate(f, [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });

/** Timeline (frames). Everything returns to frame-0 state by T.end so the reel loops. */
const T = {
  pushIn: [12, 84], pullOut: [292, 346],
  winOpen: [40, 82], winClose: [312, 344],
  parts: [56, 88], crownSwapIn: [92, 102], crownSwapOut: [306, 316],
  explode: [102, 150], reseat: [272, 306],
  labels: [150, 172, 194, 216], write: 20, labelsOut: [262, 274],
  end: 360,
};

// Part offsets along the long axis when exploded (mm, model +Y = toward the crown).
const PARTS = ["Crown", "Abutment screw", "Abutment", "Implant fixture"] as const;
type Part = (typeof PARTS)[number];
// Clearances: abutment top 14.6, screw 7.1–12.7, crown base 11.3 (mm, assembled).
const EXPLODE: Record<Part, number> = { Crown: 14.5, "Abutment screw": 11.5, Abutment: 3, "Implant fixture": 0 };
// Point on each part (model space, mm, after its own node offset) that its leader line touches.
const ANCHOR_Y: Record<Part, number> = { Crown: 14.5, "Abutment screw": 10.5, Abutment: 12.0, "Implant fixture": 4.5 };
const ANCHOR_Y_CROWN_MID = 14; // model point placed on the photo's crown centre

/** Builds the same transform chain the 3D scene uses, so labels can be projected in 2D. */
function rig(p: ImplantRevealProps) {
  const dist = H / p.pxPerMm / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  const cam = new THREE.PerspectiveCamera(FOV, W / H, 1, 2000);
  cam.position.set(0, 0, dist);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const site = new THREE.Vector3((p.site.x - W / 2) / p.pxPerMm, -(p.site.y - H / 2) / p.pxPerMm, 0);
  // outer: position at site, spin in screen plane; mid: tip toward camera; inner: shift so crown-mid is the pivot
  // model +Y must point from apex to crown, i.e. opposite to the screen axis (crown→apex).
  const screenUp = THREE.MathUtils.degToRad(-(p.axisDeg + 180)); // direction of model +Y on screen (y up)
  const outer = { position: site, rotZ: screenUp - Math.PI / 2 };
  const tilt = THREE.MathUtils.degToRad(p.tiltDeg);
  const toScreen = (part: Part, y: number, explode: number) => {
    const o = new THREE.Object3D();
    o.position.copy(outer.position);
    o.rotation.z = outer.rotZ;
    const m = new THREE.Object3D();
    m.rotation.x = tilt; // +Y tips toward +Z (camera)
    o.add(m);
    const v = new THREE.Vector3(0, y - ANCHOR_Y_CROWN_MID + EXPLODE[part] * explode, 0);
    o.updateMatrixWorld(true);
    m.localToWorld(v);
    v.project(cam);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  };
  return { dist, outer, tilt, toScreen };
}

const useModel = (src: string) => {
  const [scene, setScene] = useState<THREE.Group | null>(null);
  const [handle] = useState(() => delayRender("load implant GLB"));
  useEffect(() => {
    new GLTFLoader().load(
      staticFile(src),
      (g) => {
        // The file is authored in mm under a root node scaled 0.001; work in mm.
        const root = g.scene.getObjectByName("Crown")!.parent as THREE.Group; // the node holding the four parts
        root.removeFromParent();
        root.scale.setScalar(1);
        root.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.transparent = true;
            // match the patient's real crown shade (sampled from the photo) so the swap is invisible
            if (mesh.name === "Crown") {
              mat.color.setRGB(196 / 255, 166 / 255, 124 / 255, THREE.SRGBColorSpace);
              mat.roughness = 0.42;
              mat.envMapIntensity = 0.6;
            }
            mesh.material = mat;
          }
        });
        setScene(root);
        continueRender(handle);
      },
      undefined,
      (e) => { throw e; },
    );
  }, [src, handle]);
  return scene;
};

const Env: React.FC = () => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.8;
  }, [gl, scene]);
  return null;
};

const Assembly: React.FC<{ p: ImplantRevealProps; model: THREE.Group; explode: number; show: Record<Part, number> }> = ({ p, model, explode, show }) => {
  const { outer, tilt } = useMemo(() => rig(p), [p]);
  model.children.forEach((c) => {
    const part = c.name.replace(/_/g, " ") as Part; // GLTFLoader turns spaces into underscores
    if (!(part in EXPLODE)) return;
    if (c.userData.y0 === undefined) c.userData.y0 = c.position.y;
    c.position.y = c.userData.y0 + EXPLODE[part] * explode;
    c.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = show[part];
        mat.depthWrite = show[part] > 0.99;
      }
    });
    c.visible = show[part] > 0.001;
  });
  return (
    <group position={outer.position} rotation={[0, 0, outer.rotZ]}>
      <group rotation={[tilt, 0, 0]}>
        <group position={[0, -ANCHOR_Y_CROWN_MID, 0]}>
          <primitive object={model} />
        </group>
      </group>
    </group>
  );
};

const CameraRig: React.FC<{ dist: number }> = ({ dist }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  camera.fov = FOV;
  camera.position.set(0, 0, dist);
  camera.near = 1;
  camera.far = dist * 4;
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return null;
};

/** Handwritten label: Caveat written left→right, then a fine leader line drawn to the part. */
const Label: React.FC<{ text: string; at: { x: number; y: number }; to: { x: number; y: number }; start: number; fade: number; side: "left" | "right" }> = ({ text, at, to, start, fade, side }) => {
  const f = useCurrentFrame();
  const write = r(f, start, start + T.write, 0, 1, Easing.linear);
  const line = r(f, start + T.write * 0.55, start + T.write + 8, 0, 1, out);
  const dot = r(f, start + T.write + 4, start + T.write + 10, 0, 1, out);
  if (write <= 0) return null;
  const tx = side === "left" ? at.x : at.x; // text box anchor
  const lineFrom = { x: side === "left" ? at.x + 6 : at.x - 6, y: at.y + 34 };
  const len = Math.hypot(to.x - lineFrom.x, to.y - lineFrom.y);
  return (
    <div style={{ position: "absolute", inset: 0, opacity: fade }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <line x1={lineFrom.x} y1={lineFrom.y} x2={to.x} y2={to.y} stroke="#F7F8F6" strokeWidth={2.2} strokeLinecap="round"
          strokeDasharray={len} strokeDashoffset={len * (1 - line)} style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.6))" }} />
        <circle cx={to.x} cy={to.y} r={5.5 * dot} fill={colors.bronzeLight} stroke="#F7F8F6" strokeWidth={1.5 * dot} />
      </svg>
      <div style={{
        position: "absolute", top: at.y - 30, left: side === "left" ? tx : undefined, right: side === "right" ? W - tx : undefined,
        fontFamily: "Caveat", fontWeight: 700, fontSize: 58, color: "#F7F8F6", whiteSpace: "nowrap", lineHeight: 1,
        textShadow: "0 2px 6px rgba(0,0,0,.55)",
        clipPath: side === "left" ? `inset(-20px ${100 - write * 100}% -20px -20px)` : `inset(-20px -20px -20px ${100 - write * 100}%)`,
      }}>{text}</div>
    </div>
  );
};

export const ImplantReveal: React.FC<ImplantRevealProps> = (p) => {
  const f = useCurrentFrame();
  const model = useModel(p.model);
  const { dist, toScreen } = useMemo(() => rig(p), [p]);

  // ---- camera move (2.5D on the real photo; identity at both ends of the loop)
  const cam = r(f, T.pushIn[0], T.pushIn[1]) * (1 - r(f, T.pullOut[0], T.pullOut[1]));
  const scale = 1 + 0.14 * cam;
  const rotY = -5 * cam;
  const rotX = 3 * cam;
  

  // ---- cutaway window
  const win = r(f, T.winOpen[0], T.winOpen[1], 0, 1, out) * (1 - r(f, T.winClose[0], T.winClose[1], 0, 1, io));
  const parts = r(f, T.parts[0], T.parts[1]) * (1 - r(f, T.winClose[0] - 6, T.winClose[0] + 14));
  const crown3d = r(f, T.crownSwapIn[0], T.crownSwapIn[1]) * (1 - r(f, T.crownSwapOut[0], T.crownSwapOut[1]));
  const explode = r(f, T.explode[0], T.explode[1], 0, 1, Easing.bezier(0.45, 0, 0.2, 1)) * (1 - r(f, T.reseat[0], T.reseat[1], 0, 1, Easing.bezier(0.5, 0, 0.3, 1)));
  const labelFade = 1 - r(f, T.labelsOut[0], T.labelsOut[1]);

  const ang = (p.axisDeg * Math.PI) / 180;
  const wc = { x: p.site.x + Math.cos(ang) * p.window.along, y: p.site.y + Math.sin(ang) * p.window.along };
  const ox = wc.x; // zoom about the cutaway
  const oy = wc.y;
  const rx = p.window.rx * win;
  const ry = p.window.ry * win;
  const winMask = `radial-gradient(ellipse ${rx}px ${ry}px at ${wc.x}px ${wc.y}px, #000 0%, #000 72%, transparent 100%)`;
  // inside the window the real crown thins out once the 3D crown has taken over
  const crownGone = crown3d * 0.85;
  const crownMask = `radial-gradient(ellipse ${p.crown.rx}px ${p.crown.ry}px at ${p.site.x}px ${p.site.y}px, transparent 0%, transparent 70%, #000 100%)`;

  const show: Record<Part, number> = { Crown: crown3d, "Abutment screw": parts, Abutment: parts, "Implant fixture": parts };

  // label placement: crown + abutment screw on the tongue side (left), abutment + fixture on the cheek side (right)
  const at = (part: Part) => toScreen(part, ANCHOR_Y[part], 1);
  const labels: { part: Part; text: string; side: "left" | "right"; dx: number; dy: number }[] = [
    { part: "Crown", text: "Crown", side: "left", dx: -50, dy: -190 },
    { part: "Abutment screw", text: "Abutment screw", side: "left", dx: 40, dy: -300 },
    { part: "Abutment", text: "Abutment", side: "left", dx: 60, dy: 170 },
    { part: "Implant fixture", text: "Implant fixture", side: "left", dx: 70, dy: 200 },
  ];

  const stage = (
    <AbsoluteFill style={{ transformOrigin: `${ox}px ${oy}px`, transform: `perspective(2200px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${scale})` }}>
      <Img src={staticFile(p.photo)} style={{ width: W, height: H, objectFit: "contain" }} />
      {win > 0.001 && (
        <AbsoluteFill style={{ WebkitMaskImage: winMask, maskImage: winMask }}>
          {/* X-ray window: the same photo, darkened and cooled. The real crown fades once the 3D crown takes over. */}
                    <Img src={staticFile(p.photo)} style={{ position: "absolute", width: W, height: H, filter: TISSUE }} />
          <AbsoluteFill style={{ WebkitMaskImage: crownMask, maskImage: crownMask }}>
            <Img src={staticFile(p.photo)} style={{ width: W, height: H, filter: XRAY }} />
          </AbsoluteFill>
          <Img src={staticFile(p.photo)} style={{ position: "absolute", width: W, height: H, filter: XRAY, opacity: 1 - crownGone }} />
          <AbsoluteFill style={{ background: `radial-gradient(ellipse ${rx}px ${ry}px at ${wc.x}px ${wc.y}px, rgba(28,34,32,.10), rgba(28,34,32,.30))` }} />
        </AbsoluteFill>
      )}
      {win > 0.001 && (
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <ellipse cx={wc.x} cy={wc.y} rx={rx * 0.93} ry={ry * 0.93} fill="none" stroke={colors.bronzeLight} strokeOpacity={0} strokeWidth={1.6} />
        </svg>
      )}
      {model && (parts > 0 || crown3d > 0) && (
        <ThreeCanvas width={W} height={H} style={{ position: "absolute", inset: 0 }} gl={{ antialias: true, alpha: true }} camera={{ fov: FOV, position: [0, 0, dist] }}>
          <CameraRig dist={dist} />
          <Env />
          <ambientLight intensity={0.25} />
          <directionalLight position={[-60, 120, 160]} intensity={2.2} />
          <directionalLight position={[120, -40, 60]} intensity={0.6} color={"#ffd9b0"} />
          <Assembly p={p} model={model} explode={explode} show={show} />
        </ThreeCanvas>
      )}
      {labels.map((l, i) => {
        const to = at(l.part);
        return <Label key={l.part} text={l.text} side={l.side} to={to} at={{ x: to.x + l.dx, y: to.y + l.dy }} start={T.labels[i]} fade={labelFade} />;
      })}
    </AbsoluteFill>
  );

  const chip = win * labelFade;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {stage}
      <Img src={staticFile("brand/logo-white.png")} style={{ position: "absolute", top: 70, left: 60, width: 190, opacity: 0.92 }} />
      <div style={{
        position: "absolute", left: 60, bottom: 400, opacity: chip, fontFamily: "JetBrains Mono", fontSize: 22, letterSpacing: 2,
        color: "#F7F8F6", textTransform: "uppercase", textShadow: "0 1px 3px rgba(0,0,0,.7)",
      }}>Illustration · not to scale</div>
    </AbsoluteFill>
  );
};
