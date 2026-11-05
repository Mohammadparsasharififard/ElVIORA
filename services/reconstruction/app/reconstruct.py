from __future__ import annotations

from typing import Any

from PIL import Image

from app.deca_service import get_deca_status, is_deca_available
from app.face_pipeline import reconstruct_still_images


class ReconstructionUnavailable(RuntimeError):
    """Raised when the model cannot run at all, as opposed to running badly.

    The caller turns this into an explicit failure. Silently returning a
    procedural grid instead was worse than an error: it looked like a broken
    reconstruction rather than a missing dependency.
    """

    def __init__(self, reasons: list[str]) -> None:
        super().__init__("Reconstruction model unavailable: " + ", ".join(reasons))
        self.reasons = reasons


def reconstruct_from_images(
    front: Image.Image,
    left_profile: Image.Image | None = None,
    right_profile: Image.Image | None = None,
) -> dict[str, Any]:
    if not is_deca_available():
        raise ReconstructionUnavailable(get_deca_status()["reasons"])

    return reconstruct_still_images(front, left_profile, right_profile)
