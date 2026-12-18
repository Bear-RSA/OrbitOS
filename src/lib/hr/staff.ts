/* ------------------------------------------------------------------ */
/*  Staff records                                                      */
/*                                                                     */
/*  What HR keeps on each person beyond their workspace profile: their */
/*  job, employment, contact details, next of kin and bank details.    */
/*  Kept at `organizations/{orgId}/staff/{uid}`, which no client rule  */
/*  opens; `app/actions/staff` is the only way in.                     */
/*                                                                     */
/*  Who sees what:                                                     */
/*    HR admins (Owner, Executives)   everything, for everyone         */
/*    the person themselves           their own record; they change    */
/*                                    only their personal details      */
/*    everyone else                   the directory: name, job, start  */
/*                                                                     */
/*  ID, tax and bank numbers are personal information under POPIA, so  */
/*  they never reach anyone outside those first two rows. Pure.        */
/* ------------------------------------------------------------------ */

export const EMPLOYMENT_TYPES = ["permanent", "fixed-term", "part-time", "contractor", "intern"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  permanent: "Permanent",
  "fixed-term": "Fixed-term contract",
  "part-time": "Part-time",
  contractor: "Contractor",
  intern: "Intern",
};

export interface StaffRecord {
  /* The job: set by HR. */
  jobTitle: string;
  employment: EmploymentType;
  /** "YYYY-MM-DD" or "". */
  startDate: string;
  endDate: string;
  employeeNumber: string;
  /** HR's own notes. HR admins only, never the person. */
  notes: string;
  /* Personal details: the person keeps these up to date themselves. */
  phone: string;
  personalEmail: string;
  address: string;
  idNumber: string;
  taxNumber: string;
  emergency: { name: string; relation: string; phone: string };
  bank: { name: string; account: string; branch: string };
}

/** The fields a person may change on their own record. */
export const PERSONAL_FIELDS = ["phone", "personalEmail", "address", "idNumber", "taxNumber", "emergency", "bank"] as const;

export const EMPTY_STAFF_RECORD: StaffRecord = {
  jobTitle: "",
  employment: "permanent",
  startDate: "",
  endDate: "",
  employeeNumber: "",
  notes: "",
  phone: "",
  personalEmail: "",
  address: "",
  idNumber: "",
  taxNumber: "",
  emergency: { name: "", relation: "", phone: "" },
  bank: { name: "", account: "", branch: "" },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LIMITS: Record<string, number> = {
  jobTitle: 80,
  employeeNumber: 30,
  notes: 2000,
  phone: 30,
  personalEmail: 120,
  address: 300,
  idNumber: 20,
  taxNumber: 20,
};

const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v.trim() : null);

/** A record sent to be saved, checked whole: the record, or the reason it can't be saved. */
export function parseStaffRecord(input: unknown): { ok: true; record: StaffRecord } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Nothing to save." };
  const v = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    const t = text(v[key] ?? "", max);
    if (t === null) return { ok: false, error: `${key} is too long (at most ${max} characters).` };
    out[key] = t;
  }
  if (!EMPLOYMENT_TYPES.includes(v.employment as EmploymentType)) return { ok: false, error: "Pick a type of employment." };
  for (const key of ["startDate", "endDate"] as const) {
    const d = v[key] ?? "";
    if (typeof d !== "string" || (d !== "" && !DATE.test(d))) return { ok: false, error: "Dates must be YYYY-MM-DD." };
    out[key] = d;
  }
  if (out.startDate && out.endDate && (out.endDate as string) < (out.startDate as string)) {
    return { ok: false, error: "The end date is before the start date." };
  }
  if (out.personalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.personalEmail as string)) {
    return { ok: false, error: "That personal email doesn't look right." };
  }
  const group = <K extends string>(raw: unknown, fields: Record<K, number>): Record<K, string> | null => {
    const g = (raw ?? {}) as Record<string, unknown>;
    if (typeof g !== "object") return null;
    const res = {} as Record<K, string>;
    for (const [k, max] of Object.entries(fields) as [K, number][]) {
      const t = text(g[k] ?? "", max);
      if (t === null) return null;
      res[k] = t;
    }
    return res;
  };
  const emergency = group(v.emergency, { name: 80, relation: 40, phone: 30 });
  const bank = group(v.bank, { name: 60, account: 30, branch: 20 });
  if (!emergency || !bank) return { ok: false, error: "The next of kin or bank details are too long." };
  if (bank.account && !/^[\d\s-]+$/.test(bank.account)) return { ok: false, error: "The account number should be digits." };
  return {
    ok: true,
    record: {
      ...(out as Omit<StaffRecord, "employment" | "emergency" | "bank">),
      employment: v.employment as EmploymentType,
      emergency,
      bank,
    },
  };
}

/** A record as stored, with blanks for anything missing or malformed. For reading. */
export function staffRecordOf(stored: unknown): StaffRecord {
  const parsed = parseStaffRecord({ ...EMPTY_STAFF_RECORD, ...((stored as object) ?? {}) });
  return parsed.ok ? parsed.record : EMPTY_STAFF_RECORD;
}

/**
 * What a save may change. HR admins change everything; a person saving
 * their own record keeps HR's fields as they were and changes only their
 * personal details.
 */
export function mergeStaffEdit(current: StaffRecord, edit: StaffRecord, asAdmin: boolean): StaffRecord {
  if (asAdmin) return edit;
  const next = { ...current };
  for (const key of PERSONAL_FIELDS) (next as Record<string, unknown>)[key] = edit[key];
  return next;
}

/** What someone outside HR sees of a colleague. */
export function directoryView(record: StaffRecord): Pick<StaffRecord, "jobTitle" | "employment" | "startDate"> {
  return { jobTitle: record.jobTitle, employment: record.employment, startDate: record.startDate };
}

/** Whether this person handles HR: the Owner and Executives. */
export const isHrAdmin = (role: string) => role === "OWNER" || role === "EXECUTIVE";
