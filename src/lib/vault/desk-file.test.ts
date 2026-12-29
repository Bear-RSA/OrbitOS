import { beforeEach, describe, expect, it, vi } from "vitest";

/* Desk documents filed in the Vault: the right shelf, inside the
   workspace's own folder, counted against its allowance, and opened from
   the desk only when the Vault record lets that person read it. */

const org: Record<string, unknown> = {};
const vault = new Map<string, Record<string, unknown>>();
const uploads: { publicId: string; options: Record<string, unknown> }[] = [];
const destroyed: string[] = [];
let maxDocuments = 25;
let nextId = 0;

vi.mock("@/lib/auth/permissions", () => ({
  resolveVaultLimits: async () => ({ maxStorageMb: 100, maxDocuments }),
}));
vi.mock("@/lib/telemetry", () => ({ logActivity: async () => undefined }));
vi.mock("@/lib/cloudinary", () => ({
  cloudinary: {
    uploader: {
      upload: async (_data: string, options: Record<string, unknown>) => {
        uploads.push({ publicId: String(options.public_id), options });
        return { bytes: 1234, secure_url: "https://res.test/x", format: "", resource_type: "raw" };
      },
      destroy: async (publicId: string) => {
        destroyed.push(publicId);
        return { result: "ok" };
      },
    },
  },
}));
vi.mock("@/lib/firebase/admin", () => {
  const orgRef = {
    id: "org1",
    get: async () => ({ data: () => org }),
    collection: () => ({
      doc: () => {
        const id = `v${++nextId}`;
        return { id, __vault: true };
      },
      where: (_f: string, _op: string, value: string) => ({
        limit: () => ({
          get: async () => ({
            docs: [...vault.values()].filter((d) => d.publicId === value).map((d) => ({ data: () => d })),
          }),
        }),
      }),
    }),
  };
  return {
    adminDb: {
      collection: () => ({ doc: () => orgRef }),
      runTransaction: async (fn: (tx: unknown) => Promise<void>) => {
        const writes: [unknown, Record<string, unknown>][] = [];
        await fn({
          get: async () => ({ data: () => org }),
          set: (ref: unknown, data: Record<string, unknown>) => writes.push([ref, data]),
        });
        for (const [ref, data] of writes) {
          if ((ref as { __vault?: boolean }).__vault) vault.set((ref as { id: string }).id, data);
          else Object.assign(org, data);
        }
      },
    },
  };
});

const { deskDocShelf, fileDeskDocument, readableDeskVaultFile } = await import("./desk-file");

const input = (over: Partial<Parameters<typeof fileDeskDocument>[0]> = {}) => ({
  orgId: "org1",
  uid: "u1",
  callerName: "Ann",
  docId: "dc-csd",
  docName: "CSD registration report",
  deskCategory: "Tax and compliance",
  fileName: "csd-report.pdf",
  type: "application/pdf",
  data: Buffer.from("x".repeat(1234)),
  ...over,
});

beforeEach(() => {
  for (const k of Object.keys(org)) delete org[k];
  vault.clear();
  uploads.length = 0;
  destroyed.length = 0;
  maxDocuments = 25;
});

describe("deskDocShelf", () => {
  it("puts each standard document on its shelf", () => {
    expect(deskDocShelf("dc-csd", "Tax and compliance")).toBe("registration");
    expect(deskDocShelf("dc-tax", "Tax and compliance")).toBe("tax");
    expect(deskDocShelf("dc-bank", "Company")).toBe("finance");
    expect(deskDocShelf("dc-insurance", "Company")).toBe("insurance");
    expect(deskDocShelf("dc-cipc", "Company")).toBe("registration");
    expect(deskDocShelf("dc-sbd1", "Bid forms")).toBe("other");
    expect(deskDocShelf("dc-x1", "Other")).toBe("other");
  });
});

describe("fileDeskDocument", () => {
  it("uploads into the workspace's own Vault folder and files an INTERNAL record", async () => {
    const r = await fileDeskDocument(input());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.path).toMatch(/^vault\/org1\/registration\/[a-z0-9]+-csd-report\.pdf$/);
    expect(uploads[0].options).toMatchObject({ type: "authenticated", resource_type: "raw" });
    const rec = vault.get(r.vaultId)!;
    expect(rec).toMatchObject({ category: "registration", clearance: "INTERNAL", publicId: r.path, size: 1234, uploadedBy: "u1", source: "desk", deskDocId: "dc-csd" });
    expect(org.vaultUsage).toMatchObject({ bytes: 1234, documents: 1 });
  });

  it("refuses before uploading when the Vault is full", async () => {
    maxDocuments = 1;
    org.vaultUsage = { bytes: 10, documents: 1 };
    const r = await fileDeskDocument(input());
    expect(r).toMatchObject({ ok: false, status: 413 });
    expect(uploads).toHaveLength(0);
  });
});

describe("readableDeskVaultFile", () => {
  it("opens a filed document for a member, and nothing outside the workspace's folder", async () => {
    const r = await fileDeskDocument(input());
    if (!r.ok) throw new Error("not filed");
    expect(await readableDeskVaultFile("org1", { uid: "u2", role: "MEMBER" }, r.path)).toMatchObject({ resourceType: "raw" });
    expect(await readableDeskVaultFile("org2", { uid: "u2", role: "MEMBER" }, r.path)).toBeNull();
    expect(await readableDeskVaultFile("org1", { uid: "u2", role: "MEMBER" }, "vault/org1/registration/nothing.pdf")).toBeNull();
  });

  it("keeps a RESTRICTED document to owners and its uploader", async () => {
    const r = await fileDeskDocument(input());
    if (!r.ok) throw new Error("not filed");
    vault.get(r.vaultId)!.clearance = "RESTRICTED";
    expect(await readableDeskVaultFile("org1", { uid: "u2", role: "MEMBER" }, r.path)).toBeNull();
    expect(await readableDeskVaultFile("org1", { uid: "u1", role: "MEMBER" }, r.path)).not.toBeNull();
    expect(await readableDeskVaultFile("org1", { uid: "u3", role: "OWNER" }, r.path)).not.toBeNull();
  });
});
