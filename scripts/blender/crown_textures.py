"""Crown colour map for Cycles, same recipe as the Remotion crown (src/templates/ImplantReveal.tsx):
the patient's crown inside its traced outline, its own shading grown outward (so walls never pick up gum),
photo glare and dark contact seams calmed. Usage: python3 crown_textures.py <photo> <outline.json> <out.png>"""
import json, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

photo, outline_json, out = sys.argv[1:4]
im = Image.open(photo).convert("RGB")
W, H = im.size
pts = [tuple(p) for p in json.load(open(outline_json))]
mask = Image.new("L", (W, H), 0)
ImageDraw.Draw(mask).polygon(pts, fill=255)
only = Image.new("RGBA", (W, H))
only.paste(im, (0, 0), mask)
xs, ys = [p[0] for p in pts], [p[1] for p in pts]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
# smooth outward fill (normalised convolution): every pixel outside the outline takes a soft average of the
# nearby crown pixels, so walls the photo never saw get the crown's own colour without blocks or seams
rgb = np.asarray(im).astype(np.float32)
# sample only well inside the outline (a hand trace can graze gum or a dark contact seam at the very edge)
m = cv2.erode((np.asarray(mask) > 0).astype(np.uint8), np.ones((15, 15), np.uint8)).astype(np.float32)
fill = np.zeros_like(rgb)
wsum = np.zeros_like(m)
for rad in (12, 30, 70, 160):
    num = cv2.GaussianBlur(rgb * m[..., None], (0, 0), rad)
    den = cv2.GaussianBlur(m, (0, 0), rad)
    ok = (den > 1e-3) & (wsum < 1e-3)
    fill[ok] = num[ok] / den[ok, None]
    wsum[ok] = 1
fill[wsum < 1e-3] = (184, 150, 112)
out_rgb = fill * (1 - m[..., None]) + rgb * m[..., None]
canvas = Image.fromarray(out_rgb.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
a = np.asarray(canvas).astype(np.float32)
lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
k = np.where(lum > 185, 185 / np.maximum(lum, 1), np.where(lum < 100, 100 / np.maximum(lum, 1), 1.0))[..., None]
a = np.clip(a * k * 1.04 + np.array([4, 3, 0], np.float32), 0, 255)
# keep every pixel on the crown's own shade: chroma pulled to the crown's median tint (no red gum streaks)
med = np.median(rgb[m > 0], axis=0)
tint = med / max(med @ np.array([0.299, 0.587, 0.114]), 1)
# owner, 2026-12-02: "I need crown that is just like in the photo": the patient's own shade (the clinic zirconia
# photos were only a guide to 3D form). Only a touch of neutral ivory to take out the red mouth-light cast.
tint = 0.85 * tint + 0.15 * np.array([1.09, 1.0, 0.77], np.float32)
a = np.clip(0.2 * a + 0.8 * a.mean(axis=-1, keepdims=True), 0, 255)  # drop the photo's red cast before re-tinting
lum2 = a @ np.array([0.299, 0.587, 0.114], np.float32)
a = np.clip(0.25 * a + 0.75 * lum2[..., None] * tint, 0, 255)
Image.fromarray(a.astype(np.uint8)).save(out)
print("albedo →", out)
