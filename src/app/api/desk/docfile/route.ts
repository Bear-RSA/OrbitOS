import { NextResponse } from "next/server";
import { cloudinary } from "@/lib/cloudinary";
import { deskJson, readJson, withDeskAdmin, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";

/* ------------------------------------------------------------------ */
/*  Company documents                                                  */
/*                                                                     */
/*  The CSD report, tax PIN, B-BBEE affidavit and the like. Stored in  */
/*  Cloudinary as authenticated raw files under the workspace's own    */
/*  folder, so no public URL exists for any of them. POST stores one;  */
/*  GET fetches it on the server and hands the bytes to a member.      */
/*                                                                     */
/*  The page keeps the returned `path` on the document's record and    */
/*  sends it back to open the file. It is checked against the caller's */
/*  own folder, so a path from another workspace opens nothing.        */
/* ------------------------------------------------------------------ */

const MAX = 3 * 1024 * 1024;
const TYPES =
  /^(application\/pdf|image\/(png|jpeg|webp)|text\/plain|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/msword)$/;
const BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
};

const safe = (n: unknown) =>
  String(n || "document")
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 100) || "document";

const folderFor = (orgId: string) => `orbitos/desk/${orgId}/docs`;

export const maxDuration = 30;

export async function POST(req: Request) {
  return withDeskAdmin("Only an admin can upload company documents", async (caller) => {
    const body = await readJson(req);
    if (!DESK_ID.test(String(body.id || ""))) return deskJson({ error: "Bad document id" }, 400);
    const type = TYPES.test(String(body.type || "")) ? String(body.type) : "application/octet-stream";
    const buf = Buffer.from(String(body.data || ""), "base64");
    if (!buf.length) return deskJson({ error: "Empty file" }, 400);
    if (buf.length > MAX) return deskJson({ error: "Files must be under 3 MB" }, 413);

    const publicId = `${folderFor(caller.orgId)}/${body.id}/${Date.now().toString(36)}-${safe(body.name)}`;
    try {
      await cloudinary.uploader.upload(`data:${type};base64,${buf.toString("base64")}`, {
        resource_type: "raw",
        type: "authenticated",
        public_id: publicId,
        overwrite: true,
      });
      return deskJson({ path: publicId, size: buf.length, type });
    } catch (err) {
      console.error("[Desk] Could not store a document:", err);
      return deskJson({ error: "Could not store the file" }, 500);
    }
  });
}

export async function GET(req: Request) {
  return withDeskCaller(async (caller) => {
    const path = new URL(req.url).searchParams.get("path") || "";
    const folder = folderFor(caller.orgId) + "/";
    if (!path.startsWith(folder) || !/^[\w-]{1,80}\/[\w.\- ]{1,120}$/.test(path.slice(folder.length))) {
      return deskJson({ error: "Bad path" }, 400);
    }

    try {
      const url = cloudinary.utils.private_download_url(path, "", {
        resource_type: "raw",
        type: "authenticated",
        expires_at: Math.round(Date.now() / 1000) + 60,
      });
      const r = await fetch(url);
      if (r.status === 404) return deskJson({ error: "File not found" }, 404);
      if (!r.ok) throw new Error(`Cloudinary answered ${r.status}`);

      const name = path.split("/").pop()!.replace(/^[a-z0-9]+-/, "");
      const ext = name.split(".").pop()?.toLowerCase() || "";
      return new NextResponse(Buffer.from(await r.arrayBuffer()), {
        headers: {
          "Content-Type": BY_EXT[ext] || "application/octet-stream",
          "Content-Disposition": `inline; filename="${name}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (err) {
      console.error("[Desk] Could not open a document:", err);
      return deskJson({ error: "Could not open the file" }, 500);
    }
  });
}
