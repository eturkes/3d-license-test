# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["opencv-python-headless==4.12.0.88", "numpy>=2,<2.3"]
# ///
"""Register the three published course sheets and compare them with the game routes."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path


import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
HASHES = {
    "A": "ab948adbb364412ade4d65c3a7fb58c93c17c9a9d74d6bb4634e0d8f9608fea2",
    "B": "821dfdf44660dc7bf5fe86a3e2d70fae73aaaf334f3562ffe26bfc87249ab28e",
    "C": "7e706ad393c665640b65e656b7cee4b0ccd04cdebfe5b53ef21f335a83437963",
}


def photo(course):
    url = f"https://japandl.com/uploads/blog/sapporo-license-conversion-route-{course.lower()}-2026.jpg"
    data = subprocess.check_output(["curl", "--fail", "--silent", "--show-error",
                                    "--location", "--max-time", "30", url])
    if hashlib.sha256(data).hexdigest() != HASHES[course]:
        raise ValueError(f"Course {course}: source photo changed; inspect before comparing")
    return cv2.rotate(cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR), cv2.ROTATE_90_CLOCKWISE)


def red(image):
    _, green, r = cv2.split(image.astype(np.int16))
    return (r-green > 12) & (green < 235)


def features(image):
    # Match the stable road outlines, not pen, title, or paper edges.
    mask = cv2.erode((~red(image)).astype(np.uint8)*255, np.ones((7, 7), np.uint8))
    mask[:200] = mask[1020:] = mask[:, :80] = mask[:, 1400:] = 0
    return cv2.SIFT_create().detectAndCompute(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), mask)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--overlays", type=Path, help="Also write the registered photos with the guide line in green.")
    args = parser.parse_args()
    export = """import {routes} from './data/routes.js'; import {grounds} from './data/grounds.js';
        console.log(JSON.stringify(routes.map(r=>[r.id,r.points.map(p=>p.map(v=>v/grounds.scale))])));"""
    routes = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", export], cwd=ROOT))
    base = photo("A")
    base_keys, base_desc = features(base)
    for course, points in routes:
        image = base.copy()
        if course != "A":
            other = photo(course)
            keys, desc = features(other)
            pairs = cv2.BFMatcher().knnMatch(desc, base_desc, k=2)
            matches = [a for a, b in pairs if a.distance < .72*b.distance]
            src = np.float32([keys[m.queryIdx].pt for m in matches])
            dst = np.float32([base_keys[m.trainIdx].pt for m in matches])
            matrix, inliers = cv2.findHomography(src, dst, cv2.RANSAC, 2.5)
            if matrix is None or inliers.sum() < 20:
                raise ValueError(f"Course {course}: cannot align the road outlines")
            image = cv2.warpPerspective(other, matrix, base.shape[1::-1], borderValue=(255, 255, 255))
        ink = red(image)
        distances = cv2.distanceTransform((~ink).astype(np.uint8), cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
        coords = np.rint(points).astype(np.int32)
        samples = distances[coords[:, 1], coords[:, 0]]
        # This measures proximity, not whether the driver visits junctions in the right order.
        print(f"{course} distance to red ink (diagram pixels), median / p99 / max: "
              f"{np.median(samples):.1f} / {np.percentile(samples, 99):.1f} / {samples.max():.1f}")
        if args.overlays:
            args.overlays.mkdir(parents=True, exist_ok=True)
            cv2.polylines(image, [coords], False, (0, 255, 115), 1, cv2.LINE_AA)
            cv2.imwrite(str(args.overlays / f"course-{course}.jpg"), image)

if __name__ == "__main__":
    main()
