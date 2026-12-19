import { describe, expect, it } from "vitest";

import { directoryView, EMPTY_STAFF_RECORD, isHrAdmin, mergeStaffEdit, parseStaffIdentity, parseStaffRecord, staffRecordOf } from "./staff";

const record = {
  ...EMPTY_STAFF_RECORD,
  jobTitle: " Sales consultant ",
  startDate: "2026-02-01",
  phone: "082 555 0101",
  idNumber: "9001015800087",
  bank: { name: "FNB", account: "6200 1234 567", branch: "250655" },
  notes: "Probation passed",
};

describe("staff records", () => {
  it("accepts a sound record, trimmed", () => {
    const parsed = parseStaffRecord(record);
    expect(parsed.ok && parsed.record.jobTitle).toBe("Sales consultant");
  });

  it("refuses bad dates, an end before the start, odd emails and account numbers", () => {
    expect(parseStaffRecord({ ...record, startDate: "1 Feb" }).ok).toBe(false);
    expect(parseStaffRecord({ ...record, endDate: "2025-01-01" }).ok).toBe(false);
    expect(parseStaffRecord({ ...record, personalEmail: "not-an-email" }).ok).toBe(false);
    expect(parseStaffRecord({ ...record, bank: { ...record.bank, account: "abc" } }).ok).toBe(false);
    expect(parseStaffRecord({ ...record, employment: "slave" }).ok).toBe(false);
    expect(parseStaffRecord({ ...record, notes: "x".repeat(2001) }).ok).toBe(false);
  });

  it("reads a missing record as blanks", () => {
    expect(staffRecordOf(undefined)).toEqual(EMPTY_STAFF_RECORD);
  });

  it("lets a person change only their personal details on their own record", () => {
    const current = parseStaffRecord(record);
    if (!current.ok) throw new Error("bad fixture");
    const edit = { ...current.record, jobTitle: "Director", notes: "", phone: "083 000 0000", salaryHack: 1 } as typeof current.record;
    const merged = mergeStaffEdit(current.record, edit, false);
    expect(merged.jobTitle).toBe("Sales consultant");
    expect(merged.notes).toBe("Probation passed");
    expect(merged.phone).toBe("083 000 0000");
    expect(mergeStaffEdit(current.record, edit, true).jobTitle).toBe("Director");
  });

  it("shows colleagues only the directory, never ID, tax or bank numbers", () => {
    const view = directoryView(staffRecordOf(record));
    expect(Object.keys(view).sort()).toEqual(["employment", "jobTitle", "startDate"]);
  });

  it("leaves HR to the Owner and Executives", () => {
    expect(isHrAdmin("OWNER")).toBe(true);
    expect(isHrAdmin("EXECUTIVE")).toBe(true);
    expect(isHrAdmin("MANAGER")).toBe(false);
  });
});

describe("parseStaffIdentity", () => {
  it("tidies a person HR adds", () => {
    expect(parseStaffIdentity({ name: "  Thandi   Mokoena ", email: " Thandi@Example.TEST ", departmentId: "local-ops" })).toEqual({
      ok: true,
      identity: { name: "Thandi Mokoena", email: "thandi@example.test", departmentId: "local-ops" },
    });
  });

  it("needs a name, and an email only if given", () => {
    expect(parseStaffIdentity({ name: "J" })).toMatchObject({ ok: false });
    expect(parseStaffIdentity({ name: "Jo Bloggs" })).toEqual({ ok: true, identity: { name: "Jo Bloggs", email: "", departmentId: null } });
    expect(parseStaffIdentity({ name: "Jo Bloggs", email: "not-an-email" })).toMatchObject({ ok: false });
    expect(parseStaffIdentity({ name: "x".repeat(81) })).toMatchObject({ ok: false });
  });

  it("drops a department id that isn't one", () => {
    expect(parseStaffIdentity({ name: "Jo Bloggs", departmentId: "../../users" })).toMatchObject({ ok: true, identity: { departmentId: null } });
  });
});
