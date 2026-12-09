import { z } from "zod";
import { periodKeyFor } from "@/types/transcript";
import type { RecapContent, RecapUsage } from "@/types/recap";

/* ------------------------------------------------------------------ */
/*  Recap ceilings                                                     */
/*                                                                     */
/*  The pure half of meeting recaps: how many a workspace may make,    */
/*  how much transcript one recap reads, and what counts as a usable   */
/*  answer from the model. No SDK, no Firestore — so all of it is      */
/*  testable without either.                                           */
/*                                                                     */
/*  The ceilings here ship live whatever `BILLING_GUARDRAILS_ENABLED`  */
/*  says. A recap is a paid API call, and a bill nobody capped is the  */
/*  failure this file exists to prevent.                               */
/* ------------------------------------------------------------------ */

/** Recaps one workspace may generate in a month, whatever its plan says. */
export const HARD_MAX_RECAPS_PER_MONTH = 300;

/**
 * How much transcript one recap reads, in characters (~100k tokens).
 *
 * A transcript can run to 2.5MB at its own ceiling. Past this the recap
 * covers the start of the meeting and says so — `clipped` is shown to
 * the reader, never hidden.
 */
export const HARD_MAX_RECAP_INPUT_CHARS = 400_000;

/** A `generating` claim older than this was abandoned, and may be retaken. */
export const RECAP_CLAIM_TTL_MS = 3 * 60_000;

/** Caps on what the model may hand back, so a runaway answer cannot flood the UI. */
export const MAX_RECAP_POINTS = 10;
export const MAX_RECAP_ACTIONS = 20;

export function recapAllowance(tierMax: number): number {
  if (!Number.isFinite(tierMax) || tierMax < 0) return HARD_MAX_RECAPS_PER_MONTH;
  return Math.min(Math.floor(tierMax), HARD_MAX_RECAPS_PER_MONTH);
}

export function readRecapUsage(orgData: unknown, at: Date = new Date()): RecapUsage {
  const period = periodKeyFor(at);
  const usage = (orgData as { recapUsage?: Partial<RecapUsage> } | undefined)?.recapUsage;
  if (!usage || usage.periodKey !== period) return { periodKey: period, recaps: 0 };
  const recaps = Number(usage.recaps);
  return { periodKey: period, recaps: Number.isFinite(recaps) && recaps > 0 ? Math.floor(recaps) : 0 };
}

export function admitRecap(params: { used: number; max: number }): { allowed: boolean; error?: string } {
  const { used, max } = params;
  if (max <= 0) return { allowed: false, error: "Meeting recaps need a paid plan." };
  if (used >= max) {
    return {
      allowed: false,
      error: `This workspace has made ${max} recap${max === 1 ? "" : "s"} this month. The allowance resets next month, or move up a plan.`,
    };
  }
  return { allowed: true };
}

/** Keeps the transcript inside one recap's reading budget, and says whether it had to. */
export function clipForRecap(text: string): { text: string; clipped: boolean } {
  if (text.length <= HARD_MAX_RECAP_INPUT_CHARS) return { text, clipped: false };
  /* Cut on a line boundary so the last speaker is not cut off mid-word. */
  const cut = text.lastIndexOf("\n", HARD_MAX_RECAP_INPUT_CHARS);
  return { text: text.slice(0, cut > 0 ? cut : HARD_MAX_RECAP_INPUT_CHARS), clipped: true };
}

/* ------------------------------------------------------------------ */
/*  The model's answer                                                 */
/* ------------------------------------------------------------------ */

/** The JSON schema the model is held to. Mirrors `modelRecapSchema`. */
export const RECAP_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "keyPoints", "decisions", "actionItems"],
  properties: {
    summary: { type: "string" },
    keyPoints: { type: "array", items: { type: "string" } },
    decisions: { type: "array", items: { type: "string" } },
    actionItems: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "owner", "due"],
        properties: {
          title: { type: "string" },
          owner: { type: ["string", "null"] },
          due: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

const line = z.string().trim().min(1).max(400);

const modelRecapSchema = z.object({
  summary: z.string().trim().min(1).max(2_000),
  keyPoints: z.array(line).max(50),
  decisions: z.array(line).max(50),
  actionItems: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        owner: z.string().trim().max(120).nullable(),
        due: z.string().trim().max(60).nullable(),
      })
    )
    .max(100),
});

/** Normalizes a name for matching: case, spacing and accents do not count. */
function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolves who the model named to someone who was in the call.
 *
 * Exact full name first, then a first name that only one participant
 * has. Anything looser would assign work to the wrong person, which is
 * worse than assigning it to nobody.
 */
export function matchOwner(owner: string | null, participants: Record<string, string>): string | null {
  if (!owner) return null;
  const wanted = nameKey(owner);
  if (!wanted) return null;

  const entries = Object.entries(participants).map(([uid, name]) => [uid, nameKey(name)] as const);
  const exact = entries.find(([, name]) => name === wanted);
  if (exact) return exact[0];

  const first = wanted.split(" ")[0];
  const byFirst = entries.filter(([, name]) => name.split(" ")[0] === first);
  return byFirst.length === 1 ? byFirst[0][0] : null;
}

/**
 * Turns the model's JSON into a recap, or null when it is not one.
 *
 * Validated here even though the API constrains the format, because a
 * stored recap is drawn in every participant's browser and a schema we
 * did not check is a schema we are trusting.
 */
export function parseRecap(raw: string, participants: Record<string, string>): RecapContent | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }

  const parsed = modelRecapSchema.safeParse(json);
  if (!parsed.success) return null;

  const { summary, keyPoints, decisions, actionItems } = parsed.data;
  return {
    summary,
    keyPoints: keyPoints.slice(0, MAX_RECAP_POINTS),
    decisions: decisions.slice(0, MAX_RECAP_POINTS),
    actionItems: actionItems.slice(0, MAX_RECAP_ACTIONS).map((item) => ({
      title: item.title,
      ownerName: item.owner || null,
      ownerUid: matchOwner(item.owner, participants),
      due: item.due || null,
    })),
  };
}
