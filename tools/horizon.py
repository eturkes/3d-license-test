"""Regenerate data/horizon.js using GSI elevation tiles (Python 3 + Pillow)."""
import io
import json
import math
import pathlib
import subprocess
from functools import cache

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
LAT, LON = 43.13584, 141.22959
ZOOM = 9
WORLD = 256 * 2**ZOOM
ORIGIN_X = (180 + LON) / 360 * WORLD
ORIGIN_Y = (1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) / 2 * WORLD
METRES = 40075017 * math.cos(math.radians(LAT)) / WORLD


@cache
def tile(x, y):
    url = f"https://cyberjapandata.gsi.go.jp/xyz/dem_png/{ZOOM}/{x}/{y}.png"
    body = subprocess.check_output(["curl", "-fsSL", "--retry", "2", url])
    return Image.open(io.BytesIO(body)).convert("RGB")


def elevation(i, j):
    r, g, b = tile(i // 256, j // 256).getpixel((i % 256, j % 256))
    value = 65536 * r + 256 * g + b
    return value / 100 if value < 8388608 else 0


def sample(x, y):
    i, j = math.floor(x), math.floor(y)
    u, v = x - i, y - j
    return round((1 - v) * ((1 - u) * elevation(i, j) + u * elevation(i + 1, j))
                 + v * ((1 - u) * elevation(i, j + 1) + u * elevation(i + 1, j + 1)))


def rings():
    for radius in range(900, 22201, 450):
        values = []
        for i in range(240):
            bearing = math.radians(202 + 1.5 * i)
            values.append(sample(ORIGIN_X + radius / METRES * math.sin(bearing),
                                 ORIGIN_Y - radius / METRES * math.cos(bearing)))
        yield values


lines = [json.dumps(r, separators=(",", ":")) for r in rings()]
(ROOT / "data/horizon.js").write_text(
    "// Ground elevation (m): GSI dem_png. Regenerate with tools/horizon.py.\n"
    + "export const elevationRings = [\n" + ",\n".join(lines) + "\n];\n")
