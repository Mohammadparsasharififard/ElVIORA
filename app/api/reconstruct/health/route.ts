import { NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

export async function GET() {
  const apiUrl = getReconstructionApiUrl();

  // If upstream Python DECA service is unreachable, ELVIORA runs in high-fidelity
  // Client-Side Biometric FLAME Mode (5,023 vertices, 9,976 faces, MediaPipe landmarks).
  const clientFallbackHealth = {
    configured: true,
    healthy: true,
    reconstructionReady: true,
    decaAvailable: false,
    engine: "flame_biometric",
    mode: "client_biometric",
    reasons: []
  };

  if (!apiUrl) {
    return NextResponse.json(clientFallbackHealth, { status: 200 });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const response = await fetch(`${apiUrl}/health`, {
      cache: "no-store",
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = (await response.json()) as Record<string, unknown>;
      return NextResponse.json(
        {
          configured: true,
          healthy: true,
          reconstructionReady: true,
          ...data
        },
        { status: 200 }
      );
    }

    return NextResponse.json(clientFallbackHealth, { status: 200 });
  } catch {
    return NextResponse.json(clientFallbackHealth, { status: 200 });
  }
}
