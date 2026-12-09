import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { RECAP_JSON_SCHEMA } from "@/lib/transcripts/recap-ceiling";

/* ------------------------------------------------------------------ */
/*  The recap call                                                     */
/*                                                                     */
/*  The one place OrbitOS talks to Claude. Server-only: the key never  */
/*  leaves the server, and the transcript only leaves it to go here.   */
/*                                                                     */
/*  One request, structured output, no tools. Server-side fallbacks    */
/*  are on, so a request the main model declines is retried on        */
/*  another inside the same call instead of failing the recap.         */
/* ------------------------------------------------------------------ */

/* Sonnet rather than Opus: a recap is summarizing, not reasoning, and
   Sonnet writes one well at about half the price (~$0.04 an hour of
   meeting). */
const MODEL = "claude-sonnet-5-5";

const SYSTEM = `You write meeting recaps for a project workspace.

You get a transcript of one call. Each line is "[time] Name: words". Lines come from speech recognition, so expect missing punctuation and misheard words; read for meaning.

Write:
- summary: 2 to 4 plain sentences on what the meeting was about and where it landed.
- keyPoints: the main things discussed, one short line each. At most 8.
- decisions: things the group agreed or settled. Only what was actually agreed, not ideas floated. Empty if none.
- actionItems: things a person said they or someone else would do. title is a short imperative task title under 80 characters. owner is the person's name exactly as it appears in the transcript, or null if nobody took it. due is the deadline in the words used ("Friday", "end of month"), or null if none was said.

Use only what is in the transcript. Do not invent owners, dates or decisions. Write in the language the meeting was held in.`;

export class RecapUnavailableError extends Error {}

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new RecapUnavailableError("Meeting recaps are not set up on this server yet.");
  }
  client ??= new Anthropic();
  return client;
}

/**
 * Asks for a recap of `transcript`. Returns the model's JSON text.
 *
 * Throws `RecapUnavailableError` with a sentence fit to show when the
 * recap cannot be made; anything else is a bug or an outage.
 */
export async function requestRecap(transcript: string): Promise<string> {
  const anthropic = getClient();

  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16_000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "medium",
      format: { type: "json_schema", schema: RECAP_JSON_SCHEMA as unknown as Record<string, unknown> },
    },
    system: SYSTEM,
    messages: [{ role: "user", content: transcript }],
  });

  if (response.stop_reason === "refusal") {
    throw new RecapUnavailableError("This meeting could not be recapped.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new RecapUnavailableError("The recap came out too long. Try again.");
  }

  const text = response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");

  if (!text) throw new RecapUnavailableError("The recap came back empty. Try again.");
  return text;
}
