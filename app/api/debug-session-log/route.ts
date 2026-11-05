import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const SESSION_ID = "f1109f";
const LOG_NAME = `debug-${SESSION_ID}.log`;

function logPaths(): string[] {
  const root = process.cwd();
  // Absolute workspace fallback — Next cwd can differ from the Desktop project.
  const workspace = "C:\\Users\\MH.SharifiFard\\Desktop\\ElVIORA";
  return [
    path.join(workspace, ".cursor", LOG_NAME),
    path.join(workspace, LOG_NAME),
    path.join(root, ".cursor", LOG_NAME),
    path.join(root, LOG_NAME)
  ];
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const line = `${JSON.stringify({
      ...body,
      sessionId: body.sessionId ?? SESSION_ID,
      timestamp: body.timestamp ?? Date.now(),
      cwd: process.cwd()
    })}\n`;

    const written: string[] = [];
    for (const filePath of logPaths()) {
      await mkdir(path.dirname(filePath), { recursive: true });
      await appendFile(filePath, line, "utf8");
      written.push(filePath);
    }

    return NextResponse.json({ ok: true, written });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    );
  }
}
