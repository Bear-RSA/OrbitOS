import { describe, expect, it } from "vitest";
import { isAssetUrl, isProjectAsset, projectAssetFolder } from "./asset-path";

describe("project assets", () => {
  it("signs uploads into the project's own folder", () => {
    expect(projectAssetFolder("p1")).toBe("projects/p1/assets");
  });

  it("accepts only files inside that folder", () => {
    expect(isProjectAsset("p1", "projects/p1/assets/abc123")).toBe(true);
    expect(isProjectAsset("p1", "projects/p2/assets/abc123")).toBe(false);
    expect(isProjectAsset("p1", "projects/p1/assets/")).toBe(false);
    expect(isProjectAsset("p1", "projects/p1/assets/../../p2/assets/x")).toBe(false);
    expect(isProjectAsset("p1", "avatars/someone")).toBe(false);
    expect(isProjectAsset("p1", 42)).toBe(false);
    expect(isProjectAsset("bad/id", "projects/bad/id/assets/x")).toBe(false);
  });

  it("accepts only our own Cloudinary delivery URL for that file", () => {
    const id = "projects/p1/assets/abc123";
    expect(isAssetUrl(`https://res.cloudinary.com/demo/image/upload/v1/${id}.png`, id, "demo")).toBe(true);
    expect(isAssetUrl(`https://res.cloudinary.com/other/image/upload/v1/${id}.png`, id, "demo")).toBe(false);
    expect(isAssetUrl(`https://evil.example/demo/${id}`, id, "demo")).toBe(false);
    expect(isAssetUrl(`http://res.cloudinary.com/demo/image/upload/${id}`, id, "demo")).toBe(false);
    expect(isAssetUrl(`https://res.cloudinary.com/demo/image/upload/v1/projects/p2/assets/x.png`, id, "demo")).toBe(false);
    expect(isAssetUrl("not a url", id, "demo")).toBe(false);
    expect(isAssetUrl(`https://res.cloudinary.com/demo/image/upload/${id}`, id, "")).toBe(false);
  });
});
