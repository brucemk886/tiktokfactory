from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np


VIDEOS = {
    "latest_0826": Path(r"C:\Users\111\Videos\方块跑酷模拟器\minecraft-parkour-2026-08-17T08-26-44-016Z.mp4"),
    "latest_0758": Path(r"C:\Users\111\Videos\方块跑酷模拟器\minecraft-parkour-2026-08-17T07-58-32-504Z.mp4"),
    "local_0658": Path(r"C:\Users\111\Videos\方块跑酷模拟器\minecraft-parkour-2026-08-17T06-58-14-523Z.mp4"),
    "local_0629": Path(r"C:\Users\111\Videos\方块跑酷模拟器\minecraft-parkour-2026-08-17T06-29-26-166Z.mp4"),
    "reference": Path(r"C:\Users\111\Downloads\snaptik_7612054487041117470_v3.mp4"),
}


def percentile(values: list[float], value: float) -> float:
    return float(np.percentile(np.asarray(values), value)) if values else 0.0


def phash(gray: np.ndarray) -> np.ndarray:
    reduced = cv2.resize(gray, (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32)
    coeffs = cv2.dct(reduced)[:8, :8]
    return coeffs > np.median(coeffs[1:])


def analyze(path: Path) -> dict[str, float | int]:
    capture = cv2.VideoCapture(str(path))
    fps = capture.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    duration = total_frames / fps
    limit_frames = int(min(duration, 60.0) * fps)
    sample_stride = max(1, int(round(fps / 10.0)))
    diversity_stride = max(1, int(round(fps * 3.0 / sample_stride)))

    saturation: list[float] = []
    luminance: list[float] = []
    contrast: list[float] = []
    sharpness: list[float] = []
    outer_sharpness: list[float] = []
    frame_change: list[float] = []
    flow_median: list[float] = []
    flow_p90: list[float] = []
    rotation: list[float] = []
    translation: list[float] = []
    translation_x: list[float] = []
    translation_y: list[float] = []
    dark_pixel_fraction: list[float] = []
    bright_pixel_fraction: list[float] = []
    hashes: list[np.ndarray] = []
    snapshot_luminance: list[float] = []
    snapshot_saturation: list[float] = []
    snapshot_histograms: list[np.ndarray] = []

    previous_gray: np.ndarray | None = None
    frame_index = 0
    sampled = 0
    while frame_index < limit_frames:
        ok, frame = capture.read()
        if not ok:
            break
        if frame_index % sample_stride != 0:
            frame_index += 1
            continue

        small = cv2.resize(frame, (180, 320), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
        saturation.append(float(np.mean(hsv[:, :, 1])))
        luminance.append(float(np.mean(gray)))
        contrast.append(float(np.std(gray)))
        sharpness.append(float(cv2.Laplacian(gray, cv2.CV_32F).var()))
        top_sharpness = float(cv2.Laplacian(gray[:96], cv2.CV_32F).var())
        bottom_sharpness = float(cv2.Laplacian(gray[224:], cv2.CV_32F).var())
        outer_sharpness.append((top_sharpness + bottom_sharpness) / 2)
        dark_pixel_fraction.append(float(np.mean(gray < 32)))
        bright_pixel_fraction.append(float(np.mean(gray > 224)))

        if sampled % diversity_stride == 0:
            hashes.append(phash(gray))
            snapshot_luminance.append(float(np.mean(gray)))
            snapshot_saturation.append(float(np.mean(hsv[:, :, 1])))
            histogram = cv2.calcHist([hsv], [0, 1], None, [24, 24], [0, 180, 0, 256])
            snapshot_histograms.append(cv2.normalize(histogram, None).flatten())

        if previous_gray is not None:
            frame_change.append(float(np.mean(cv2.absdiff(gray, previous_gray))))
            flow = cv2.calcOpticalFlowFarneback(
                previous_gray,
                gray,
                None,
                0.5,
                3,
                15,
                3,
                5,
                1.2,
                0,
            )
            magnitude = np.linalg.norm(flow, axis=2)
            flow_median.append(float(np.median(magnitude)))
            flow_p90.append(float(np.percentile(magnitude, 90)))

            features = cv2.goodFeaturesToTrack(previous_gray, 250, 0.01, 7)
            if features is not None and len(features) >= 12:
                tracked, status, _ = cv2.calcOpticalFlowPyrLK(previous_gray, gray, features, None)
                if tracked is not None and status is not None:
                    src = features[status.ravel() == 1]
                    dst = tracked[status.ravel() == 1]
                    if len(src) >= 10:
                        matrix, _ = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC)
                        if matrix is not None:
                            angle = np.degrees(np.arctan2(matrix[1, 0], matrix[0, 0]))
                            rotation.append(float(abs(angle)))
                            translation.append(float(np.hypot(matrix[0, 2], matrix[1, 2])))
                            translation_x.append(float(abs(matrix[0, 2])))
                            translation_y.append(float(abs(matrix[1, 2])))

        previous_gray = gray
        sampled += 1
        frame_index += 1

    capture.release()
    diversity = [float(np.count_nonzero(a != b)) for a, b in zip(hashes, hashes[1:])]
    histogram_change = [
        float(cv2.compareHist(a, b, cv2.HISTCMP_BHATTACHARYYA))
        for a, b in zip(snapshot_histograms, snapshot_histograms[1:])
    ]
    return {
        "duration_seconds": round(duration, 3),
        "analyzed_seconds": round(min(duration, 60.0), 3),
        "samples": sampled,
        "mean_saturation_0_255": round(float(np.mean(saturation)), 3),
        "mean_luminance_0_255": round(float(np.mean(luminance)), 3),
        "p10_luminance_0_255": round(percentile(luminance, 10), 3),
        "median_luminance_0_255": round(percentile(luminance, 50), 3),
        "p90_luminance_0_255": round(percentile(luminance, 90), 3),
        "dark_frame_fraction_below_40": round(float(np.mean(np.asarray(luminance) < 40)), 4),
        "mean_dark_pixel_fraction_below_32": round(float(np.mean(dark_pixel_fraction)), 4),
        "mean_bright_pixel_fraction_above_224": round(float(np.mean(bright_pixel_fraction)), 4),
        "mean_contrast": round(float(np.mean(contrast)), 3),
        "mean_sharpness": round(float(np.mean(sharpness)), 3),
        "mean_outer_sharpness_excluding_caption_band": round(float(np.mean(outer_sharpness)), 3),
        "mean_frame_change_per_0_1s": round(float(np.mean(frame_change)), 3),
        "median_flow_pixels_per_0_1s": round(float(np.mean(flow_median)), 3),
        "p90_flow_pixels_per_0_1s": round(float(np.mean(flow_p90)), 3),
        "mean_global_translation_per_0_1s": round(float(np.mean(translation)), 3),
        "mean_abs_horizontal_translation_per_0_1s": round(float(np.mean(translation_x)), 3),
        "mean_abs_vertical_translation_per_0_1s": round(float(np.mean(translation_y)), 3),
        "mean_abs_rotation_degrees_per_0_1s": round(float(np.mean(rotation)), 4),
        "mean_phash_change_per_3s_0_64": round(float(np.mean(diversity)), 3),
        "p90_phash_change_per_3s_0_64": round(percentile(diversity, 90), 3),
        "snapshot_luminance_std": round(float(np.std(snapshot_luminance)), 3),
        "snapshot_saturation_std": round(float(np.std(snapshot_saturation)), 3),
        "mean_palette_change_per_3s_0_1": round(float(np.mean(histogram_change)), 4),
    }


if __name__ == "__main__":
    print(json.dumps({name: analyze(path) for name, path in VIDEOS.items()}, ensure_ascii=False, indent=2))
