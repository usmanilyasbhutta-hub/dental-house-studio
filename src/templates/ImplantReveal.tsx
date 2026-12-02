/**
 * Implant reveal: ONE continuous shot on a real clinical photo (storyboard approved 2026-12-01).
 * 1 real photo → 2 cut line drawn along the gum → 3 the buccal half (the photo's own gum, as one slice)
 * lifts away, revealing a gum/bone cross-section with the implant fixture in bone → 4 full assembly in place →
 * 5 section dims/defocuses → 6 explode along the long axis + handwritten labels → 7 reseat →
 * 8 slice returns, camera eases out → 9 last frame == first frame (seamless loop).
 *
 * Honesty: the photo is never regenerated or retouched; the slice is the photo's own pixels and it returns.
 * The cross-section is illustrative (typical anatomy, not this patient's CBCT): "Illustration · not to scale".
 */
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Easing, Img, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { colors, video } from "../brand";

export const IMPLANT_REVEAL_FRAMES = 450; // 15 s @ 30 fps

export type ImplantRevealProps = {
  photo: string; // public/ path of the clinical photo (1080×1920)
  model: string; // public/ path of the GLB
  /** Registration of the model on the photo (tuned by eye against stills). */
  site: { x: number; y: number }; // pixel of the implant platform at the bone crest (the cut starts here)
  pxPerMm: number;
  axisDeg: number; // screen angle of the crown→apex axis (0 = pointing right, +ve = clockwise/down)
  tiltDeg: number; // how far the crown end tips toward the camera
  spinDeg: number; // rotation about the long axis (which face of the crown looks at the camera)
  /** Outline of the patient's real crown in the photo (px), traced by hand. The crown itself is used, not a model. */
  crownOutline: [number, number][];
  section: { halfWidth: number; gumAbove: number; belowApex: number }; // cross-section slab (px)
  /** How the tissue reveals the implant: cut-away cross-section, soft fade, or glass gum over a smooth bone silhouette. */
  look?: "section" | "fade" | "glass";
  /** "projected": the GLB crown fitted + painted from the photo. "anatomic": a crown built from the patient's traced
   *  occlusal outline (needs a straight-down occlusal photo): real occlusal surface on top, proper axial walls. */
  crownBuild?: "projected" | "anatomic";
  /** Anatomic build: the patient's cusp tips read off the photo (px) and their height (mm above the central fossa),
   *  plus which way buccal / mesial point on screen. Without them a generic five-cusp rim is used. */
  crownCusps?: { x: number; y: number; h: number }[];
  /** the patient's fissures traced on the photo (px): central, buccal and lingual grooves; depth d in mm */
  crownGrooves?: { pts: [number, number][]; d: number }[];
  crownFacing?: { buccal: [number, number]; mesial: [number, number] };
};

/** Case implant-molar-2026-12: buccal photo of the finished implant crown (photo is gitignored). */
export const implantRevealDefaults: ImplantRevealProps = {
  photo: "cases/implant-molar-2026-12/buccal-final.jpg",
  model: "models/dhs-implant-assembly.glb",
  site: { x: 440, y: 1022 },
  pxPerMm: 29,
  axisDeg: 36,
  tiltDeg: 0,
  spinDeg: 270, // buccal face of the crown toward the camera (matched to the photo)
  crownOutline: [
    [300, 846], [322, 841], [347, 842], [371, 848], [391, 858], [406, 872], [418, 894], [428, 919], [435, 945], [438, 970],
    [436, 996], [430, 1021], [420, 1045], [405, 1067], [386, 1084], [362, 1096], [340, 1100], [318, 1091], [306, 1072],
    [300, 1046], [298, 1018], [298, 992], [302, 970], [311, 952], [318, 928], [318, 898], [312, 870],
  ],
  section: { halfWidth: 130, gumAbove: 70, belowApex: 140 },
};

export const W = video.width;
export const H = video.height;
export const FOV = 20;
const TISSUE = "blur(22px) saturate(.7) brightness(.78)"; // fills in behind the real crown while the 3D crown stands in
export const io = Easing.bezier(0.65, 0, 0.35, 1);
export const out = Easing.bezier(0.16, 1, 0.3, 1);
export const r = (f: number, a: number, b: number, from = 0, to = 1, e = io) =>
  interpolate(f, [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });

/** Timeline (frames). Everything returns to frame-0 state by T.end so the reel loops. */
const T = {
  pushIn: [15, 120], pullOut: [400, 444],
  cutLine: [45, 90], cutLineOut: [150, 170], cutLineBack: [405, 425], cutLineGone: [430, 444],
  lift: [90, 165], drop: [405, 438],
  assembly: [165, 190], crownSolid: [205, 225], disassemble: [392, 410],
  dim: [210, 240], undim: [380, 405],
  explode: [222, 262], reseat: [362, 395],
  labels: [262, 282, 302, 322], write: 20, labelsOut: [352, 364],
  end: 450,
};

// Part offsets along the long axis when exploded (mm, model +Y = toward the crown).
export const PARTS = ["Crown", "Abutment screw", "Abutment", "Implant fixture"] as const;
export type Part = (typeof PARTS)[number];
// Clearances: abutment top 14.6, screw 7.1–12.7, crown base 11.3 (mm, assembled).
const EXPLODE: Record<Part, number> = { Crown: 13.5, "Abutment screw": 11, Abutment: 2.8, "Implant fixture": 0 };
// The explode is centred on the assembly (everything slides back by this much) so it fits the frame.
const EXPLODE_CENTRE = 7;
/** How far apart the parts are: one number for all (0 = assembled, 1 = exploded), or per part (for reassembling in
 *  clinical order) with the framing shift ("centre") and the abutment screw's own turn (radians) given separately. */
export type Explode = number | { parts: Record<Part, number>; centre: number; screwTurn?: number };
export const explodeY = (part: Part, e: Explode) =>
  typeof e === "number" ? (EXPLODE[part] - EXPLODE_CENTRE) * e : EXPLODE[part] * e.parts[part] - EXPLODE_CENTRE * e.centre;
export const partTurn = (part: Part, e: Explode) => (typeof e !== "number" && part === "Abutment screw" ? e.screwTurn ?? 0 : 0);

// Point on each part (model space, mm, after its own node offset) that its leader line touches.
export const ANCHOR_Y: Record<Part, number> = { Crown: 14.5, "Abutment screw": 10.5, Abutment: 12.0, "Implant fixture": 4.5 };
const ANCHOR_Y_CROWN_MID = 10.76; // model point (fixture platform) placed on p.site

/** Builds the same transform chain the 3D scene uses, so labels can be projected in 2D. */
export function rig(p: ImplantRevealProps) {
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
  const toScreen = (part: Part, y: number, explode: Explode) => {
    const o = new THREE.Object3D();
    o.position.copy(outer.position);
    o.rotation.z = outer.rotZ;
    const m = new THREE.Object3D();
    m.rotation.x = tilt; // +Y tips toward +Z (camera)
    o.add(m);
    const v = new THREE.Vector3(0, y - ANCHOR_Y_CROWN_MID + explodeY(part, explode), 0);
    o.updateMatrixWorld(true);
    m.localToWorld(v);
    v.project(cam);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  };
  return { dist, outer, tilt, toScreen, cam };
}

/**
 * Camera projection: fit the model crown to the patient's crown outline in the photo, then paint it with the
 * photo's own pixels as seen from the photo's viewpoint. At rest it is indistinguishable from the photo;
 * when it lifts off it carries the patient's real crown surface and shade. Nothing is generated or retouched.
 */
function projectPatientCrown(p: ImplantRevealProps, model: THREE.Group, photo: THREE.Texture) {
  const { outer, tilt, cam } = rig(p);
  const crown = model.getObjectByName("Crown") as THREE.Mesh;
  const o = new THREE.Object3D();
  o.position.copy(outer.position);
  o.rotation.z = outer.rotZ;
  const m = new THREE.Object3D();
  m.rotation.x = tilt;
  o.add(m);
  const spin = new THREE.Object3D();
  spin.rotation.y = THREE.MathUtils.degToRad(p.spinDeg);
  m.add(spin);
  const pivot = new THREE.Object3D();
  pivot.position.y = -ANCHOR_Y_CROWN_MID;
  spin.add(pivot);
  const holder = new THREE.Object3D();
  holder.position.copy(crown.position); // crown at rest (assembled)
  pivot.add(holder);
  o.updateMatrixWorld(true);

  const geo = crown.geometry.clone();
  const project = () => {
    const a = geo.attributes.position as THREE.BufferAttribute;
    const out: Pt[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(holder.matrixWorld).project(cam);
      out.push({ x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H });
    }
    return out;
  };
  const box = (pts: Pt[]) => {
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const target = box(p.crownOutline.map(([x, y]) => ({ x, y })));
  // 1) size: match the silhouette's area
  geo.computeBoundingBox();
  const c = geo.boundingBox!.getCenter(new THREE.Vector3());
  let b = box(project());
  const k = Math.sqrt(((target.x1 - target.x0) * (target.y1 - target.y0)) / ((b.x1 - b.x0) * (b.y1 - b.y0)));
  geo.translate(-c.x, -c.y, -c.z).scale(k, k, k).translate(c.x, c.y, c.z);
  // 2) position: match the silhouette's centre (screen shift → crown-local shift)
  b = box(project());
  const dx = (target.x0 + target.x1) / 2 - (b.x0 + b.x1) / 2, dy = (target.y0 + target.y1) / 2 - (b.y0 + b.y1) / 2;
  const shift = new THREE.Vector3(dx / p.pxPerMm, -dy / p.pxPerMm, 0).applyMatrix4(new THREE.Matrix4().extractRotation(holder.matrixWorld).invert());
  geo.translate(shift.x, shift.y, shift.z);
  // 3) silhouette: reshape the model, as the camera sees it, so its outline lands on the traced crown outline
  {
    const tc = { x: (target.x0 + target.x1) / 2, y: (target.y0 + target.y1) / 2 };
    const N = 90;
    const bin = (q: Pt) => {
      const a = Math.atan2(q.y - tc.y, q.x - tc.x);
      return ((Math.round(((a + Math.PI) / (2 * Math.PI)) * N) % N) + N) % N;
    };
    // outline radius per direction (ray from the centre to the traced polygon)
    const outR = new Array<number>(N).fill(0);
    const poly = p.crownOutline;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 2 * Math.PI - Math.PI, dx = Math.cos(a), dy = Math.sin(a);
      for (let j = 0; j < poly.length; j++) {
        const [x1, y1] = poly[j], [x2, y2] = poly[(j + 1) % poly.length];
        const ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((x1 - tc.x) * ey - (y1 - tc.y) * ex) / den, u = ((x1 - tc.x) * dy - (y1 - tc.y) * dx) / den;
        if (t > 0 && u >= 0 && u <= 1) outR[i] = Math.max(outR[i], t);
      }
    }
    const pts = project();
    const modR = new Array<number>(N).fill(0);
    pts.forEach((q) => { const k = bin(q); modR[k] = Math.max(modR[k], Math.hypot(q.x - tc.x, q.y - tc.y)); });
    // fill gaps and smooth, then a per-direction ratio
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < N; i++) if (!modR[i]) modR[i] = Math.max(modR[(i + N - 1) % N], modR[(i + 1) % N]);
    const ratio = modR.map((m, i) => (m > 0 && outR[i] > 0 ? Math.min(1.25, Math.max(0.8, outR[i] / m)) : 1)); // gentle: never tear the model
    const sm = ratio.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].reduce((acc, d) => acc + ratio[(i + d + N) % N], 0) / 7);
    const a = geo.attributes.position as THREE.BufferAttribute;
    const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    const v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(holder.matrixWorld).project(cam);
      const q = { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
      const k = sm[bin(q)];
      const nq = { x: tc.x + (q.x - tc.x) * k, y: tc.y + (q.y - tc.y) * k };
      v.set((nq.x / W) * 2 - 1, -((nq.y / H) * 2 - 1), v.z).unproject(cam).applyMatrix4(inv);
      a.setXYZ(i, v.x, v.y, v.z);
    }
    a.needsUpdate = true;
    geo.computeVertexNormals();
  }
  // 4) paint: each vertex samples the photo where the camera sees it. Walls the camera only grazes (never really
  //    visible in the photo) sample the crown's own extended shading just outside the outline instead of smearing.
  {
    const tc = { x: (target.x0 + target.x1) / 2, y: (target.y0 + target.y1) / 2 };
    const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
    const nm = new THREE.Matrix3().getNormalMatrix(holder.matrixWorld);
    const camPos = cam.position;
    const v = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3();
    const uv: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      w.fromBufferAttribute(pos, i).applyMatrix4(holder.matrixWorld);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      const facing = n.dot(v.copy(camPos).sub(w).normalize());
      w.project(cam);
      const q = { x: (w.x * 0.5 + 0.5) * W, y: (-w.y * 0.5 + 0.5) * H };
      const push = 1 + Math.max(0, 0.55 - facing) * 0.75;
      uv.push((tc.x + (q.x - tc.x) * push) / W, 1 - (tc.y + (q.y - tc.y) * push) / H);
    }
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  }
  crown.geometry = geo;
  // mostly self-lit by the projected photo (so it matches at rest), with a little real light response once it moves
  crown.material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.1, 0.1, 0.1), map: photo, emissiveMap: photo, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.92, toneMapped: false,
    roughness: 0.35, metalness: 0, envMapIntensity: 0.35, transparent: true,
  });
}

/**
 * Anatomic crown from an occlusal photo. The top is the patient's real occlusal surface (the photo's own pixels,
 * on a gently domed table shaped by the traced outline). The axial walls (buccal, lingual, mesial, distal) are built
 * with a molar profile: slight bulge at the height of contour, then a taper to a round cervical margin on the abutment.
 * Wall colour comes from the crown's own edge pixels, a little warmer toward the cervical third.
 */
export function anatomicCrownGeometry(p: ImplantRevealProps) {
  const { outer, tilt, cam } = rig(p);
  const o = new THREE.Object3D();
  o.position.copy(outer.position);
  o.rotation.z = outer.rotZ;
  const m = new THREE.Object3D();
  m.rotation.x = tilt;
  o.add(m);
  const spin = new THREE.Object3D();
  spin.rotation.y = THREE.MathUtils.degToRad(p.spinDeg);
  m.add(spin);
  const pivot = new THREE.Object3D(); // = the model root's space
  pivot.position.y = -ANCHOR_Y_CROWN_MID;
  spin.add(pivot);
  o.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(pivot.matrixWorld).invert();

  // occlusal table and cervical margin (mm, model space). The margin sits on the abutment collar (widest r 2.13 at
  // y 10.6–11.6; post r ≈ 1.4 up to 14.6), flush with its edge, like a real screw-retained implant crown.
  const yTop = 18.9, yCerv = 11.45, COLLAR_R = 2.18;
  const P0 = new THREE.Vector3(0, yTop, 0).applyMatrix4(pivot.matrixWorld);
  const N = new THREE.Vector3(0, 1, 0).transformDirection(pivot.matrixWorld);
  const unproject = (x: number, y: number) => {
    const d = new THREE.Vector3((x / W) * 2 - 1, -((y / H) * 2 - 1), 0.5).unproject(cam).sub(cam.position).normalize();
    const t = P0.clone().sub(cam.position).dot(N) / d.dot(N);
    return cam.position.clone().add(d.multiplyScalar(t)).applyMatrix4(toRoot);
  };

  // outline resampled evenly
  const M = 96;
  const poly = p.crownOutline;
  const seg = poly.map((q, i) => Math.hypot(poly[(i + 1) % poly.length][0] - q[0], poly[(i + 1) % poly.length][1] - q[1]));
  const per = seg.reduce((a, b) => a + b, 0);
  const ring: Pt[] = [];
  for (let k = 0; k < M; k++) {
    let d = (k / M) * per, i = 0;
    while (d > seg[i]) { d -= seg[i]; i++; }
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    ring.push({ x: x1 + ((x2 - x1) * d) / seg[i], y: y1 + ((y2 - y1) * d) / seg[i] });
  }
  const c = ring.reduce((a, q) => ({ x: a.x + q.x / M, y: a.y + q.y / M }), { x: 0, y: 0 });
  // --- one continuous surface (occlusal table → cusp slopes → axial walls → cervical margin), dense enough
  //     for smooth zirconia shading. Rows are rings around the crown; row 0 is the centre point.
  const C = unproject(c.x, c.y);
  const edge = ring.map((q) => unproject(q.x, q.y));
  const meanR = edge.reduce((a, v) => a + Math.hypot(v.x - C.x, v.z - C.z), 0) / M;
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // occlusal relief: the patient's own cusps (gaussian lobes, so grooves and fossae fall between them),
  // rolling over the cusp ridges into the axial walls. Heights in mm relative to yTop.
  const cusps = (p.crownCusps ?? []).map((q) => ({ v: unproject(q.x, q.y), h: q.h }));
  // fissures: soft rounded valleys along the patient's own groove lines (never knife-cut lines)
  const grooves = (p.crownGrooves ?? []).map((g) => ({ v: g.pts.map(([x, y]) => unproject(x, y)), d: g.d }));
  const gSig2 = 2 * Math.pow(meanR * 0.085, 2); // broad, soft valleys as on the photo
  const fissure = (x: number, z: number) => {
    let cut = 0;
    for (const g of grooves) {
      let best = Infinity;
      for (let i = 0; i + 1 < g.v.length; i++) {
        const a = g.v[i], b = g.v[i + 1], ex = b.x - a.x, ez = b.z - a.z;
        const u = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1)));
        best = Math.min(best, (x - a.x - u * ex) ** 2 + (z - a.z - u * ez) ** 2);
      }
      cut = Math.max(cut, g.d * Math.exp(-best / gSig2));
    }
    return cut;
  };
  const spacing = cusps.length > 1 ? meanR * 0.62 : meanR;
  const sig2 = 2 * Math.pow(spacing * 0.5, 2);
  const generic = ring.map((q) => 0.5 + 0.5 * Math.cos(5 * Math.atan2(q.y - c.y, q.x - c.x)));
  const relief = (x: number, z: number, k: number, g: number) => {
    if (!cusps.length) return (g >= 0.55 ? 0.6 * generic[k] * g : 0) + [-0.8, -0.35, 0, -0.05, -0.35, -0.8][Math.min(5, Math.round(g * 5))];
    let h = -2.3; // central fossa depth (deep, as on the clinic crown: tall rounded cusps, a clear buccal-groove notch)
    for (const q of cusps) h += q.h * Math.exp(-((x - q.v.x) ** 2 + (z - q.v.z) ** 2) / sig2);
    h -= fissure(x, z) * (1 - smooth(0.8, 1, g));
    return Math.min(h, 0.55) - 1.1 * Math.pow(smooth(0.55, 1, g), 1.5); // cusp ridges roll down to the walls
  };

  // which way each ring point faces (screen space): buccal, lingual, mesial, distal
  const fb = p.crownFacing?.buccal ?? [1, 0], fm = p.crownFacing?.mesial ?? [0, -1];
  const face = ring.map((q) => {
    const dx = q.x - c.x, dy = q.y - c.y, l = Math.hypot(dx, dy) || 1;
    const b = (dx * fb[0] + dy * fb[1]) / l, m = (dx * fm[0] + dy * fm[1]) / l;
    return { buc: Math.max(0, b) ** 2, lin: Math.max(0, -b) ** 2, mes: Math.max(0, m) ** 2, dis: Math.max(0, -m) ** 2 };
  });
  // molar contours, modelled on the owner's clinic zirconia crown photos (2026-12-02): a short, full body with
  // rounded convex walls (occlusal table narrow bucco-lingually, marginal ridges close to the contacts; height of
  // contour in the cervical third buccally, middle third lingually, occlusal third at the contacts), then a short
  // implant emergence profile, gently concave like a trumpet bell, down to a round margin seated on the abutment collar.
  // Below the height of contour one smooth curve: convex (the body rounds under, like a barrel) and then concave
  // (the emergence flares in), meeting the collar vertically so the crown is flush with it. No edge or ledge.
  const TOP_ROWS = 22, WALL_ROWS = 36;
  const cerv = Math.min(0.6, COLLAR_R / meanR);
  const wallProfile = (k: number, t: number) => {
    const f = face[k], sum = f.buc + f.lin + f.mes + f.dis || 1;
    const table = (0.88 * f.buc + 0.9 * f.lin + 0.95 * (f.mes + f.dis)) / sum;
    const hoc = (0.36 * f.buc + 0.28 * f.lin + 0.15 * (f.mes + f.dis)) / sum;
    if (t <= hoc) return table + (1 - table) * Math.sin((Math.PI / 2) * (t / hoc));
    const u = (t - hoc) / (1 - hoc);
    return 1 - (1 - cerv) * (0.5 - 0.5 * Math.cos(Math.PI * Math.pow(u, 1.5)));
  };
  const tableOf = (k: number) => wallProfile(k, 0);
  const pos: number[] = [];
  const edgeY: number[] = [];
  const at = (k: number, row: number) => {
    if (row <= TOP_ROWS) {
      const g = row / TOP_ROWS; // 0 centre → 1 table edge
      const T = tableOf(k);
      const v = unproject(c.x + (ring[k].x - c.x) * g * T, c.y + (ring[k].y - c.y) * g * T);
      v.y = yTop + relief(v.x, v.z, k, g);
      if (row === TOP_ROWS) edgeY[k] = v.y;
      return v;
    }
    const t = (row - TOP_ROWS) / WALL_ROWS;
    // buccal/lingual lobes: the wall bulges a little under each cusp and dips at the developmental grooves, fading
    // toward the cervical third (breaks up the highlights the way a real crown's surface does)
    const sc = wallProfile(k, t) * (1 + 0.035 * lobe[k] * (1 - smooth(0, 0.75, t)));
    // the cervical margin follows the abutment collar: round and flat
    const w = smooth(0.45, 1, t);
    const yC = yCerv;
    const yE = edgeY[k];
    const dx = edge[k].x - C.x, dz = edge[k].z - C.z, l = Math.hypot(dx, dz) || 1;
    const shapeR = { x: dx * (1 - w) + (dx / l) * meanR * w, z: dz * (1 - w) + (dz / l) * meanR * w };
    // keeps descending as steeply as the cusp slopes at the table edge (a rounded ridge, never a shelf)
    return new THREE.Vector3(C.x + shapeR.x * sc, yE + (yC - yE) * (0.5 * t + 0.5 * (1 - (1 - t) * (1 - t))), C.z + shapeR.z * sc);
  };
  const lobe: number[] = [];
  { const v = at(0, 0); pos.push(v.x, v.y, v.z); }
  const ROWS = TOP_ROWS + WALL_ROWS;
  for (let row = 1; row <= ROWS; row++) {
    if (row === TOP_ROWS + 1) {
      const sm = edgeY.map((_, k) => (edgeY[(k + M - 2) % M] + edgeY[(k + M - 1) % M] + edgeY[k] + edgeY[(k + 1) % M] + edgeY[(k + 2) % M]) / 5);
      const mean = sm.reduce((a, b) => a + b, 0) / M, dev = Math.max(...sm.map((y) => Math.abs(y - mean))) || 1;
      sm.forEach((y, k) => (lobe[k] = (y - mean) / dev));
    }
    for (let k = 0; k < M; k++) { const v = at(k, row); pos.push(v.x, v.y, v.z); }
  }
  const idx: number[] = [];
  // winding: outward-facing normals (checked against the camera at rest)
  for (let k = 0; k < M; k++) idx.push(0, 1 + ((k + 1) % M), 1 + k);
  for (let row = 1; row < ROWS; row++) for (let k = 0; k < M; k++) {
    const a = 1 + (row - 1) * M + k, b = 1 + (row - 1) * M + ((k + 1) % M), a2 = a + M, b2 = b + M;
    idx.push(a, b, a2, b, b2, a2);
  }
  const capC = pos.length / 3; // cervical cap, sits on the abutment
  pos.push(C.x, yCerv, C.z);
  for (let k = 0; k < M; k++) idx.push(capC, 1 + (ROWS - 1) * M + ((k + 1) % M), 1 + (ROWS - 1) * M + k);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  {
    // UVs: the photo's own pixels wherever the camera saw the surface; undercuts sample the crown's extended
    // shading just outside the outline. Colour (photo layer only): 1.0 where seen (exact at rest), baked light below.
    const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
    const nm = new THREE.Matrix3().getNormalMatrix(pivot.matrixWorld);
    const L = new THREE.Vector3(-0.35, 0.75, 0.55).normalize();
    const v = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3();
    const uv: number[] = [], cols: number[] = [];
    for (let i = 0; i < P.count; i++) {
      w.fromBufferAttribute(P, i).applyMatrix4(pivot.matrixWorld);
      n.fromBufferAttribute(Nn, i);
      const lambert = Math.max(0, n.dot(L));
      n.applyMatrix3(nm).normalize();
      const facing = n.dot(v.copy(cam.position).sub(w).normalize());
      w.project(cam);
      const q = { x: (w.x * 0.5 + 0.5) * W, y: (-w.y * 0.5 + 0.5) * H };
      const k = 1 + Math.max(0, 0.35 - facing) * 0.9;
      uv.push((c.x + (q.x - c.x) * k) / W, 1 - (c.y + (q.y - c.y) * k) / H);
      const shade = THREE.MathUtils.lerp(0.8 + 0.3 * lambert, 1, THREE.MathUtils.smoothstep(facing, 0.05, 0.35));
      cols.push(shade, shade, shade);
    }
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  }
  geo.userData = { M, TOP_ROWS, WALL_ROWS, centre: c }; // layout, for exporters (Cycles wall mapping)
  return geo;
}

export function buildAnatomicCrown(p: ImplantRevealProps, model: THREE.Group, photo: THREE.Texture, cv: HTMLCanvasElement) {
  const geo = anatomicCrownGeometry(p);
  // zirconia albedo: the same crown, with the photo's own glare and flash highlights calmed (real light adds its own)
  const alb = document.createElement("canvas");
  alb.width = W;
  alb.height = H;
  const ac = alb.getContext("2d")!;
  ac.filter = "blur(1.5px)";
  ac.drawImage(cv, 0, 0);
  const img = ac.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (l > 200) { const k = 200 / l; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } // flatten specular glints
    else if (l < 125) { const k = 125 / Math.max(l, 1); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } // no dark contact seams
    d[i] = Math.min(255, d[i] * 1.04 + 4); d[i + 1] = Math.min(255, d[i + 1] * 1.04 + 3); d[i + 2] = Math.min(255, d[i + 2] * 1.04); // clean ceramic value
  }
  ac.putImageData(img, 0, 0);
  const albedo = new THREE.CanvasTexture(alb);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 8;
  // fine relief from the patient's own fissures (darker grooves read as lower)
  const bump = new THREE.CanvasTexture(cv);
  bump.anisotropy = 8;

  // layer 1, at rest: unlit and not tone-mapped, so the crown shows the photo's pixels exactly
  const photoLayer = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: photo, vertexColors: true, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  photoLayer.userData.layer = "photo";
  // layer 2, once lifted: polished, glazed monolithic zirconia (high refractive index, glossy clearcoat, real reflections)
  const lit = new THREE.MeshPhysicalMaterial({
    map: albedo, bumpMap: bump, bumpScale: 0.35,
    roughness: 0.2, metalness: 0, ior: 2.15, specularIntensity: 0.7, specularColor: new THREE.Color("#fff6ea"),
    clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.25, sheenRoughness: 0.4, sheenColor: new THREE.Color("#fff2df"),
    emissiveMap: albedo, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.12, // a hint of translucency
    envMapIntensity: 1.1, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  lit.userData.layer = "lit";
  const litLayer = new THREE.Mesh(geo, lit);
  litLayer.renderOrder = 1;
  const old = model.getObjectByName("Crown");
  if (old) model.remove(old);
  const crown = new THREE.Group();
  crown.name = "Crown";
  crown.add(photoLayer, litLayer);
  model.add(crown);
}

/** World matrix of each part for a pose (same chain as <Assembly>), for exporting to Blender. baseY = node offsets. */
export function partMatrices(p: ImplantRevealProps, explode: Explode, baseY: Record<Part, number>) {
  const { outer, tilt } = rig(p);
  const o = new THREE.Object3D();
  o.position.copy(outer.position);
  o.rotation.z = outer.rotZ;
  const m = new THREE.Object3D();
  m.rotation.x = tilt;
  o.add(m);
  const spin = new THREE.Object3D();
  spin.rotation.y = THREE.MathUtils.degToRad(p.spinDeg);
  m.add(spin);
  const pivot = new THREE.Object3D();
  pivot.position.y = -ANCHOR_Y_CROWN_MID;
  spin.add(pivot);
  const out = {} as Record<Part, number[]>;
  for (const part of PARTS) {
    const node = new THREE.Object3D();
    node.position.y = baseY[part] + explodeY(part, explode);
    node.rotation.y = partTurn(part, explode);
    pivot.add(node);
    o.updateMatrixWorld(true);
    out[part] = node.matrixWorld.toArray(); // column-major
  }
  return out;
}

export const useModel = (src: string, p: ImplantRevealProps) => {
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
            mesh.material = mat;
          }
        });
        new THREE.TextureLoader().load(staticFile(p.photo), (photoTex) => {
          // crown-only plate: the patient's crown inside its outline, the crown's own shade outside it,
          // so gum or neighbouring teeth never bleed onto the model's edges
          const img = photoTex.image as HTMLImageElement;
          const cv = document.createElement("canvas");
          cv.width = W;
          cv.height = H;
          const ctx = cv.getContext("2d")!;
          const outline = (c: CanvasRenderingContext2D) => {
            c.beginPath();
            p.crownOutline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
            c.closePath();
          };
          const only = document.createElement("canvas");
          only.width = W;
          only.height = H;
          const oc = only.getContext("2d")!;
          oc.save(); outline(oc); oc.clip(); oc.drawImage(img, 0, 0, W, H); oc.restore();
          const xs = p.crownOutline.map((q) => q[0]), ys = p.crownOutline.map((q) => q[1]);
          const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
          ctx.fillStyle = "rgb(184,150,112)"; // median of the real crown, sampled from the photo
          ctx.fillRect(0, 0, W, H);
          // grow the crown's own shading outward (blurred, enlarged copies), then the crisp crown on top
          for (const [k, blur] of [[1.6, 22], [1.35, 14], [1.15, 6]] as const) {
            ctx.save();
            ctx.filter = `blur(${blur}px)`;
            ctx.translate(cx, cy);
            ctx.scale(k, k);
            ctx.translate(-cx, -cy);
            ctx.drawImage(only, 0, 0);
            ctx.restore();
          }
          ctx.drawImage(only, 0, 0);
          const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          if (p.crownBuild === "anatomic") buildAnatomicCrown(p, root, tex, cv);
          else projectPatientCrown(p, root, tex);
          setScene(root);
          continueRender(handle);
        });
      },
      undefined,
      (e) => { throw e; },
    );
  }, [src, handle]);
  return scene;
};

export const Env: React.FC = () => {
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

export const Assembly: React.FC<{ p: ImplantRevealProps; model: THREE.Group; explode: Explode; show: Record<Part, number>; lit?: number }> = ({ p, model, explode, show, lit = 0 }) => {
  const { outer, tilt } = useMemo(() => rig(p), [p]);
  model.children.forEach((c) => {
    const part = c.name.replace(/_/g, " ") as Part; // GLTFLoader turns spaces into underscores
    if (!(part in EXPLODE)) return;
    if (c.userData.y0 === undefined) { c.userData.y0 = c.position.y; c.userData.ry0 = c.rotation.y; }
    c.position.y = c.userData.y0 + explodeY(part, explode);
    c.rotation.y = c.userData.ry0 + partTurn(part, explode);
    c.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        // a crown "lit" layer sits over its exact-photo layer and fades in once the crown leaves the photo
        const k = mat.userData.layer === "lit" ? lit : 1;
        mat.opacity = show[part] * k;
        mat.depthWrite = mat.userData.layer === "lit" ? false : show[part] > 0.99;
        mesh.visible = mat.opacity > 0.001;
      }
    });
    c.visible = show[part] > 0.001;
  });
  return (
    <group position={outer.position} rotation={[0, 0, outer.rotZ]}>
      <group rotation={[tilt, 0, 0]}>
        <group rotation={[0, THREE.MathUtils.degToRad(p.spinDeg), 0]}>
          <group position={[0, -ANCHOR_Y_CROWN_MID, 0]}>
            <primitive object={model} />
          </group>
        </group>
      </group>
    </group>
  );
};

export const CameraRig: React.FC<{ dist: number }> = ({ dist }) => {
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
export const Label: React.FC<{ text: string; sub?: string; at: { x: number; y: number }; to: { x: number; y: number }; start: number; fade: number; side: "left" | "right"; frame?: number }> = ({ text, sub, at, to, start, fade, side, frame }) => {
  const cur = useCurrentFrame();
  const f = frame ?? cur;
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
        <line x1={lineFrom.x} y1={lineFrom.y} x2={to.x} y2={to.y} stroke={colors.bronzeLight} strokeWidth={2.4} strokeLinecap="round"
          strokeDasharray={len} strokeDashoffset={len * (1 - line)} style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.6))" }} />
        <circle cx={to.x} cy={to.y} r={5.5 * dot} fill={colors.bronzeLight} stroke="#F7F8F6" strokeWidth={1.5 * dot} />
      </svg>
      <div style={{
        position: "absolute", top: at.y - 30, left: side === "left" ? tx : undefined, right: side === "right" ? W - tx : undefined,
        fontFamily: "Caveat", fontWeight: 700, fontSize: 52, color: colors.bronzeLight, whiteSpace: "nowrap", lineHeight: 1,
        textShadow: "0 2px 8px rgba(28,34,32,.85)",
        // handwriting goes left to right on both sides (owner, 2026-12-02: handwritten in brand colours)
        clipPath: `inset(-20px ${100 - write * 100}% -20px -20px)`,
      }}>{text}</div>
      {sub && (
        <div style={{
          position: "absolute", top: at.y + 34, left: side === "left" ? tx : undefined, right: side === "right" ? W - tx : undefined,
          fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 34, lineHeight: 1.05, color: "#F7F8F6", whiteSpace: "pre",
          textAlign: side === "right" ? "right" : "left", textShadow: "0 2px 8px rgba(28,34,32,.85)",
          opacity: r(f, start + T.write * 0.6, start + T.write + 10),
        }}>{sub}</div>
      )}
    </div>
  );
};


type Pt = { x: number; y: number };
const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });

/** The cross-section slab along the implant axis, in photo pixels. */
function slab(p: ImplantRevealProps, toScreen: ReturnType<typeof rig>["toScreen"]) {
  const top = toScreen("Implant fixture", ANCHOR_Y_CROWN_MID, 0);
  const apex = toScreen("Implant fixture", 0, 0);
  const L = Math.hypot(apex.x - top.x, apex.y - top.y);
  const d = { x: (apex.x - top.x) / L, y: (apex.y - top.y) / L };
  const n = { x: -d.y, y: d.x };
  const at = (u: number, v: number) => add(add(top, d, u), n, v);
  const { halfWidth: w, gumAbove: g, belowApex: b } = p.section;
  const u0 = -g, u1 = L + b, wb = w * 1.22;
  // organic jaw section: scalloped gum crest → sides that swell into the body of the jaw → broad rounded base
  const crestU = (t: number) => u0 + 26 - 26 * Math.sin(Math.PI * t) + 6 * Math.sin(5 * t); // higher at the middle (papilla-free crest)
  const sideU0 = u0 + 26, sideU1 = u1 - wb * 0.85;
  const width = (t: number) => w + (wb - w) * Math.sin((Math.PI / 2) * t) + 6 * Math.sin(7 * t);
  const pts: Pt[] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(at(crestU(t), -w + 2 * w * t)); }
  for (let i = 1; i <= 12; i++) { const t = i / 12; pts.push(at(sideU0 + (sideU1 - sideU0) * t, width(t))); }
  for (let i = 1; i < 16; i++) { const a = (i / 16) * Math.PI; pts.push(at(sideU1 + Math.sin(a) * wb * 0.85, wb * Math.cos(a))); }
  for (let i = 0; i <= 12; i++) { const t = 1 - i / 12; pts.push(at(sideU0 + (sideU1 - sideU0) * t, -width(t) * 0.97)); }
  const path = "M" + pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" L") + " Z";
  const crestLine = (u: number) => [at(u, -wb * 1.3), at(u, wb * 1.3)];
  return { top, apex, d, n, L, at, path, crestLine, u0 };
}

const Section: React.FC<{ s: ReturnType<typeof slab>; fixtureW: number }> = ({ s, fixtureW }) => {
  const [g0, g1] = s.crestLine(s.u0 + 78); // gum/bone boundary (gum ≈ 2–3 mm over the crest)
  const band = (u: number) => s.crestLine(u);
  const [c0, c1] = band(s.u0 - 60);
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <clipPath id="ir-slab"><path d={s.path} /></clipPath>
        <filter id="ir-trab" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="turbulence" baseFrequency="0.045" numOctaves={3} seed={11} />
          <feColorMatrix type="matrix" values="0 0 0 0 0.69  0 0 0 0 0.40  0 0 0 0 0.36  0 0 0 -3.2 1.35" />
        </filter>
        <filter id="ir-soft"><feGaussianBlur stdDeviation="9" /></filter>
        <filter id="ir-soft2"><feGaussianBlur stdDeviation="3" /></filter>
        <linearGradient id="ir-gum" gradientUnits="userSpaceOnUse" x1={c0.x} y1={c0.y} x2={g0.x} y2={g0.y}>
          <stop offset="0" stopColor="#d98a86" />
          <stop offset="1" stopColor="#b85d5c" />
        </linearGradient>
      </defs>
      <g clipPath="url(#ir-slab)">
        {/* cancellous bone: marrow + trabeculae */}
        <rect x={0} y={0} width={W} height={H} fill="#e4d3b8" />
        <rect x={0} y={0} width={W} height={H} filter="url(#ir-trab)" />
        {/* cortical shell along the cut edge */}
        <path d={s.path} fill="none" stroke="#efe5d2" strokeWidth={34} />
        <path d={s.path} fill="none" stroke="#d9cbb0" strokeWidth={26} strokeOpacity={0.5} filter="url(#ir-soft2)" />
        {/* crestal cortical plate */}
        <line x1={g0.x} y1={g0.y} x2={g1.x} y2={g1.y} stroke="#efe5d2" strokeWidth={22} />
        {/* gingiva over the crest */}
        <polygon points={`${c0.x},${c0.y} ${c1.x},${c1.y} ${g1.x},${g1.y} ${g0.x},${g0.y}`} fill="url(#ir-gum)" />
        <line x1={g0.x} y1={g0.y} x2={g1.x} y2={g1.y} stroke="#f2ddc9" strokeWidth={3} strokeOpacity={0.6} transform={`translate(${-s.d.x * 11},${-s.d.y * 11})`} />
        {/* bone–implant contact shadow (osteotomy) */}
        <line x1={s.top.x} y1={s.top.y} x2={s.apex.x} y2={s.apex.y} stroke="#2a1512" strokeWidth={fixtureW * 1.12} strokeLinecap="round" strokeOpacity={0.55} filter="url(#ir-soft2)" />
        {/* depth: the cut face falls off toward its edges */}
        <path d={s.path} fill="none" stroke="#3a1d16" strokeOpacity={0.22} strokeWidth={70} filter="url(#ir-soft)" />
      </g>
    </svg>
  );
};

/** Soft reveal: the gum and bone around the implant fade (no hard cut), the implant shows through in place. */
const Ghost: React.FC<{ s: ReturnType<typeof slab>; photo: string; k: number; glass: boolean }> = ({ s, photo, k, glass }) => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}'><defs><filter id='b' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='34'/></filter></defs><path d='${s.path}' fill='white' filter='url(#b)'/></svg>`;
  const mask = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  const [g0, g1] = s.crestLine(s.u0 + 78);
  const [c0, c1] = s.crestLine(s.u0 - 60);
  return (
    <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask, opacity: k }}>
      <AbsoluteFill style={{ background: glass ? "#151b1a" : "#5a2f2c" }} />
      <Img src={staticFile(photo)} style={{ position: "absolute", width: W, height: H, filter: glass ? "saturate(.4) brightness(.62)" : "blur(3px) saturate(.75) brightness(.9)", opacity: glass ? 0.35 : 0.42 }} />
      {glass && (
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <clipPath id="ir-g"><path d={s.path} /></clipPath>
            <linearGradient id="ir-bone" gradientUnits="userSpaceOnUse" x1={g0.x} y1={g0.y} x2={s.apex.x} y2={s.apex.y}>
              <stop offset="0" stopColor="#efe4d0" /><stop offset="1" stopColor="#c9b594" />
            </linearGradient>
            <filter id="ir-gb"><feGaussianBlur stdDeviation="5" /></filter>
          </defs>
          <g clipPath="url(#ir-g)">
            {/* bone: one smooth, calm silhouette (no texture) */}
            <polygon points={`${g0.x},${g0.y} ${g1.x},${g1.y} ${s.at(s.L + 400, 400).x},${s.at(s.L + 400, 400).y} ${s.at(s.L + 400, -400).x},${s.at(s.L + 400, -400).y}`} fill="url(#ir-bone)" opacity={0.55} filter="url(#ir-gb)" />
            {/* gum: translucent pink over the crest */}
            <polygon points={`${c0.x},${c0.y} ${c1.x},${c1.y} ${g1.x},${g1.y} ${g0.x},${g0.y}`} fill="#e08f8c" opacity={0.45} filter="url(#ir-gb)" />
          </g>
          <path d={s.path} fill="none" stroke="#F7F8F6" strokeOpacity={0.35} strokeWidth={3} filter="url(#ir-gb)" />
        </svg>
      )}
    </AbsoluteFill>
  );
};

export const ImplantReveal: React.FC<ImplantRevealProps> = (p) => {
  const look = p.look ?? "section";
  const f = useCurrentFrame();
  const model = useModel(p.model, p);
  const { dist, toScreen } = useMemo(() => rig(p), [p]);
  const s = useMemo(() => slab(p, toScreen), [p, toScreen]);
  const fixtureW = 4.9 * p.pxPerMm;

  // camera: 2.5D move on the real photo, identity at both ends of the loop
  const cam = r(f, T.pushIn[0], T.pushIn[1]) * (1 - r(f, T.pullOut[0], T.pullOut[1]));
  const ox = (s.top.x + s.apex.x) / 2 - 40;
  const oy = (s.top.y + s.apex.y) / 2 - 40;
  // while exploded, the camera drifts to centre the whole assembly and eases back
  const mid = (() => { const a = toScreen("Crown", 17, 1), b = toScreen("Implant fixture", 0, 1); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; })();
  const rec = r(f, T.dim[0], T.explode[1]) * (1 - r(f, T.reseat[0], T.undim[1]));
  const tx = (W / 2 - mid.x) * rec * 0.25, ty = (H / 2 - 40 - mid.y) * rec * 0.25;
  const sc = 1 + 0.16 * cam - 0.06 * rec;
  const stageT = `translate(${tx}px, ${ty}px) perspective(2400px) rotateX(${3 * cam}deg) rotateY(${-4 * cam}deg) scale(${sc})`;

  const cutLine = r(f, T.cutLine[0], T.cutLine[1], 0, 1, Easing.bezier(0.4, 0, 0.2, 1)) * (1 - r(f, T.cutLineOut[0], T.cutLineOut[1])) +
    r(f, T.cutLineBack[0], T.cutLineBack[1]) * (1 - r(f, T.cutLineGone[0], T.cutLineGone[1]));
  const lift = r(f, T.lift[0], T.lift[1], 0, 1, Easing.bezier(0.55, 0, 0.25, 1)) * (1 - r(f, T.drop[0], T.drop[1], 0, 1, Easing.bezier(0.6, 0, 0.3, 1)));
  const sectionOn = lift > 0.001;
  const assembly = r(f, T.assembly[0], T.assembly[1]) * (1 - r(f, T.disassemble[0], T.disassemble[1]));
  const crownSolid = r(f, T.crownSolid[0], T.crownSolid[1]) * (1 - r(f, T.reseat[1] - 6, T.reseat[1] + 6));
  const dim = r(f, T.dim[0], T.dim[1]) * (1 - r(f, T.undim[0], T.undim[1]));
  const explode = r(f, T.explode[0], T.explode[1], 0, 1, Easing.bezier(0.45, 0, 0.2, 1)) * (1 - r(f, T.reseat[0], T.reseat[1], 0, 1, Easing.bezier(0.5, 0, 0.3, 1)));
  const labelFade = 1 - r(f, T.labelsOut[0], T.labelsOut[1]);

  // fixture shows with the section; abutment, screw and crown join for the full assembly
  const fixtureShow = sectionOn ? r(f, T.lift[0] + 20, T.lift[0] + 50) * (1 - r(f, T.drop[0], T.drop[0] + 18)) : 0;
  const show: Record<Part, number> = {
    Crown: assembly * (1 - 0.45 * (1 - crownSolid)), // see-through in place, solid once it lifts off // the model crown, painted with the patient's own crown (camera projection)
    "Abutment screw": assembly,
    Abutment: assembly,
    "Implant fixture": fixtureShow,
  };
  // the real crown steps back only while the 3D crown stands in its place
  const crownOut = assembly;

  // slice: the photo's own buccal gum, lifted toward the viewer / cheek side
  const away = s.n.x >= 0 ? s.n : { x: -s.n.x, y: -s.n.y };
  const k = lift;
  const sliceT = `translate(${away.x * 230 * k + s.d.x * 30 * k}px, ${away.y * 230 * k + 40 * k}px) scale(${1 + 0.18 * k}) rotate(${6 * k}deg)`;
  const clip = `path('${s.path}')`;

  const len = 2600;
  const at = (part: Part) => toScreen(part, ANCHOR_Y[part], 1);
  const labels: { part: Part; text: string; dx: number; dy: number; side?: "left" | "right" }[] = [
    { part: "Crown", text: "Crown", dx: -40, dy: -200 },
    { part: "Abutment screw", text: "Abutment screw", dx: 40, dy: -230 },
    { part: "Abutment", text: "Abutment", dx: 120, dy: -120 },
    { part: "Implant fixture", text: "Implant fixture", dx: -20, dy: 170, side: "right" },
  ];

  const bgFilter = dim > 0 ? `blur(${7 * dim}px) brightness(${1 - 0.42 * dim}) saturate(${1 - 0.3 * dim})` : undefined;
  const crownPath = "M" + p.crownOutline.map(([x, y]) => `${x},${y}`).join(" L") + " Z";
  const crownClip = `path('${crownPath}')`;


  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ transformOrigin: `${ox}px ${oy}px`, transform: stageT }}>
        <AbsoluteFill style={{ filter: bgFilter }}>
          <Img src={staticFile(p.photo)} style={{ width: W, height: H, objectFit: "contain" }} />
          {crownOut > 0.001 && (
            <AbsoluteFill style={{ clipPath: crownClip, opacity: crownOut }}>
              <Img src={staticFile(p.photo)} style={{ width: W, height: H, filter: TISSUE }} />
            </AbsoluteFill>
          )}
          {sectionOn && look === "section" && <Section s={s} fixtureW={fixtureW} />}
          {sectionOn && look !== "section" && <Ghost s={s} photo={p.photo} k={lift} glass={look === "glass"} />}
        </AbsoluteFill>
        {model && (fixtureShow > 0 || assembly > 0) && (
          <ThreeCanvas width={W} height={H} style={{ position: "absolute", inset: 0, clipPath: assembly > 0.001 || look !== "section" ? undefined : clip }} gl={{ antialias: true, alpha: true }} camera={{ fov: FOV, position: [0, 0, dist] }}>
            <CameraRig dist={dist} />
            <Env />
            <ambientLight intensity={0.25} />
            <directionalLight position={[-60, 120, 160]} intensity={2.2} />
            <directionalLight position={[120, -40, 60]} intensity={0.6} color={"#ffd9b0"} />
            <Assembly p={p} model={model} explode={explode} show={show} />
          </ThreeCanvas>
        )}
        {sectionOn && look === "section" && (
          <AbsoluteFill style={{ transformOrigin: `${s.at(s.L / 2, 0).x}px ${s.at(s.L / 2, 0).y}px`, transform: sliceT, opacity: 1 - r(k, 0.55, 1, 0, 1, Easing.linear), filter: `drop-shadow(0 ${24 * k}px ${30 * k}px rgba(0,0,0,${0.55 * k}))` }}>
            <AbsoluteFill style={{ clipPath: clip }}>
              <Img src={staticFile(p.photo)} style={{ width: W, height: H }} />
            </AbsoluteFill>
          </AbsoluteFill>
        )}
        {cutLine > 0.001 && look === "section" && (
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            <path d={s.path} fill="none" stroke={colors.bronzeLight} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={len} strokeDashoffset={len * (1 - Math.min(1, cutLine))} opacity={Math.min(1, cutLine * 3)}
              style={{ filter: "drop-shadow(0 0 4px rgba(201,171,134,.8))" }} />
          </svg>
        )}
        {labels.map((l, i) => {
          const to = at(l.part);
          return <Label key={l.part} text={l.text} side={l.side ?? "left"} to={to} at={{ x: to.x + l.dx, y: to.y + l.dy }} start={T.labels[i]} fade={labelFade} />;
        })}
      </AbsoluteFill>
      <Img src={staticFile("brand/logo-white.png")} style={{ position: "absolute", top: 70, left: 60, width: 190, opacity: 0.92 }} />
      <div style={{
        position: "absolute", left: 60, bottom: 400, opacity: Math.max(lift, assembly) * labelFade, fontFamily: "JetBrains Mono", fontSize: 22, letterSpacing: 2,
        color: "#F7F8F6", textTransform: "uppercase", textShadow: "0 1px 3px rgba(0,0,0,.7)",
      }}>Illustration · not to scale</div>
    </AbsoluteFill>
  );
};
