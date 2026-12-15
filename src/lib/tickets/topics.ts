/* ------------------------------------------------------------------ */
/*  Ticket topics                                                      */
/*                                                                     */
/*  What a department request can be about. Each topic belongs to one  */
/*  of three desks, so picking the topic picks the department. Add,    */
/*  reword or move a topic here and the form and the routing follow.   */
/*                                                                     */
/*  A desk finds its department by name, since departments are made    */
/*  per workspace in Admin Tools. Ids are saved on tickets: reword a   */
/*  label freely, but leave its id alone.                              */
/* ------------------------------------------------------------------ */

export type DeskId = "FINANCE" | "RESEARCH" | "ENGINEERING";

export const DESKS: readonly { id: DeskId; label: string; /** Department names it answers to, best first. */ names: readonly string[] }[] = [
  { id: "FINANCE", label: "Finance", names: ["finance", "finances", "finance and accounting", "accounting", "accounts"] },
  {
    id: "RESEARCH",
    label: "Research & Innovation",
    names: ["research and innovation", "innovation and research", "r and i", "research and development", "r and d", "research", "innovation"],
  },
  { id: "ENGINEERING", label: "Engineering", names: ["engineering", "software engineering", "engineers"] },
];

export interface TicketTopic {
  id: string;
  desk: DeskId;
  label: string;
}

export const TICKET_TOPICS: readonly TicketTopic[] = [
  { id: "expense-claim", desk: "FINANCE", label: "Expense claim or reimbursement" },
  { id: "supplier-payment", desk: "FINANCE", label: "Supplier invoice or payment" },
  { id: "client-billing", desk: "FINANCE", label: "Client invoice, quote or refund" },
  { id: "purchase-approval", desk: "FINANCE", label: "Purchase or budget approval" },
  { id: "payroll", desk: "FINANCE", label: "Payslip or salary query" },
  { id: "subscription", desk: "FINANCE", label: "Company card or subscription" },
  { id: "tax-document", desk: "FINANCE", label: "Tax or financial document" },
  { id: "finance-other", desk: "FINANCE", label: "Other finance question" },

  { id: "new-idea", desk: "RESEARCH", label: "New product or service idea" },
  { id: "market-research", desk: "RESEARCH", label: "Market or competitor research" },
  { id: "user-research", desk: "RESEARCH", label: "Customer feedback or user testing" },
  { id: "tech-evaluation", desk: "RESEARCH", label: "New tool or technology to evaluate" },
  { id: "prototype", desk: "RESEARCH", label: "Prototype or proof of concept" },
  { id: "data-request", desk: "RESEARCH", label: "Data or insights request" },
  { id: "partnership", desk: "RESEARCH", label: "Grant or research partnership" },
  { id: "research-other", desk: "RESEARCH", label: "Other research or innovation question" },

  { id: "bug", desk: "ENGINEERING", label: "Bug or error" },
  { id: "outage", desk: "ENGINEERING", label: "Website, app or system down" },
  { id: "feature", desk: "ENGINEERING", label: "New feature or change to a product" },
  { id: "login", desk: "ENGINEERING", label: "Login or account problem" },
  { id: "equipment", desk: "ENGINEERING", label: "Laptop, equipment or software" },
  { id: "integration", desk: "ENGINEERING", label: "Integration or automation" },
  { id: "hosting", desk: "ENGINEERING", label: "Domain, hosting or email setup" },
  { id: "security", desk: "ENGINEERING", label: "Security concern" },
  { id: "engineering-other", desk: "ENGINEERING", label: "Other engineering question" },
];

export function topicById(id: unknown): TicketTopic | null {
  return TICKET_TOPICS.find((t) => t.id === id) ?? null;
}

export function deskLabel(id: DeskId): string {
  return DESKS.find((d) => d.id === id)!.label;
}

/** "The Research & Innovation Department" and "research and innovation" read the same. */
function plainName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|department|dept|team)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The workspace's department for a desk, or null when it has none by that name. */
export function departmentForDesk(desk: DeskId, departmentNames: ReadonlyMap<string, string>): string | null {
  for (const wanted of DESKS.find((d) => d.id === desk)!.names) {
    for (const [id, name] of departmentNames) if (plainName(name) === wanted) return id;
  }
  return null;
}
