import { adminDb } from "@/lib/firebase/admin";
import { cloudinary } from "@/lib/cloudinary";
import { resolveVaultLimits } from "@/lib/auth/permissions";
import { logActivity } from "@/lib/telemetry";
import { applyVaultDelta, canReadVaultDocument, readVaultUsage } from "./access";
import { admitVaultUpload, vaultDocumentAllowance, vaultStorageAllowance } from "./ceiling";
import { isOwnVaultPublicId, isVaultResourceType, vaultFolder } from "./folder";
import { VAULT_CATEGORIES, type VaultCategory, type VaultResourceType } from "@/types/vault";

/* ------------------------------------------------------------------ */
/*  Company documents from the sales desk, filed in the Vault          */
/*                                                                     */
/*  The desk's documents list (CSD report, tax PIN, B-BBEE affidavit,  */
/*  bid forms) stores its files here, so a document uploaded for a bid */
/*  sits on the right Vault shelf with everything else the company     */
/*  keeps, and counts against the same storage allowance.              */
/*                                                                     */
/*  Filed as INTERNAL: these go into bid packs and the whole bid team  */
/*  opens them from the desk, as it always could.                      */
/* ------------------------------------------------------------------ */

/** The shelf for a desk document: by its standard id first, then by its desk category. */
const SHELF_BY_ID: Record<string, VaultCategory> = {
  "dc-tax": "tax",
  "dc-bank": "finance",
  "dc-fin": "finance",
  "dc-insurance": "insurance",
  "dc-popia": "policies",
  "dc-resolution": "legal",
  "dc-jv": "legal",
};

export function deskDocShelf(id: string, deskCategory: unknown): VaultCategory {
  if (SHELF_BY_ID[id]) return SHELF_BY_ID[id];
  if (deskCategory === "Company" || deskCategory === "Tax and compliance") return "registration";
  return "other";
}

const safeName = (n: unknown) =>
  String(n || "document")
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 100) || "document";

class VaultFullError extends Error {}

export type DeskVaultResult =
  | { ok: true; path: string; vaultId: string; shelf: VaultCategory; size: number }
  | { ok: false; status: number; error: string };

/**
 * Uploads one desk document into the workspace's Vault folder and files it.
 * The room is checked before the upload (so a full Vault costs no upload)
 * and again inside the transaction that takes it, as filing from the Vault
 * page does; a refusal there removes the uploaded bytes again.
 */
export async function fileDeskDocument(input: {
  orgId: string;
  uid: string;
  callerName: string;
  docId: string;
  docName: string;
  deskCategory: unknown;
  fileName: string;
  type: string;
  data: Buffer;
}): Promise<DeskVaultResult> {
  const { orgId, uid, callerName, data } = input;
  const size = data.length;
  const shelf = deskDocShelf(input.docId, input.deskCategory);
  const tier = await resolveVaultLimits(orgId);
  const maxBytes = vaultStorageAllowance(tier.maxStorageMb);
  const maxDocuments = vaultDocumentAllowance(tier.maxDocuments);
  const orgRef = adminDb.collection("organizations").doc(orgId);

  const usage = readVaultUsage((await orgRef.get()).data());
  const first = admitVaultUpload({ size, usedBytes: usage.bytes, usedDocuments: usage.documents, maxBytes, maxDocuments });
  if (!first.allowed) return { ok: false, status: 413, error: first.error || "The Vault is full." };

  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const publicId = `${vaultFolder(orgId, shelf)}/${stamp}-${safeName(input.fileName)}`;
  let stored: { bytes?: number; secure_url?: string; format?: string; resource_type?: string };
  try {
    stored = await cloudinary.uploader.upload(`data:${input.type};base64,${data.toString("base64")}`, {
      resource_type: "raw",
      type: "authenticated",
      public_id: publicId,
      overwrite: false,
    });
  } catch (err) {
    console.error("[Desk] Could not store a document in the Vault:", err);
    return { ok: false, status: 500, error: "Could not store the file" };
  }
  const resourceType: VaultResourceType = isVaultResourceType(stored?.resource_type) ? stored.resource_type : "raw";
  const bytes = Number.isFinite(Number(stored?.bytes)) ? Math.floor(Number(stored.bytes)) : size;

  const ref = orgRef.collection("vault").doc();
  try {
    await adminDb.runTransaction(async (tx) => {
      const now = readVaultUsage((await tx.get(orgRef)).data());
      const admission = admitVaultUpload({ size: bytes, usedBytes: now.bytes, usedDocuments: now.documents, maxBytes, maxDocuments });
      if (!admission.allowed) throw new VaultFullError(admission.error || "The Vault is full.");
      tx.set(ref, {
        orgId,
        name: input.fileName.slice(0, 200),
        note: `From the sales desk documents list: ${input.docName}`.slice(0, 500),
        category: shelf,
        clearance: "INTERNAL",
        url: typeof stored?.secure_url === "string" ? stored.secure_url : "",
        publicId,
        resourceType,
        format: typeof stored?.format === "string" ? stored.format : "",
        size: bytes,
        type: input.type,
        uploadedBy: uid,
        uploadedByName: callerName,
        source: "desk",
        deskDocId: input.docId,
        createdAt: new Date(),
      });
      tx.set(orgRef, { vaultUsage: applyVaultDelta(now, bytes, 1) }, { merge: true });
    });
  } catch (err) {
    await cloudinary.uploader
      .destroy(publicId, { resource_type: resourceType, type: "authenticated" })
      .catch((e: unknown) => console.error("[Desk] Orphaned Vault upload:", publicId, e));
    if (err instanceof VaultFullError) return { ok: false, status: 413, error: err.message };
    console.error("[Desk] Could not file a document in the Vault:", err);
    return { ok: false, status: 500, error: "Could not file the document in the Vault" };
  }

  await logActivity({
    eventType: "VAULT_DOCUMENT_FILED",
    orgId,
    actor: { uid, name: callerName },
    metadata: { fileName: input.fileName, documentId: ref.id, category: VAULT_CATEGORIES[shelf].label, clearance: "INTERNAL", from: "sales desk" },
  }).catch(() => undefined);

  return { ok: true, path: publicId, vaultId: ref.id, shelf, size: bytes };
}

/**
 * The Vault record behind a desk file path, if this caller may read it.
 * null when the path is not this workspace's, the record was purged from
 * the Vault, or its clearance keeps this person out (all answered alike).
 */
export async function readableDeskVaultFile(
  orgId: string,
  actor: { uid: string; role: string },
  path: string
): Promise<{ resourceType: VaultResourceType; format: string } | null> {
  if (!isOwnVaultPublicId(path, orgId)) return null;
  const snap = await adminDb.collection("organizations").doc(orgId).collection("vault").where("publicId", "==", path).limit(1).get();
  const doc = snap.docs[0]?.data();
  if (!doc) return null;
  const subject = { clearance: doc.clearance === "INTERNAL" ? "INTERNAL" : "RESTRICTED", uploadedBy: typeof doc.uploadedBy === "string" ? doc.uploadedBy : "" } as const;
  if (!canReadVaultDocument(subject, actor)) return null;
  return { resourceType: isVaultResourceType(doc.resourceType) ? doc.resourceType : "raw", format: typeof doc.format === "string" ? doc.format : "" };
}
