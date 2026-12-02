/**
 * "Implant inside" short reel (owner, 2026-12-02): the occlusal implant reveal re-timed to ~16.6 s, with the owner's
 * Roman-Urdu wording, an offer card and a full-colour logo sign-off.
 * Owner notes: "I want it shorter." / "Logo should have original color and reveal logo." / "Still missing that would
 * lead people to watch/create interest."
 *
 * The 3D shot is ImplantRevealOcclusal played through a time map (its `frame` prop; <Freeze> would clamp to this reel's length): the motion runs fast,
 * the reading moments run near real time. Everything else (hook, captions, offer, logo) is drawn here at reel time.
 */
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { clinic, colors } from "../brand";
import { r } from "./ImplantReveal";
import { ImplantRevealOcclusal, implantOcclusalDefaults, occlusalState, type ImplantOcclusalProps } from "./ImplantRevealOcclusal";

/** [source start, source end, speed]. Source = ImplantRevealOcclusal frames (30 fps). */
const SEGMENTS: [number, number, number][] = [
  [0, 60, 1.1], // hook on the real photo (reading speed)
  [60, 222, 2.8], // lift + 360 turn
  [222, 262, 1.8], // explode
  [262, 330, 1.6], // labels write on
  [330, 400, 1.4], // all four labels: read
  [400, 500, 1.9], // clinical reassembly + caption
  [500, 599, 2.4], // lands back in the photo
];
const bounds = (() => {
  let t = 0;
  return SEGMENTS.map(([a, b, sp]) => {
    const o0 = t;
    t += (b - a) / sp;
    return { a, b, o0, o1: t };
  });
})();
export const MOTION_END = Math.round(bounds[bounds.length - 1].o1); 
const OFFER: [number, number] = [MOTION_END, MOTION_END + 78];
const SIGN: [number, number] = [OFFER[1], OFFER[1] + 30];
export const IMPLANT_INSIDE_FRAMES = SIGN[1]; // 429 ≈ 14.3 s (owner: "make it shorter")

/** Reel frame → source frame of the 3D shot. */
export function srcFrame(f: number) {
  for (const s of bounds) if (f < s.o1) return Math.round(s.a + (f - s.o0) * ((s.b - s.a) / (s.o1 - s.o0)));
  return 599;
}
/** Source frame → reel time in seconds (for the score's cue sheet). */
export function reelSeconds(src: number) {
  for (const s of bounds) if (src <= s.b) return (s.o0 + (src - s.a) * ((s.o1 - s.o0) / (s.b - s.a))) / 30;
  return MOTION_END / 30;
}

export type ImplantInsideProps = {
  shot: ImplantOcclusalProps;
  hook: { kicker: string; line: string; accent: string };
  caption: [string, string];
  offer: { title: string; price: number; unit: string; cta: string; nudge: string };
};

export const implantInsideDefaults: ImplantInsideProps = {
  shot: {
    ...implantOcclusalDefaults,
    hud: false,
    cycles: { dir: "cases/implant-molar-2026-12/cycles", frames: "all" },
    // fixture label pulled further from the model (owner: "Fixture annotation is very close to fixture model")
    labelOffsets: { ...implantOcclusalDefaults.labelOffsets, Crown: { dx: 245, dy: -60 }, "Implant fixture": { dx: -215, dy: -40, side: "right" } },
    subLabels: { Crown: "naya daant\n(zirconia)", "Abutment screw": "kasne wala screw", Abutment: "connector", "Implant fixture": "jabray ki haddi mein" },
  },
  // owner, 2026-12-02: "First caption i think should be IMPLANT SE "DANT" KESE LAGTA HAI?"
  hook: { kicker: "• Dental implant · Sialkot", line: 'Implant se "dant" kese lagta hai?', accent: "andar dekhiye…" },
  caption: ["Haddi ke saath jur jata hai –", "roz nikaalna nahi"],
  // owner's edit, 2026-12-02 (PKR 95,000 per tooth): confirm the price is current before posting
  offer: { title: "Implant + zirconia crown", price: 95000, unit: "per daant", cta: `WhatsApp "IMPLANT" · ${clinic.phone}`, nudge: "Kisi apne ka daant missing hai? Unhein bhejein" },
};

const CROWN = { x: 695, y: 1118 }; // centre of the patient's crown in the photo
const mono: React.CSSProperties = { fontFamily: "JetBrains Mono", textTransform: "uppercase", letterSpacing: 3 };
const shadow = "0 3px 14px rgba(28,34,32,.8)";

export const ImplantInsideReel: React.FC<ImplantInsideProps> = (p) => {
  const f = useCurrentFrame();
  const src = srcFrame(f);
  const { lift } = occlusalState(p.shot, src);

  // hook: slow push-in on the crown, eased back out while the crown lifts
  const pushIn = r(f, 0, 54, 0, 1, Easing.bezier(0.3, 0, 0.3, 1)) * (1 - r(f, 54, 100, 0, 1, Easing.bezier(0.5, 0, 0.3, 1)));
  const sign = r(f, SIGN[0], SIGN[0] + 9, 0, 1, Easing.bezier(0.6, 0, 0.2, 1));

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ transform: `scale(${1 + 0.09 * pushIn})`, transformOrigin: `${CROWN.x}px ${CROWN.y}px` }}>
        <ImplantRevealOcclusal {...p.shot} frame={src} />
        <Ring f={f} />
      </AbsoluteFill>
      {/* legibility: a soft dark band behind top text (hook and offer) */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(28,34,32,.78) 0%, rgba(28,34,32,.5) 32%, rgba(28,34,32,0) 52%)", opacity: Math.max(1 - r(f, 44, 60), r(f, OFFER[0], OFFER[0] + 10)) }} />
      <Hook f={f} {...p.hook} />
      <Caption f={f} lines={p.caption} />
      <Offer f={f} {...p.offer} />
      {sign < 1 && <Chip text={lift < 0.3 ? "Real patient · shared with consent" : "3D illustration · not the patient's implant · not to scale"} opacity={(1 - sign) * (lift < 0.3 ? 1 - r(lift, 0.05, 0.3) : r(lift, 0.3, 0.8))} />}
      <LogoBug f={f} hide={sign} />
      {sign > 0 && <SignOff f={f} k={sign} />}
    </AbsoluteFill>
  );
};

/** A bronze dashed ring drawn around the patient's crown: "this one". Annotation only, nothing on the tooth itself. */
const Ring: React.FC<{ f: number }> = ({ f }) => {
  const draw = r(f, 4, 26, 0, 1, Easing.bezier(0.4, 0, 0.2, 1));
  const o = 1 - r(f, 46, 56);
  if (draw <= 0 || o <= 0) return null;
  const len = 2 * Math.PI * 215;
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: o }}>
      <ellipse cx={CROWN.x} cy={CROWN.y} rx={205} ry={225} fill="none" stroke={colors.bronzeLight} strokeWidth={4} strokeLinecap="round"
        strokeDasharray={`${len * draw} ${len}`} transform={`rotate(-110 ${CROWN.x} ${CROWN.y})`} style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,.6))" }} />
    </svg>
  );
};

const Hook: React.FC<{ f: number; kicker: string; line: string; accent: string }> = ({ f, kicker, line, accent }) => {
  const out = r(f, 44, 56);
  if (out >= 1) return null;
  const words = line.split(" ");
  return (
    <div style={{ position: "absolute", left: 60, right: 140, top: 245, opacity: 1 - out }}>
      <div style={{ ...mono, fontSize: 24, color: colors.bronzeLight, opacity: r(f, 0, 6), textShadow: shadow }}>{kicker}</div>
      <div style={{ marginTop: 14, fontFamily: "Oswald", fontWeight: 700, fontSize: 84, lineHeight: 1.02, color: "#F7F8F6", textTransform: "uppercase", textShadow: shadow }}>
        {words.map((w, i) => {
          const k = r(f, i * 2, i * 2 + 6, 0, 1, Easing.bezier(0.2, 0, 0.2, 1)); // the line is there from the very first frames
          return <span key={i} style={{ display: "inline-block", marginRight: 22, opacity: k, transform: `translateY(${(1 - k) * 24}px)` }}>{w}</span>;
        })}
      </div>
      <div style={{ marginTop: 6, fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 68, color: colors.bronzeLight, textShadow: shadow,
        opacity: r(f, 14, 22), transform: `translateX(${(1 - r(f, 14, 26, 0, 1, Easing.bezier(0.2, 0, 0.2, 1))) * -20}px)` }}>{accent}</div>
    </div>
  );
};

const Caption: React.FC<{ f: number; lines: [string, string] }> = ({ f, lines }) => {
  const a = Math.round(reelSeconds(410) * 30), b = Math.round(reelSeconds(560) * 30);
  const o = r(f, a, a + 8) * (1 - r(f, b - 8, b));
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 60, right: 140, top: 1270, textAlign: "center", opacity: o, fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 52, lineHeight: 1.12, textShadow: shadow }}>
      <div style={{ color: "#F7F8F6" }}>{lines[0]}</div>
      <div style={{ color: colors.bronzeLight, opacity: r(f, a + 12, a + 20) }}>{lines[1]}</div>
    </div>
  );
};

const Offer: React.FC<{ f: number; title: string; price: number; unit: string; cta: string; nudge: string }> = ({ f, title, price, unit, cta, nudge }) => {
  const s = OFFER[0];
  if (f < s || f >= SIGN[0] + 9) return null;
  const k = (a: number, b: number) => r(f, s + a, s + b, 0, 1, Easing.bezier(0.2, 0, 0.2, 1));
  const n = Math.round(interpolate(f, [s + 8, s + 28], [0, price], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.2, 0.6, 0.3, 1) }) / 100) * 100;
  return (
    <div style={{ position: "absolute", left: 60, right: 140, top: 245, textShadow: shadow }}>
      <div style={{ ...mono, fontSize: 24, color: colors.bronzeLight, opacity: k(0, 6) }}>• Offer · Dental House Sialkot</div>
      <div style={{ marginTop: 14, fontFamily: "Oswald", fontWeight: 700, fontSize: 70, color: "#F7F8F6", textTransform: "uppercase", opacity: k(2, 10), transform: `translateY(${(1 - k(2, 12)) * 20}px)` }}>{title}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 18, whiteSpace: "nowrap", marginTop: 4, opacity: k(6, 12) }}>
        <span style={{ fontFamily: "Oswald", fontWeight: 700, fontSize: 124, lineHeight: 1, color: colors.bronzeLight }}>PKR {n.toLocaleString("en-US")}</span>
        <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 58, color: "#F7F8F6", opacity: k(26, 34) }}>{unit}</span>
      </div>
      <div style={{ height: 5, width: 260 * k(28, 40), background: colors.bronze, marginTop: 14 }} />
      <div style={{ ...mono, fontSize: 30, letterSpacing: 2, color: "#F7F8F6", marginTop: 24, opacity: k(34, 42) }}>{cta}</div>
      <div style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 44, color: colors.bronzeLight, marginTop: 10, opacity: k(44, 52) }}>{nudge}</div>
    </div>
  );
};

const Chip: React.FC<{ text: string; opacity: number }> = ({ text, opacity }) =>
  opacity > 0.001 ? <div style={{ ...mono, position: "absolute", left: 60, bottom: 400, fontSize: 22, letterSpacing: 2, color: "#F7F8F6", opacity, textShadow: "0 1px 3px rgba(0,0,0,.7)" }}>{text}</div> : null;

/** Full-colour logo on a light pill (the colour logo is dark: it needs a light ground). Revealed: pill wipes open, logo slides in. */
const LogoBug: React.FC<{ f: number; hide: number }> = ({ f, hide }) => {
  const open = r(f, 2, 14, 0, 1, Easing.bezier(0.6, 0, 0.2, 1));
  const logo = r(f, 8, 22, 0, 1, Easing.bezier(0.2, 0, 0.2, 1));
  if (open <= 0 || hide >= 1) return null;
  return (
    <div style={{ position: "absolute", top: 66, left: 60, width: 216, height: 100, borderRadius: 20, background: "#F7F8F6",
      boxShadow: "0 6px 20px rgba(0,0,0,.35)", clipPath: `inset(0 ${(1 - open) * 100}% 0 0 round 20px)`, opacity: 1 - hide }}>
      <Img src={staticFile("brand/logo.png")} style={{ position: "absolute", left: 22, top: 13, width: 172, opacity: logo, transform: `translateX(${(1 - logo) * -14}px)` }} />
    </div>
  );
};

/** Sign-off: light card wipes up, the full-colour logo reveals left to right, handle + phone underneath. */
const SignOff: React.FC<{ f: number; k: number }> = ({ f, k }) => {
  const s = SIGN[0];
  const reveal = r(f, s + 6, s + 20, 0, 1, Easing.bezier(0.5, 0, 0.2, 1));
  const line = r(f, s + 16, s + 26);
  return (
    <AbsoluteFill style={{ background: "#F7F8F6", clipPath: `inset(${(1 - k) * 100}% 0 0 0)`, alignItems: "center", justifyContent: "center" }}>
      <div style={{ transform: `translateY(-90px) scale(${0.94 + 0.06 * reveal})`, clipPath: `inset(-10px ${(1 - reveal) * 100}% -10px -10px)` }}>
        <Img src={staticFile("brand/logo.png")} style={{ width: 620 }} />
      </div>
      <div style={{ ...mono, position: "absolute", top: 1150, fontSize: 30, letterSpacing: 3, color: colors.slate, opacity: line }}>
        {clinic.instagram} · {clinic.phone}
      </div>
      <div style={{ position: "absolute", top: 1200, width: 120 * line, height: 4, background: colors.bronze }} />
    </AbsoluteFill>
  );
};
