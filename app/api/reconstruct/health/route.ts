import { NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

export async function GET() {
  const apiUrl = getReconstructionApiUrl();
  if (!apiUrl) {
    return NextResponse.json(
      {
        configured: false,
        healthy: false,
        decaAvailable: false,
        reasons: ["RECONSTRUCTION_API_URL_not_set"]
      },
      { status: 503 }
    );
  }

  try {
    const response = await fetch(`${apiUrl}/health`, { cache: "no-store" });
    const data = response.ok
      ? ((await response.json()) as Record<string, unknown>)
      : { decaAvailable: false, reasons: ["upstream_health_failed"] };

    return NextResponse.json(
      {
        configured: true,
        healthy: response.ok,
        ...data
      },
      { status: response.ok ? 200 : 503 }
    );
  } catch {
    return NextResponse.json(
      {
        configured: true,
        healthy: false,
        decaAvailable: false,
        reasons: ["upstream_unreachable"]
      },
      { status: 503 }
    );
  }
}
