import { NextRequest, NextResponse } from "next/server";

import { getReconstructionApiUrl } from "@/lib/reconstruction-config";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const apiUrl = getReconstructionApiUrl();
  if (!apiUrl) {
    return NextResponse.json(
      { error: "RECONSTRUCTION_API_URL is not configured." },
      { status: 503 }
    );
  }

  const formData = await request.formData();
  const upstream = await fetch(`${apiUrl}/api/v1/reconstruct/video`, {
    method: "POST",
    body: formData
  });

  const body = await upstream.text();
  return new NextResponse(body, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "application/json"
    }
  });
}
