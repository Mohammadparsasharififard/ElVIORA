import { NextRequest, NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const apiUrl = getReconstructionApiUrl();
  if (!apiUrl) {
    return NextResponse.json(
      { error: "RECONSTRUCTION_API_URL is not configured.", fallback: true },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);
    const upstream = await fetch(`${apiUrl}/api/v1/reconstruct/video`, {
      method: "POST",
      body: formData,
      signal: controller.signal
    });
    clearTimeout(timeout);

    const body = await upstream.text();
    return new NextResponse(body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json"
      }
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "upstream_unreachable",
        message: err instanceof Error ? err.message : "Upstream video endpoint unreachable",
        fallback: true
      },
      { status: 503 }
    );
  }
}
