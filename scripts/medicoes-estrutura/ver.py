"""Imagem simples de STLs binários (vista em ângulo, z-buffer), só para conferir a olho. Uso: ver.py saida.png eixo a.stl b.stl …"""
import sys, numpy as np
from PIL import Image
def ler(a):
    d = np.fromfile(a, np.uint8)[84:].reshape(-1, 50)[:, 12:48].copy().view('<f4').reshape(-1, 3, 3)
    return d.astype(float)
W = 620; ims = []
for a in sys.argv[3:]:
    t = ler(a); e = int(sys.argv[2])
    t = t if e == 2 else t[:, :, [1, 2, 0]]
    ang, inc = np.radians(35), np.radians(38)
    x = t[..., 0] * np.cos(ang) - t[..., 1] * np.sin(ang); y = t[..., 0] * np.sin(ang) + t[..., 1] * np.cos(ang)
    u, v, w = x, t[..., 2] * np.cos(inc) + y * np.sin(inc), -y * np.cos(inc) + t[..., 2] * np.sin(inc)
    k = (W - 20) / max(np.ptp(u), np.ptp(v)); u = (u - u.min()) * k + 10; v = (v.max() - v) * k + 10
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    s = 70 + 170 * np.abs(n @ np.array([.4, -.6, .69]))
    z = np.full((W, W), -1e9); im = np.full((W, W), 255.)
    for i in range(len(t)):
        a_, b_, c_ = [(u[i, j], v[i, j]) for j in range(3)]
        x0, x1 = int(max(0, min(u[i]))), int(min(W - 1, max(u[i])) + 1); y0, y1 = int(max(0, min(v[i]))), int(min(W - 1, max(v[i])) + 1)
        D = (b_[0]-a_[0])*(c_[1]-a_[1])-(c_[0]-a_[0])*(b_[1]-a_[1])
        if abs(D) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        p = ((X-a_[0])*(c_[1]-a_[1])-(c_[0]-a_[0])*(Y-a_[1]))/D; q = ((b_[0]-a_[0])*(Y-a_[1])-(X-a_[0])*(b_[1]-a_[1]))/D
        m = (p >= -1e-6) & (q >= -1e-6) & (p + q <= 1 + 1e-6); Z = w[i, 0] + p*(w[i, 1]-w[i, 0]) + q*(w[i, 2]-w[i, 0])
        X, Y, Z = X[m], Y[m], Z[m]; ok = (X < W) & (Y < W); X, Y, Z = X[ok], Y[ok], Z[ok]; f = Z > z[Y, X]; z[Y[f], X[f]] = Z[f]; im[Y[f], X[f]] = s[i]
    ims.append(im)
Image.fromarray(np.hstack(ims).astype('uint8')).save(sys.argv[1])
