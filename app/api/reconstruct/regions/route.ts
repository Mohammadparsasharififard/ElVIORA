import { NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

/**
 * Anatomical region masks on the FLAME template.
 *
 * The masks are identical for every patient because the topology is fixed, so
 * they are cached hard on both ends.
 */
export async function GET() {
  const apiUrl = getReconstructionApiUrl();
  if (!apiUrl) {
    return NextResponse.json(
      { error: "reconstruction_api_not_configured" },
      { status: 503 }
    );
  }

  try {
    const response = await fetch(`${apiUrl}/api/v1/topology/regions`, {
      cache: "force-cache"
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "upstream_regions_failed" },
        { status: 502 }
      );
    }

    return new NextResponse(await response.text(), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "public, max-age=86400, immutable"
      }
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 503 });
  }
}
