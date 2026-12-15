import { NextResponse } from "next/server";
import { requireDeskCaller } from "./access";

/* ------------------------------------------------------------------ */
/*  Shared plumbing for the /api/desk/* route handlers.                */
/*                                                                     */
/*  Every desk route answers no-store JSON, and every one starts with  */
/*  the same question: is this a signed-in member of the desk's        */
/*  workspace? The session cookie answers it; the page sends nothing   */
/*  of its own.                                                        */
/* ------------------------------------------------------------------ */

export function deskJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

type DeskCaller = Extract<Awaited<ReturnType<typeof requireDeskCaller>>, { ok: true }>;

/** Runs `fn` for a desk member, or answers 401/404 for anyone else. */
export async function withDeskCaller(fn: (caller: DeskCaller) => Promise<NextResponse>): Promise<NextResponse> {
  const caller = await requireDeskCaller();
  if (!caller.ok) return deskJson({ error: caller.error }, caller.status);
  return fn(caller);
}

/** The request body as JSON, or {} when it is empty or malformed. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
