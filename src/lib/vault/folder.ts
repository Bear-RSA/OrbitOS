import { isVaultCategory, type VaultCategory, type VaultResourceType } from "@/types/vault";

/* ------------------------------------------------------------------ */
/*  Where a workspace's vault files live in Cloudinary                  */
/*                                                                     */
/*  `/api/vault/sign-upload` signs uploads into exactly this folder,    */
/*  built from the caller's own org. Registering, downloading and      */
/*  deleting check a public_id against it, so a member can't file,     */
/*  open or destroy another company's asset by naming its public_id.   */
/* ------------------------------------------------------------------ */

/** The folder uploads for one shelf are signed into. */
export function vaultFolder(orgId: string, category: VaultCategory): string {
  return `vault/${orgId}/${category}`;
}

/** A file name Cloudinary gave inside a folder: no further folders, no "." or "..". */
function isLeafName(value: string): boolean {
  if (value.length === 0 || value.length > 255 || value === "." || value === "..") return false;
  for (const ch of value) {
    if (ch === "/" || ch === "\\" || ch.charCodeAt(0) < 0x20) return false;
  }
  return true;
}

/**
 * Whether a public_id sits directly in this workspace's vault folder:
 * `vault/{orgId}/{category}/{name}`. With `category`, only that shelf;
 * without, any shelf (a filed document can be moved to another shelf
 * later while its asset stays where it was uploaded).
 */
export function isOwnVaultPublicId(value: unknown, orgId: string, category?: VaultCategory): value is string {
  if (typeof value !== "string" || !orgId) return false;
  const parts = value.split("/");
  if (parts.length !== 4 || parts[0] !== "vault" || parts[1] !== orgId) return false;
  if (!isVaultCategory(parts[2]) || (category && parts[2] !== category)) return false;
  return isLeafName(parts[3]);
}

export const VAULT_RESOURCE_TYPES: readonly VaultResourceType[] = ["image", "video", "raw"];

export function isVaultResourceType(value: unknown): value is VaultResourceType {
  return typeof value === "string" && (VAULT_RESOURCE_TYPES as readonly string[]).includes(value);
}
