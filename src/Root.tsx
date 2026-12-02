import React from "react";
import { Composition } from "remotion";
import { video } from "./brand";
import { staticFile } from "remotion";
import { brief as briefSchema, footagePaths, type Word } from "./brief/schema";
import { durationSeconds } from "./brief/timing";
import { demoCase, demoEducation, demoOffer } from "./demo-briefs";
import { loadBrandFonts } from "./templates/shared/fonts";
import { Video, type VideoProps } from "./Video";
import { EffectsGallery, galleryFrames } from "./fx/Gallery";
import { FootageGallery, footageGalleryFrames } from "./fx/FootageGallery";
import { FootageGallery2, footageGallery2Frames } from "./fx/FootageGallery2";
import { EffectsGallery3, effectsGallery3Frames } from "./fx/EffectsGallery3";
import { FootageGallery3, footageGallery3Frames } from "./fx/FootageGallery3";
import { LooksGallery, looksGalleryFrames } from "./fx/LooksGallery";
import { photoSizes } from "./templates/PhotoLayout";
import { ImplantReveal, IMPLANT_REVEAL_FRAMES, implantRevealDefaults } from "./templates/ImplantReveal";
import { ImplantRevealOcclusal, IMPLANT_OCCLUSAL_FRAMES, implantOcclusalDefaults } from "./templates/ImplantRevealOcclusal";
import { ImplantInsideReel, IMPLANT_INSIDE_FRAMES, implantInsideDefaults } from "./templates/ImplantInsideReel";

loadBrandFonts();

const calc = async ({ props }: { props: VideoProps }) => {
  const b = briefSchema.parse(props.brief); // fail loudly on bad props
  let words: Word[] | undefined = props.words;
  if (b.type === "talking-head" && !words) {
    const res = await fetch(staticFile(footagePaths(b.id).words));
    if (!res.ok) throw new Error(`Missing ${footagePaths(b.id).words}: run npm run prep -- <brief> first`);
    words = (await res.json()) as Word[];
  }
  const srcs = b.type === "photo-layout" ? b.photos.map((p) => p.src) : b.type === "anatomy-map" ? b.scenes.map((s) => s.photo) : null;
  const sizes = srcs ? (props.sizes ?? (await photoSizes(srcs))) : props.sizes;
  return { durationInFrames: Math.round(durationSeconds(b) * video.fps), props: { ...props, brief: b, words, sizes } };
};

const common = { component: Video, fps: video.fps, width: video.width, height: video.height, durationInFrames: 1, calculateMetadata: calc };

export const Root: React.FC = () => (
  <>
    {/* "Video" is what scripts/render.ts uses; the other three are previews in Studio. */}
    <Composition id="Video" {...common} defaultProps={{ brief: demoOffer }} />
    <Composition id="Offer" {...common} defaultProps={{ brief: demoOffer }} />
    <Composition id="Education" {...common} defaultProps={{ brief: demoEducation }} />
    <Composition id="ClinicalCase" {...common} defaultProps={{ brief: demoCase }} />
    <Composition id="FootageFxGallery" component={FootageGallery} fps={video.fps} width={video.width} height={video.height} durationInFrames={footageGalleryFrames} />
    <Composition id="FootageFxGallery2" component={FootageGallery2} fps={video.fps} width={video.width} height={video.height} durationInFrames={footageGallery2Frames} />
    <Composition id="FootageFxGallery3" component={FootageGallery3} fps={video.fps} width={video.width} height={video.height} durationInFrames={footageGallery3Frames} />
    <Composition id="LooksGallery" component={LooksGallery} fps={video.fps} width={video.width} height={video.height} durationInFrames={looksGalleryFrames} />
    <Composition id="EffectsGallery3" component={EffectsGallery3} fps={video.fps} width={video.width} height={video.height} durationInFrames={effectsGallery3Frames} />
    <Composition id="ImplantReveal" component={ImplantReveal} fps={video.fps} width={video.width} height={video.height} durationInFrames={IMPLANT_REVEAL_FRAMES} defaultProps={implantRevealDefaults} />
    <Composition id="ImplantRevealOcclusal" component={ImplantRevealOcclusal} fps={video.fps} width={video.width} height={video.height} durationInFrames={IMPLANT_OCCLUSAL_FRAMES} defaultProps={implantOcclusalDefaults} />
    <Composition id="ImplantInsideReel" component={ImplantInsideReel} fps={video.fps} width={video.width} height={video.height} durationInFrames={IMPLANT_INSIDE_FRAMES} defaultProps={implantInsideDefaults} />
    <Composition id="EffectsGallery" component={EffectsGallery} fps={video.fps} width={video.width} height={video.height} durationInFrames={galleryFrames} />
  </>
);
