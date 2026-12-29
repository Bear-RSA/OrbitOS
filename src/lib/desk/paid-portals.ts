/* ------------------------------------------------------------------ */
/*  Tenders that cost money to bid on                                  */
/*                                                                     */
/*  The owner's rule (29 Dec 2026): a tender or project lead whose     */
/*  application goes through a paid portal (a bidding site that sells  */
/*  credits or memberships, or a tender service whose bid documents    */
/*  open only after payment) is never added to the desk. The save      */
/*  route refuses such a new tender, whoever or whatever sends it.     */
/*  Pure: no Firestore here, so it can be tested on its own.           */
/* ------------------------------------------------------------------ */

export interface PaidPortal {
  name: string;
  re: RegExp;
}

/** Portals where applying, or reading the bid, costs money. */
export const PAID_PORTALS: PaidPortal[] = [
  { name: "PeoplePerHour", re: /peopleperhour/i },
  { name: "Freelancer", re: /freelancer\.(?:com|co\.za)|\(freelancer\)/i },
  { name: "Upwork", re: /upwork/i },
  { name: "Fiverr", re: /fiverr/i },
  { name: "Guru", re: /(?<![\w.-])guru\.com/i },
  { name: "Tendersure", re: /tendersure/i },
  { name: "onlinetenders.co.za", re: /onlinetenders\.co\.za/i },
  { name: "sa-tenders.co.za", re: /sa-tenders\.co\.za/i },
  { name: "TendersInfo", re: /tendersinfo\.com/i },
  { name: "GlobalTenders", re: /globaltenders\.com/i },
  { name: "TendersOnTime", re: /tendersontime\.com/i },
  { name: "BidDetail", re: /biddetail\.com/i },
  { name: "TenderImpulse", re: /tenderimpulse\.com/i },
];

/** The fields of a tender that say where it came from and how to apply. */
const FIELDS = ["name", "submit", "source", "url", "barriers", "check", "research", "need"] as const;

/** The paid portal a tender applies through, or null. Leads that are not tenders are never matched. */
export function paidPortalOf(doc: Record<string, unknown> | null | undefined): string | null {
  if (!doc || doc.kind !== "tender") return null;
  const text = FIELDS.map((f) => (typeof doc[f] === "string" ? (doc[f] as string) : "")).join("\n");
  if (!text.trim()) return null;
  return PAID_PORTALS.find((p) => p.re.test(text))?.name ?? null;
}
