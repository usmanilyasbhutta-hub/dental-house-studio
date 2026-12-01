/**
 * Export the occlusal implant reveal for Cycles: the patient's anatomic crown (OBJ, model space, photo UVs) and,
 * per frame, the camera and each part's world matrix (same motion as the Remotion composition).
 * Usage: npx tsx scripts/blender/export_implant_occlusal.ts <outDir> [frames, e.g. 140,170,300 | all]
 */
import fs from "fs";
import path from "path";
import { anatomicCrownGeometry, partMatrices, rig, FOV, W, H } from "../../src/templates/ImplantReveal";
import { implantOcclusalDefaults, occlusalState, IMPLANT_OCCLUSAL_FRAMES } from "../../src/templates/ImplantRevealOcclusal";

const [outDir = "out/implant-occlusal-cycles", which = "all"] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const p = implantOcclusalDefaults;

// crown mesh
const geo = anatomicCrownGeometry(p);
const P = geo.attributes.position, U = geo.attributes.uv, N = geo.attributes.normal, I = geo.index!;
const lines: string[] = ["# DHS anatomic crown (model space, mm)"];
for (let i = 0; i < P.count; i++) lines.push(`v ${P.getX(i)} ${P.getY(i)} ${P.getZ(i)}`);
// Cycles only ever shows the lifted crown, so its walls sample the smooth colour fill just outside the outline
// (consistently, top to bottom) instead of switching between the photo's bright crown edge and the fill.
const { M, TOP_ROWS, WALL_ROWS, centre } = geo.userData as { M: number; TOP_ROWS: number; WALL_ROWS: number; centre: { x: number; y: number } };
for (let i = 0; i < U.count; i++) {
  let u = U.getX(i), v = U.getY(i);
  const row = i === 0 ? 0 : Math.floor((i - 1) / M) + 1;
  if (row > TOP_ROWS && i < 1 + (TOP_ROWS + WALL_ROWS) * M) {
    const t = (row - TOP_ROWS) / WALL_ROWS, k = 1.07 + 0.2 * t;
    const x = u * W, y = (1 - v) * H;
    u = (centre.x + (x - centre.x) * k) / W;
    v = 1 - (centre.y + (y - centre.y) * k) / H;
  }
  lines.push(`vt ${u} ${v}`);
}
for (let i = 0; i < N.count; i++) lines.push(`vn ${N.getX(i)} ${N.getY(i)} ${N.getZ(i)}`);
for (let i = 0; i < I.count; i += 3) {
  const [a, b, c] = [I.getX(i) + 1, I.getX(i + 1) + 1, I.getX(i + 2) + 1];
  lines.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`);
}
fs.writeFileSync(path.join(outDir, "crown.obj"), lines.join("\n"));

// poses
const baseY = { Crown: 0, "Abutment screw": 7.13, Abutment: 10.68, "Implant fixture": 0 } as const;
const frames = which === "all" ? Array.from({ length: IMPLANT_OCCLUSAL_FRAMES }, (_, i) => i) : which.split(",").map(Number);
const poses = frames.map((f) => {
  const s = occlusalState(p, f);
  return { frame: f, lit: s.lit, crownOn: s.crownOn, dist: rig(s.pNow).dist, parts: partMatrices(s.pNow, s.explode, baseY) };
}).filter((x) => x.lit > 0.001 && x.crownOn > 0.001);
fs.writeFileSync(path.join(outDir, "poses.json"), JSON.stringify({ fov: FOV, width: W, height: H, poses }));
console.log(`crown.obj + ${poses.length} poses → ${outDir}`);
