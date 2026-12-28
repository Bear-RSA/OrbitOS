import { beforeEach, describe, expect, it, vi } from "vitest";

/* Filing, opening and deleting vault documents: the size and type come
   from Cloudinary, never the browser, and only this workspace's own vault
   folder can be filed, opened or destroyed. */

const docs = new Map<string, Record<string, unknown>>();
const assets = new Map<string, Record<string, unknown>>();
const destroyed: { publicId: string; options: Record<string, unknown> }[] = [];
const lookups: string[] = [];
let lookupFails = false;
let maxStorageMb = 100;

vi.mock("@/lib/auth/caller", () => ({
  requireCaller: async () => ({ ok: true, uid: "u1", orgId: "org1", role: "OWNER", name: "Ann" }),
  requireVaultUnlock: async () => true,
}));
vi.mock("@/lib/auth/permissions", () => ({
  resolveVaultLimits: async () => ({ maxStorageMb, maxDocuments: 25 }),
}));
vi.mock("@/lib/telemetry", () => ({ logActivity: async () => undefined }));
vi.mock("@/lib/cloudinary", () => ({
  cloudinary: {
    api: {
      resource: async (publicId: string, options: { resource_type: string; type: string }) => {
        lookups.push(`${options.resource_type}:${publicId}`);
        if (lookupFails) throw { error: { message: "busy", http_code: 500 } };
        const asset = assets.get(`${options.resource_type}:${options.type}:${publicId}`);
        if (!asset) throw { error: { message: "not found", http_code: 404 } };
        return asset;
      },
    },
    uploader: {
      destroy: async (publicId: string, options: Record<string, unknown>) => {
        destroyed.push({ publicId, options });
        return { result: "ok" };
      },
    },
    utils: {
      private_download_url: (publicId: string) => `https://signed.test/${publicId}`,
    },
  },
}));

type Ref = { path: string; id: string };
function ref(path: string): Ref & Record<string, unknown> {
  return {
    path,
    id: path.split("/").at(-1)!,
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
    update: async (data: Record<string, unknown>) => void docs.set(path, { ...docs.get(path), ...data }),
    collection: (c: string) => collection(`${path}/${c}`),
  };
}
function collection(path: string) {
  return { doc: (id = "doc1") => ref(`${path}/${id}`) };
}
vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: (c: string) => collection(c),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        get: async (r: Ref) => ({ exists: docs.has(r.path), data: () => docs.get(r.path) }),
        set: (r: Ref, data: Record<string, unknown>, opts?: { merge?: boolean }) =>
          void docs.set(r.path, opts?.merge ? { ...docs.get(r.path), ...data } : data),
        delete: (r: Ref) => void docs.delete(r.path),
      }),
  },
}));

const { registerVaultDocumentAction, getVaultDownloadUrlAction, deleteVaultDocumentAction } = await import("./vault");

const MB = 1024 * 1024;
const OWN = "vault/org1/legal/abc123";

function register(overrides: Record<string, unknown> = {}) {
  return registerVaultDocumentAction({
    name: "Lease",
    category: "legal",
    type: "application/pdf",
    size: 10,
    url: "https://evil.test/x",
    publicId: OWN,
    resourceType: "raw",
    format: "pdf",
    ...overrides,
  } as never);
}

const filed = () => docs.get("organizations/org1/vault/doc1");

beforeEach(() => {
  docs.clear();
  assets.clear();
  destroyed.length = 0;
  lookups.length = 0;
  lookupFails = false;
  maxStorageMb = 100;
  docs.set("organizations/org1", {});
});

describe("registerVaultDocumentAction", () => {
  it("files the size, type and format Cloudinary holds, not the browser's", async () => {
    assets.set(`image:authenticated:${OWN}`, { bytes: 4 * MB, resource_type: "image", format: "png", secure_url: "https://res.test/a.png" });
    const res = await register({ size: 1, resourceType: "raw" });
    expect(res.success).toBe(true);
    expect(filed()).toMatchObject({ publicId: OWN, size: 4 * MB, resourceType: "image", format: "png", url: "https://res.test/a.png" });
    expect((docs.get("organizations/org1") as { vaultUsage: { bytes: number } }).vaultUsage.bytes).toBe(4 * MB);
  });

  it("refuses, and removes the upload, when the real size doesn't fit the plan", async () => {
    maxStorageMb = 1;
    assets.set(`raw:authenticated:${OWN}`, { bytes: 5 * MB, resource_type: "raw", format: "pdf" });
    const res = await register({ size: 10 });
    expect(res.success).toBe(false);
    expect(filed()).toBeUndefined();
    expect(destroyed).toEqual([{ publicId: OWN, options: { resource_type: "raw", type: "authenticated" } }]);
  });

  it("refuses, and removes the upload, over the per-file ceiling", async () => {
    maxStorageMb = -1;
    assets.set(`video:authenticated:${OWN}`, { bytes: 200 * MB, resource_type: "video", format: "mp4" });
    const res = await register({ resourceType: "video" });
    expect(res.success).toBe(false);
    expect(destroyed.map((d) => d.publicId)).toEqual([OWN]);
  });

  it("refuses rather than trusting the browser when Cloudinary can't be asked", async () => {
    lookupFails = true;
    const res = await register();
    expect(res.success).toBe(false);
    expect(filed()).toBeUndefined();
    expect(destroyed).toEqual([]);
  });

  it("refuses an upload Cloudinary doesn't have", async () => {
    const res = await register();
    expect(res.success).toBe(false);
    expect(filed()).toBeUndefined();
  });

  it("refuses another company's asset without looking it up or destroying it", async () => {
    for (const publicId of [
      "vault/org2/legal/abc123",
      "orbitos/desk/org2/docs/abc123",
      "vault/org1/finance/abc123", // another shelf than the one filed
      "vault/org1/legal/../../org2/legal/abc123",
      "vault/org1/legal/sub/abc123",
      "vault/org1/nonsense/abc123",
    ]) {
      assets.set(`raw:authenticated:${publicId}`, { bytes: 10, resource_type: "raw", format: "pdf" });
      const res = await register({ publicId });
      expect(res.success, publicId).toBe(false);
    }
    expect(lookups).toEqual([]);
    expect(destroyed).toEqual([]);
    expect(filed()).toBeUndefined();
  });
});

describe("opening and deleting a record", () => {
  it("opens and destroys an asset in this workspace's vault", async () => {
    docs.set("organizations/org1/vault/doc1", { publicId: OWN, resourceType: "raw", format: "pdf", clearance: "INTERNAL", uploadedBy: "u1", size: 10 });
    expect(await getVaultDownloadUrlAction({ documentId: "doc1" })).toEqual({ success: true, url: `https://signed.test/${OWN}` });
    expect((await deleteVaultDocumentAction({ documentId: "doc1" })).success).toBe(true);
    expect(destroyed.map((d) => d.publicId)).toEqual([OWN]);
  });

  it("won't open or destroy another company's asset named by an old record", async () => {
    const foreign = "orbitos/desk/org2/docs/abc123";
    docs.set("organizations/org1/vault/doc1", { publicId: foreign, resourceType: "raw", clearance: "INTERNAL", uploadedBy: "u1", size: 10 });
    const link = await getVaultDownloadUrlAction({ documentId: "doc1" });
    expect(link.success).toBe(false);
    const del = await deleteVaultDocumentAction({ documentId: "doc1" });
    expect(del.success).toBe(true);
    expect(filed()).toBeUndefined();
    expect(destroyed).toEqual([]);
  });
});
