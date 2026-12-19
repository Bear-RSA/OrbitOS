import { describe, expect, it } from "vitest";
import {
  cleanPipeline,
  defaultPipeline,
  migrateStage,
  PIPELINE_TEMPLATES,
  pipelineFromSettings,
  pipelineOf,
  pipeTools,
  WON_ROLES,
} from "./pipeline";

describe("pipeline templates", () => {
  it("every template saves as it is", () => {
    for (const t of PIPELINE_TEMPLATES) {
      const p = cleanPipeline({ template: t.id, stages: t.stages });
      expect("error" in p ? `${t.id}: ${p.error}` : "ok").toBe("ok");
    }
  });

  it("every template starts New, has a won and a lost stage, and Orbit's automatic steps", () => {
    for (const t of PIPELINE_TEMPLATES) {
      const roles = t.stages.map((s) => s.role);
      expect(roles[0]).toBe("new");
      expect(roles.some((r) => WON_ROLES.has(r))).toBe(true);
      for (const r of ["contacted", "replied", "accepted", "lost"] as const) expect(roles, `${t.id} ${r}`).toContain(r);
    }
  });

  it("the web agency template keeps the desk's original stage names", () => {
    expect(defaultPipeline(true).stages.map((s) => s.name)).toEqual([
      "Not contacted",
      "Contacted",
      "Replied",
      "Call booked",
      "Scope confirmed",
      "Quote accepted",
      "Deposit paid (won)",
      "Building",
      "Live",
      "Not now (revisit)",
      "Lost / opted out",
    ]);
    expect(defaultPipeline(false).template).toBe("general");
  });
});

describe("cleanPipeline", () => {
  const ok = [
    { name: "  New  enquiry ", role: "new" },
    { name: "Visit", role: "meeting" },
    { name: "Paid", role: "won" },
    { name: "Lost", role: "lost" },
  ];

  it("tidies names and keeps a custom pipeline", () => {
    const p = cleanPipeline({ template: "custom", stages: ok, moves: "steps" });
    expect(p).toEqual({ template: "custom", moves: "steps", stages: [{ name: "New enquiry", role: "new" }, ...ok.slice(1)] });
  });

  it("refuses what would break the desk", () => {
    const err = (stages: unknown) => (cleanPipeline({ stages }) as { error?: string }).error;
    expect(err(ok.slice(0, 2))).toMatch(/at least 3/);
    expect(err([{ name: "Call", role: "meeting" }, ...ok])).toMatch(/set it to New/);
    expect(err([...ok, { name: "Again", role: "new" }])).toMatch(/Only one stage can be New/);
    expect(err(ok.filter((s) => s.role !== "won"))).toMatch(/won deals/);
    expect(err(ok.filter((s) => s.role !== "lost"))).toMatch(/lost deals/);
    expect(err([...ok, { name: "lost", role: "paused" }])).toMatch(/Two stages are called/);
    expect(err([...ok, { name: "", role: "open" }])).toMatch(/needs a name/);
    expect(err([...ok, { name: "Odd", role: "boss" }])).toMatch(/means/);
    expect(err(Array.from({ length: 21 }, (_, i) => ({ name: "S" + i, role: i ? "open" : "new" })))).toMatch(/up to 20/);
  });

  it("an unknown template or move rule falls back safely", () => {
    const p = cleanPipeline({ template: "<script>", stages: ok, moves: "teleport" });
    expect(p).toMatchObject({ template: "custom", moves: "free" });
  });
});

describe("pipelineOf", () => {
  it("uses the default until a valid pipeline is saved", () => {
    expect(pipelineOf(undefined, true).template).toBe("web-agency");
    expect(pipelineOf({ stages: [{ name: "x", role: "new" }] }, false).template).toBe("general");
    expect(pipelineFromSettings([{ id: "pipeline", template: "trades", stages: PIPELINE_TEMPLATES.find((t) => t.id === "trades")!.stages }], false).template).toBe("trades");
  });
});

describe("pipeTools", () => {
  const trades = pipeTools(pipelineOf({ template: "trades", stages: PIPELINE_TEMPLATES.find((t) => t.id === "trades")!.stages }, false));

  it("finds the stage for each automatic step", () => {
    expect(trades.stageFor("contacted")).toBe("Contacted");
    expect(trades.stageFor("meeting")).toBe("Site visit booked");
    expect(trades.stageFor("accepted")).toBe("Quote accepted");
    expect(trades.stageFor("won")).toBe("Deposit paid");
  });

  it("reads old stage names by their meaning", () => {
    expect(trades.roleOf("Deposit paid (won)")).toBe("won");
    expect(trades.isWon("Live")).toBe(true);
    expect(trades.isDead("Not now (revisit)")).toBe(true);
    expect(trades.normalize("Call booked")).toBe("Site visit booked");
    expect(trades.normalize("")).toBe("New enquiry");
    expect(trades.roleOf("Something we made up")).toBe("open");
  });

  it("knows how far along a lead is", () => {
    expect(trades.before("", "replied")).toBe(true);
    expect(trades.before("Contacted", "replied")).toBe(true);
    expect(trades.before("Site visit booked", "replied")).toBe(false);
    expect(trades.before("Lost", "replied")).toBe(false);
    expect(trades.reached("Job done", "accepted")).toBe(true);
    expect(trades.reached("Lost", "accepted")).toBe(false);
  });
});

describe("migrateStage", () => {
  const web = defaultPipeline(true);
  const marketing = pipelineOf({ template: "marketing-agency", stages: PIPELINE_TEMPLATES.find((t) => t.id === "marketing-agency")!.stages }, false);

  it("keeps a stage both pipelines have", () => {
    expect(migrateStage("Contacted", web, marketing)).toBe("Contacted");
  });
  it("follows a rename", () => {
    const renamed = { ...web, stages: web.stages.map((s) => (s.name === "Building" ? { ...s, name: "In production" } : s)) };
    expect(migrateStage("Building", web, renamed, { Building: "In production" })).toBe("In production");
  });
  it("otherwise goes to the stage with the same meaning, or the start", () => {
    expect(migrateStage("Deposit paid (won)", web, marketing)).toBe("Retainer signed");
    expect(migrateStage("Call booked", web, marketing)).toBe("Discovery call");
    const tiny = pipelineOf({ stages: [{ name: "In", role: "new" }, { name: "Won", role: "won" }, { name: "Out", role: "lost" }] }, false);
    expect(migrateStage("Replied", web, tiny)).toBe("In");
  });
});
