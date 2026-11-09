import { NextRequest, NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

async function proxyHealth() {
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

export async function HEAD() {
  return proxyHealth();
}

export async function GET() {
  return proxyHealth();
}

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
    const timeout = setTimeout(() => controller.abort(), 8000);
    const upstream = await fetch(`${apiUrl}/api/v1/reconstruct`, {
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
        message: err instanceof Error ? err.message : "Upstream reconstruction endpoint unreachable",
        fallback: true
      },
      { status: 503 }
    );
  }
}
