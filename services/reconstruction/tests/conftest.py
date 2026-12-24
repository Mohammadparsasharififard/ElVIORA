"""Pytest configuration for the reconstruction service tests.

Weights live outside the repo (1.7 GB); point DECA_MODEL_PATH at them via
conftest so every test sees the same environment as the running service.
"""

from __future__ import annotations

import os

DECA_WEIGHTS = "/home/z/my-project/elviora-local-models/DECA"

os.environ.setdefault("DECA_MODEL_PATH", DECA_WEIGHTS)
os.environ.setdefault("DECA_ENABLED", "true")
os.environ.setdefault("TORCHDYNAMO_DISABLE", "1")
os.environ.setdefault("TORCH_COMPILE_DISABLE", "1")

# Offline marker: tests that need the full FLAME/DECA stack (slow, ~minutes).
def pytest_configure(config):
    config.addinivalue_line(
        "markers", "heavy: needs DECA weights + FAN checkpoints on disk"
    )
