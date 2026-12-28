import { describe, expect, it } from "vitest";
import { moveFields } from "./lead-moves";
import { defaultPipeline, pipeTools } from "./pipeline";

const T = pipeTools(defaultPipeline(false));
const today = "2027-01-04";
const move = (lead: Record<string, unknown>, role: "contacted" | "replied") => moveFields(lead, role, T.stageFor, T.before, today);

describe("moveFields", () => {
  it("moves a new lead to Contacted and stamps the first contact", () => {
    expect(move({ stage: "New lead" }, "contacted")).toEqual({ stage: "Contacted", lastTouch: today, contactedAt: today });
  });

  it("marks a reply as a response, keeping the first contact date", () => {
    expect(move({ stage: "Contacted", contactedAt: "2027-01-02", resp: "No response yet" }, "replied")).toEqual({
      stage: "Replied",
      lastTouch: today,
      resp: "Responded",
      respAt: today,
    });
  });

  it("never moves a lead backwards, or out of Not now or Lost", () => {
    expect(move({ stage: "Meeting booked" }, "contacted")).toBeNull();
    expect(move({ stage: "Won" }, "replied")).toBeNull();
    expect(move({ stage: "Not now" }, "replied")).toBeNull();
    expect(move({ stage: "Lost" }, "contacted")).toBeNull();
  });
});
