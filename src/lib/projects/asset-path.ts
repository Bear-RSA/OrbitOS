/* ------------------------------------------------------------------ */
/*  Where a project's files live in Cloudinary                          */
/*                                                                     */
/*  Every workspace shares one Cloudinary account, so a public id is   */
/*  the only thing separating one company's files from another's. A    */
/*  project's uploads are signed into its own folder, and anything     */
/*  that later names a file by public id (indexing, signing a          */
/*  download, deleting) must find it inside that folder, never take    */
/*  the browser's word for it.                                          */
/* ------------------------------------------------------------------ */

const ID = /^[\w-]{1,128}$/;

/** The folder a project's uploads are signed into. */
export function projectAssetFolder(projectId: string): string {
  return `projects/${projectId}/assets`;
}

/** Whether `publicId` is a file in this project's own folder. */
export function isProjectAsset(projectId: string, publicId: unknown): publicId is string {
  if (!ID.test(projectId) || typeof publicId !== "string") return false;
  const prefix = projectAssetFolder(projectId) + "/";
  return publicId.startsWith(prefix) && publicId.length > prefix.length && !publicId.includes("..");
}

/** Whether `url` is our Cloudinary account's delivery URL for `publicId`. */
export function isAssetUrl(url: unknown, publicId: string, cloudName = process.env.CLOUDINARY_CLOUD_NAME || ""): boolean {
  if (typeof url !== "string" || !cloudName) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  let path = u.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    /* keep it encoded */
  }
  return u.protocol === "https:" && u.hostname === "res.cloudinary.com" && path.startsWith(`/${cloudName}/`) && path.includes(publicId);
}
