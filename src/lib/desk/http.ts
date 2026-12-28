import { NextResponse } from "next/server";
import { isDeskOrg, requireDeskCaller } from "./access";
import { readDeskWho } from "./people";

/* ------------------------------------------------------------------ */
/*  Shared plumbing for the /api/desk/* route handlers.                */
/*                                                                     */
/*  Every desk route answers no-store JSON, and every one starts with  */
/*  the same question: is this a signed-in member of the desk's        */
/*  workspace? The session cookie answers it; the page sends nothing   */
/*  of its own.                                                        */
/* ------------------------------------------------------------------ */

/** Answers over this size are streamed: Vercel refuses a non-streamed function response over 4.5 MB. */
const STREAM_OVER = 1_000_000;
const CHUNK = 256 * 1024;

export function deskJson(body: unknown, status = 200): NextResponse {
  const headers = { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" };
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  if (bytes.length <= STREAM_OVER) return new NextResponse(bytes, { status, headers });
  // A whole desk (every lead with its notes, and the history) can pass the limit, so it goes out in pieces.
  let at = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.subarray(at, at + CHUNK));
      at += CHUNK;
    },
  });
  return new NextResponse(stream, { status, headers });
}

type DeskCaller = Extract<Awaited<ReturnType<typeof requireDeskCaller>>, { ok: true }>;

/** Runs `fn` for a desk member, or answers 401/403/404 for anyone else. */
export async function withDeskCaller(fn: (caller: DeskCaller) => Promise<NextResponse>): Promise<NextResponse> {
  const caller = await requireDeskCaller();
  // `noDesk` tells the page this is about access, not a missing lead or file (also 404).
  if (!caller.ok) return deskJson({ error: caller.error, ...(caller.status === 404 ? { noDesk: true } : {}) }, caller.status);
  return fn(caller);
}

/** As `withDeskCaller`, for MiraiStack's agency tools: other workspaces are told they aren't there. */
export async function withHomeDesk(fn: (caller: DeskCaller) => Promise<NextResponse>): Promise<NextResponse> {
  return withDeskCaller(async (caller) => (isDeskOrg(caller.orgId) ? fn(caller) : deskJson({ error: "Not found." }, 404)));
}

/** As `withDeskCaller`, for desk admins only: an employee is answered 403 with `refusal`. */
export async function withDeskAdmin(
  refusal: string,
  fn: (caller: DeskCaller) => Promise<NextResponse>
): Promise<NextResponse> {
  return withDeskCaller(async (caller) => {
    const who = await readDeskWho(caller.orgId, caller.uid);
    return who.role === "admin" ? fn(caller) : deskJson({ error: refusal }, 403);
  });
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
