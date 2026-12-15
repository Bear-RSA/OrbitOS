import { describe, expect, it } from "vitest";
import {
  HARD_MAX_CHAT_BYTES_PER_MONTH,
  HARD_MAX_FILE_BYTES,
  MAX_FILE_NAME_LENGTH,
  admitChatFile,
  chatFileFolder,
  cleanFileName,
  fileExtension,
  formatBytes,
  isChatFileName,
  isChatFilePublicId,
} from "@/lib/messages/chat-files";

describe("which files may be sent", () => {
  it("takes documents by extension, in any case", () => {
    expect(isChatFileName("Q3 report.PDF")).toBe(true);
    expect(isChatFileName("budget.xlsx")).toBe(true);
  });

  it("refuses anything that runs or renders", () => {
    for (const name of ["invoice.exe", "invoice.pdf.html", "a.svg", "noext", ".pdf"]) {
      expect(isChatFileName(name)).toBe(false);
    }
  });

  it("reads the last extension only", () => {
    expect(fileExtension("archive.tar.zip")).toBe("zip");
    expect(fileExtension("trailing.")).toBe("");
  });
});

describe("cleaning a name", () => {
  it("drops any path and control characters", () => {
    expect(cleanFileName("C:\\Users\\me\\brief\u0007.pdf")).toBe("brief.pdf");
  });

  it("shortens a long name and keeps its extension", () => {
    const cleaned = cleanFileName(`${"a".repeat(300)}.docx`);
    expect(cleaned.length).toBeLessThanOrEqual(MAX_FILE_NAME_LENGTH);
    expect(cleaned.endsWith(".docx")).toBe(true);
  });
});

describe("checking an id the browser echoes back", () => {
  const folder = chatFileFolder("org1", "conv1");

  it("accepts an id in this thread's folder with the name's extension", () => {
    expect(isChatFilePublicId(`${folder}/abcdefgh12.pdf`, "org1", "conv1", "x.pdf")).toBe(true);
  });

  it("refuses another thread, another workspace, or a mismatched extension", () => {
    expect(isChatFilePublicId(`${folder}/abcdefgh12.pdf`, "org1", "conv2", "x.pdf")).toBe(false);
    expect(isChatFilePublicId(`${folder}/abcdefgh12.pdf`, "org2", "conv1", "x.pdf")).toBe(false);
    expect(isChatFilePublicId(`${folder}/abcdefgh12.pdf`, "org1", "conv1", "x.docx")).toBe(false);
    expect(isChatFilePublicId(`${folder}/abcdefgh12.exe`, "org1", "conv1", "x.exe")).toBe(false);
    expect(isChatFilePublicId(`${folder}/../x/abcdefgh12.pdf`, "org1", "conv1", "x.pdf")).toBe(false);
  });
});

describe("admitting a file", () => {
  const ok = { name: "a.pdf", size: 1000, usedUploads: 0, maxUploads: 10, usedBytes: 0 };

  it("lets an ordinary document through", () => {
    expect(admitChatFile(ok).allowed).toBe(true);
  });

  it("refuses the wrong kind, an empty file and an oversized one", () => {
    expect(admitChatFile({ ...ok, name: "a.exe" }).allowed).toBe(false);
    expect(admitChatFile({ ...ok, size: 0 }).allowed).toBe(false);
    expect(admitChatFile({ ...ok, size: HARD_MAX_FILE_BYTES + 1 }).allowed).toBe(false);
  });

  it("refuses on a free plan and once the month's uploads are used", () => {
    expect(admitChatFile({ ...ok, maxUploads: 0 }).error).toMatch(/paid plan/);
    expect(admitChatFile({ ...ok, usedUploads: 10 }).error).toMatch(/10 uploads/);
  });

  it("refuses once the month's storage is used, whatever the plan", () => {
    expect(
      admitChatFile({ ...ok, usedBytes: HARD_MAX_CHAT_BYTES_PER_MONTH - 10, size: 11 }).allowed
    ).toBe(false);
  });
});

describe("sizes", () => {
  it("reads at a glance", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(830 * 1024)).toBe("830 KB");
    expect(formatBytes(2.4 * 1024 * 1024)).toBe("2.4 MB");
    expect(formatBytes(24 * 1024 * 1024)).toBe("24 MB");
  });
});
