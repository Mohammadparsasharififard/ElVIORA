import { NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const apiUrl = getReconstructionApiUrl();
  if (!apiUrl) {
    return NextResponse.json(
      { error: "RECONSTRUCTION_API_URL is not configured." },
      { status: 503 }
    );
  }

  try {
    const { jobId } = await context.params;
    const include = new URL(request.url).searchParams.get("include");
    const query = include ? `?include=${encodeURIComponent(include)}` : "";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    const upstream = await fetch(
      `${apiUrl}/api/v1/reconstruct/jobs/${encodeURIComponent(jobId)}${query}`,
      { cache: "no-store", signal: controller.signal }
    );
    clearTimeout(timeout);

    // Stream the body through — result payloads are multi-MB JSON and buffering
    // them with .text() risks memory spikes and stalls on slow reads.
    // Note: Node fetch already decompresses the upstream body, so Content-Length
    // and Content-Encoding from upstream would be wrong here — do not forward.
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json"
      }
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "upstream_unreachable",
        message: err instanceof Error ? err.message : "Upstream job endpoint unreachable",
        fallback: true
      },
      { status: 503 }
    );
  }
}
