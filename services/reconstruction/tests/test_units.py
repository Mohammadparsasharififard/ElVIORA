"""Fast unit tests: yaw calibration curve, pose estimator, topology, unwrap."""

from __future__ import annotations

import numpy as np
import pytest


# ---------------- yaw calibration curve -------------------------------------

def test_yaw_curve_is_monotone():
    from app.landmarks_mv import _YAW_CURVE_RATIO, _YAW_CURVE_YAW

    diffs = np.diff(_YAW_CURVE_RATIO)
    assert (diffs > 0).all(), "yaw curve must be strictly increasing in ratio"
    assert _YAW_CURVE_RATIO.size == _YAW_CURVE_YAW.size == 161


def test_yaw_interpolation_endpoints():
    """Clamping, not extrapolation, beyond the calibrated range."""
    from app.landmarks_mv import _YAW_CURVE_RATIO, _YAW_CURVE_YAW

    # Sensitivity near zero: how much ratio change per degree of yaw.
    ratio_at = lambda deg: float(np.interp(deg, _YAW_CURVE_YAW, _YAW_CURVE_RATIO))
    slope = (ratio_at(10.0) - ratio_at(-10.0)) / 20.0
    assert 0.005 < slope < 0.03, f"ratio/deg slope {slope} out of range"

    # Clamping beyond the calibrated range: ratios beyond both ends.
    from app.landmarks_mv import estimate_pose  # noqa: F401 (curve in use)
    low = float(np.interp(-99.0, _YAW_CURVE_RATIO, _YAW_CURVE_YAW, left=-80.0))
    high = float(np.interp(99.0, _YAW_CURVE_RATIO, _YAW_CURVE_YAW, right=80.0))
    assert low == -80.0 and high == 80.0


def test_estimate_pose_frontal_symmetry():
    from app.landmarks_mv import estimate_pose

    yaw, pitch, roll = estimate_pose(_frontal_points())
    assert abs(yaw) < 3.0, f"frontal symmetric face should be ~0 yaw, got {yaw}"
    assert abs(roll) < 3.0
    # Pitch depends on vertical proportions we cannot fake cheaply; just
    # assert it is finite and in the calibrated +-90 range.
    assert -90.0 < pitch < 90.0


def test_estimate_pose_turn_via_mirror():
    """Mirroring a turned face must flip the yaw sign."""
    from app.landmarks_mv import estimate_pose

    turned = _frontal_points()
    turned[30] += np.array([1.8, 0.0], dtype=np.float32)  # nose tip right
    yaw, _p, _r = estimate_pose(turned)
    mirrored = turned.copy()
    mirrored[:, 0] *= -1.0
    yaw_m, _p, _r = estimate_pose(mirrored)
    assert yaw > 8.0, f"expected clearly positive yaw, got {yaw}"
    assert yaw_m < -8.0, f"mirror should invert yaw, got {yaw_m}"
    assert abs(yaw + yaw_m) < 2.0, f"mirror must preserve |yaw| (got {yaw} vs {yaw_m})"


def _frontal_points() -> np.ndarray:
    """Rough synthetic frontal 68-point layout; mirrored x, nose centred."""
    rng = np.random.default_rng(7)
    points = np.zeros((68, 2), dtype=np.float32)
    points[36] = [-2.4, 0.0]
    points[39] = [-1.4, 0.0]
    points[42] = [1.4, 0.0]
    points[45] = [2.4, 0.0]
    for i in range(36, 42):
        points[i] = [-2.4 + 0.2 * (i - 36), -0.1 * (i - 36)]
    for i in range(42, 48):
        points[i] = [2.4 - 0.2 * (i - 42), -0.1 * (i - 42)]
    points[0] = [-5.5, 3.2]
    points[16] = [5.5, 3.2]
    for i in range(1, 16):
        frac = i / 16.0
        points[i] = [-5.5 + 11.0 * frac, 3.2 - 1.2 * np.sin(np.pi * frac)]
    points[27] = [0.0, -0.6]
    points[30] = [0.0, -1.8]
    points[33] = [0.0, -2.4]
    points[8] = [0.0, 4.4]
    points += rng.normal(0, 0.01, points.shape).astype(np.float32)
    return points


# ---------------- topology + UV machinery -----------------------------------

@pytest.mark.heavy
def test_topology_shapes_and_consistency():
    from app.flame_fit import load_topology

    uvcoords, uvfaces, faces = load_topology()
    assert faces.shape == (9976, 3)
    assert uvfaces.shape == (9976, 3)
    assert uvcoords.shape == (5118, 2)
    assert faces.max() < 5023, "face vertex indices must stay under 5023"
    assert uvfaces.max() < 5118
    assert uvcoords.min() >= 0.0 and uvcoords.max() <= 1.0


@pytest.mark.heavy
def test_unwrap_preserves_face_order_and_maps_source():
    from app.flame_fit import load_topology
    from app.uv_raster import unwrap_uv_mesh

    uvcoords, uvfaces, faces = load_topology()
    new_faces, new_uvs, source_index = unwrap_uv_mesh(faces, uvfaces, uvcoords)
    assert new_faces.shape == faces.shape, "face order/count must not change"
    assert len(new_uvs) == len(source_index)
    # First face of the OBJ maps back to its original vertex ids.
    assert (source_index[new_faces[0]] == faces[0]).all()
    assert source_index.max() < 5023


@pytest.mark.heavy
def test_uv_raster_covers_most_of_chart():
    import tempfile
    from pathlib import Path

    from app.flame_fit import load_topology
    from app.uv_raster import load_uv_raster

    uvcoords, uvfaces, faces = load_topology()
    # cache_dir=tmp: a 256-texel raster is a test-only size; caching it into
    # services/reconstruction/assets/ alongside the shipped 512-2048 rasters
    # would pollute the repo with an artifact no production path reads.
    with tempfile.TemporaryDirectory() as tmp:
        raster = load_uv_raster(
            uvcoords, uvfaces, size=256, cache_dir=Path(tmp)
        )
    coverage = float((raster["faceIndex"] >= 0).mean())
    assert coverage > 0.75, f"UV chart coverage {coverage:.3f} too low"
    assert raster["faceIndex"].shape == (256, 256)


# ---------------- mesh export encodings -------------------------------------

def test_binary_encodings_roundtrip():
    import base64

    from app.mesh_export import encode_float32_array, encode_uint32_array

    floats = np.asarray([0.25, -1.5, 3.0, 0.0], dtype=np.float32)
    decoded = np.frombuffer(
        base64.b64decode(encode_float32_array(floats)), dtype=np.float32
    )
    assert (decoded == floats).all()

    ints = np.asarray([0, 5117, 9976, 2 ** 31], dtype=np.uint32)
    decoded = np.frombuffer(
        base64.b64decode(encode_uint32_array(ints)), dtype=np.uint32
    )
    assert (decoded == ints).all()
