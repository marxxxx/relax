# Look-regression check for screenshots: compares every PNG in NEW with the same name in BASE by mean luma.
# Usage: python3 tools/shot-diff.py BASE_DIR NEW_DIR
# Prints per file: global mean-luma delta and the worst 8x8-grid-cell delta (0-255). Exit 1 if any file exceeds
# GLOBAL_MAX / CELL_MAX or has no counterpart in BASE. Thresholds tolerate film grain, fire flicker and moving animals.
import sys, os
import numpy as np
from PIL import Image

GLOBAL_MAX, CELL_MAX, GRID = 4.0, 12.0, 8

def luma(p):
    a = np.asarray(Image.open(p).convert('RGB'), dtype=np.float64)
    return a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114

def cells(l):
    h, w = l.shape
    return np.array([[l[i*h//GRID:(i+1)*h//GRID, j*w//GRID:(j+1)*w//GRID].mean() for j in range(GRID)] for i in range(GRID)])

def main(base, new):
    fails = 0
    for f in sorted(x for x in os.listdir(new) if x.endswith('.png')):
        b = os.path.join(base, f)
        if not os.path.exists(b):
            print(f'FAIL {f}: missing in {base}'); fails += 1; continue
        lb, ln = luma(b), luma(os.path.join(new, f))
        if lb.shape != ln.shape:
            print(f'FAIL {f}: size {ln.shape} != {lb.shape}'); fails += 1; continue
        g = ln.mean() - lb.mean(); c = np.abs(cells(ln) - cells(lb)).max()
        bad = abs(g) > GLOBAL_MAX or c > CELL_MAX; fails += bad
        print(f'{"FAIL" if bad else "OK  "} {f}: global {g:+.2f}  cell {c:.2f}')
    print(f'{fails} failing'); return 1 if fails else 0

if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__ or 'usage: shot-diff.py BASE NEW')
    sys.exit(main(sys.argv[1], sys.argv[2]))
