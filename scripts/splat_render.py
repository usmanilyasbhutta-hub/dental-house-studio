#!/usr/bin/env python3
"""CPU Gaussian-splat renderer (no GPU needed) for the KIRI Engine scan of Commissioner Road (owner's own drive video).

Standard 3DGS forward pass: per-splat 3D covariance → 2D covariance (EWA), depth sort, front-to-back alpha blending with
early termination; colour = SH degree 0. Compiled with Numba.

Scene: /home/user/work/kiri/model/3DGS.ply + cameras.json (300 frames of the reconstructed drive, OpenCV camera axes).
Usage:
  python3 scripts/splat_render.py still  <cam_index> [up back pitch] → qc/earth-zoom/splat_<i>.png
"""
import json, math, sys, time
from pathlib import Path
import numpy as np
from numba import njit
from plyfile import PlyData
from PIL import Image

SCENE = Path("/home/user/work/kiri/model")
ROOT = Path(__file__).resolve().parent.parent
C0 = 0.28209479177387814


def load(path=SCENE / "3DGS.ply", min_opacity=0.02, max_scale=None):
    v = PlyData.read(str(path))["vertex"].data
    xyz = np.stack([v["x"], v["y"], v["z"]], 1).astype(np.float32)
    rgb = np.clip(0.5 + C0 * np.stack([v["f_dc_0"], v["f_dc_1"], v["f_dc_2"]], 1), 0, 1).astype(np.float32)
    op = (1 / (1 + np.exp(-v["opacity"]))).astype(np.float32)
    sc = np.exp(np.stack([v["scale_0"], v["scale_1"], v["scale_2"]], 1)).astype(np.float32)
    q = np.stack([v["rot_0"], v["rot_1"], v["rot_2"], v["rot_3"]], 1).astype(np.float32)
    q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-12
    keep = op > min_opacity
    if max_scale is not None:
        keep &= sc.max(1) < max_scale        # drop big faint smear splats (floaters)
    xyz, rgb, op, sc, q = xyz[keep], rgb[keep], op[keep], sc[keep], q[keep]
    w, x, y, z = q.T
    R = np.stack([
        1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
        2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
        2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], 1).reshape(-1, 3, 3)
    M = R * sc[:, None, :]
    cov = M @ M.transpose(0, 2, 1)  # Σ = R S Sᵀ Rᵀ
    return xyz, rgb, op, cov.astype(np.float32)


def cameras():
    c = json.loads((SCENE / "cameras.json").read_text())
    return sorted(c, key=lambda x: x["img_name"])


@njit(cache=True, fastmath=True)
def raster(order, u, v, ca, cb, cc, rad, rgb, op, W, H, bg):
    img = np.zeros((H, W, 3), np.float32)
    T = np.ones((H, W), np.float32)
    for k in range(order.shape[0]):
        i = order[k]
        r = rad[i]
        x0 = max(0, int(u[i] - r)); x1 = min(W - 1, int(u[i] + r))
        y0 = max(0, int(v[i] - r)); y1 = min(H - 1, int(v[i] + r))
        a, b, c = ca[i], cb[i], cc[i]
        o = op[i]
        for py in range(y0, y1 + 1):
            dy = py - v[i]
            for px in range(x0, x1 + 1):
                t = T[py, px]
                if t < 1e-3:
                    continue
                dx = px - u[i]
                pw = -0.5 * (a * dx * dx + c * dy * dy) - b * dx * dy
                if pw > 0:
                    continue
                al = min(0.99, o * math.exp(pw))
                if al < 1.0 / 255:
                    continue
                img[py, px, 0] += rgb[i, 0] * al * t
                img[py, px, 1] += rgb[i, 1] * al * t
                img[py, px, 2] += rgb[i, 2] * al * t
                T[py, px] = t * (1 - al)
    for py in range(H):
        for px in range(W):
            for ch in range(3):
                img[py, px, ch] += bg[ch] * T[py, px]
    return img


def render(scene, Rcw, C, fy, W=540, H=960, near=0.05, bg=(0.75, 0.84, 0.92), near_cull=0.0):
    """Rcw: camera-to-world rotation (OpenCV axes), C: camera centre, fy: focal (px) at this resolution."""
    xyz, rgb, op, cov = scene
    Rwc = Rcw.T
    t = (xyz - C) @ Rwc.T          # camera coords
    z = t[:, 2]
    fx = fy
    cx, cy = W / 2, H / 2
    ok = z > max(near, near_cull)            # floaters close to the camera path are reconstruction noise
    u = fx * t[:, 0] / np.maximum(z, 1e-6) + cx
    v = fy * t[:, 1] / np.maximum(z, 1e-6) + cy
    ok &= (u > -W * 0.3) & (u < W * 1.3) & (v > -H * 0.3) & (v < H * 1.3)
    idx = np.nonzero(ok)[0]
    tz, tx, ty = z[idx], t[idx, 0], t[idx, 1]
    # J W Σ Wᵀ Jᵀ
    J = np.zeros((idx.size, 2, 3), np.float32)
    J[:, 0, 0] = fx / tz; J[:, 0, 2] = -fx * tx / tz ** 2
    J[:, 1, 1] = fy / tz; J[:, 1, 2] = -fy * ty / tz ** 2
    Wm = Rwc.astype(np.float32)
    T = J @ Wm
    S2 = T @ cov[idx] @ T.transpose(0, 2, 1)
    A = S2[:, 0, 0] + 0.3; B = S2[:, 0, 1]; Cc = S2[:, 1, 1] + 0.3
    det = A * Cc - B * B
    good = det > 1e-8
    inv_a, inv_b, inv_c = Cc / det, -B / det, A / det
    mid = 0.5 * (A + Cc)
    lam = mid + np.sqrt(np.maximum(0.1, mid * mid - det))
    rad = np.minimum(np.ceil(3 * np.sqrt(lam)), 220)
    good &= rad >= 0.5
    sel = idx[good]
    order_local = np.argsort(z[sel])  # front to back
    n = sel.size
    uu = np.zeros(len(xyz), np.float32); vv = uu.copy(); aa = uu.copy(); bb = uu.copy(); cc = uu.copy(); rr = uu.copy()
    uu[sel] = u[sel]; vv[sel] = v[sel]
    aa[sel] = inv_a[good]; bb[sel] = inv_b[good]; cc[sel] = inv_c[good]; rr[sel] = rad[good]
    img = raster(sel[order_local].astype(np.int64), uu, vv, aa, bb, cc, rr, rgb, op, W, H, np.array(bg, np.float32))
    return (np.clip(img, 0, 1) * 255).astype(np.uint8), n


def cam_pose(cams, i, up=0.0, back=0.0, pitch=0.0):
    c = cams[i]
    R = np.array(c["rotation"], np.float64); C = np.array(c["position"], np.float64)
    yax, zax = R[:, 1], R[:, 2]
    C = C - up * yax - back * zax           # OpenCV: up = −y, forward = +z
    a = -math.radians(pitch)                 # positive pitch = tilt DOWN (OpenCV y points down)
    Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    R = R @ Rx
    return R, C, c


if __name__ == "__main__" and sys.argv[1] == "still":
    scene = load(); cams = cameras()
    print("splats", len(scene[0]))
    out = ROOT / "qc/earth-zoom"; out.mkdir(parents=True, exist_ok=True)
    i = int(sys.argv[2]); up, back, pitch = (float(x) for x in (sys.argv[3:6] if len(sys.argv) > 5 else (0, 0, 0)))
    R, C, c = cam_pose(cams, i, up, back, pitch)
    H = 960; fy = c["fy"] * H / c["height"]
    t0 = time.time(); img, n = render(scene, R.astype(np.float32), C.astype(np.float32), fy, 540, H)
    print("drawn", n, "time", round(time.time() - t0, 2), "s")
    Image.fromarray(img).save(out / f"splat_{i}_{up}_{back}_{pitch}.png")


# ---- drone flight through the scan: smoothed real drive path, raised a little, tilted down ----------------------------------
def flight(n_frames=165, start=2, end=286, raise_=0.05, pitch=5.0, W=810, H=1440, out=Path("/home/user/work/kiri/flight")):
    scene = load(); cams = cameras()
    P = np.array([c["position"] for c in cams], np.float64)
    Ys = np.array([np.array(c["rotation"])[:, 1] for c in cams])   # camera y (down) axes in world
    k = 9
    ker = np.ones(2 * k + 1) / (2 * k + 1)
    Ps = np.stack([np.convolve(np.pad(P[:, j], k, mode="edge"), ker, "valid") for j in range(3)], 1)
    down = Ys.mean(0); down /= np.linalg.norm(down)
    out.mkdir(parents=True, exist_ok=True)
    fy = cams[0]["fy"] * H / cams[0]["height"] * 0.92      # a touch wider than the phone
    for f in range(n_frames):
        s = start + (end - start) * (0.5 - 0.5 * math.cos(math.pi * f / (n_frames - 1))) ** 0.9 if False else start + (end - start) * f / (n_frames - 1)
        i0 = int(s); a = s - i0; i1 = min(i0 + 1, len(Ps) - 1)
        C = Ps[i0] * (1 - a) + Ps[i1] * a
        j0, j1 = max(0, i0 - 12), min(len(Ps) - 1, i0 + 12)
        fwd = Ps[j1] - Ps[j0]; fwd -= down * (fwd @ down); fwd /= np.linalg.norm(fwd)
        right = np.cross(down, fwd); right /= np.linalg.norm(right)
        th = math.radians(pitch)
        z = fwd * math.cos(th) + down * math.sin(th)     # look slightly down
        y = np.cross(z, right); y /= np.linalg.norm(y)
        R = np.stack([right, y, z], 1)                    # OpenCV: x right, y down, z forward
        Cc = C - down * raise_
        p = out / f"{f:04d}.png"
        if p.exists(): continue
        t0 = time.time()
        img, n = render(scene, R.astype(np.float32), Cc.astype(np.float32), fy, W, H)
        Image.fromarray(img).save(p)
        print("frame", f, round(time.time() - t0, 1), "s", flush=True)


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "flight":
    flight()
