"use server";

import { requireCaller } from "@/lib/auth/caller";
import { adminDb } from "@/lib/firebase/admin";
import { directoryView, isHrAdmin, mergeStaffEdit, parseStaffRecord, staffRecordOf, type StaffRecord } from "@/lib/hr/staff";
import { normaliseRole, RANK_LABEL } from "@/lib/members/rank";

/* ------------------------------------------------------------------ */
/*  HR: the staff list and each person's record                        */
/*                                                                     */
/*  Records sit at `organizations/{orgId}/staff/{uid}`, which no       */
/*  client rule opens, so these actions decide every read and write:   */
/*  HR admins (Owner, Executives) see and change everything; a person  */
/*  sees their own record and changes only their personal details;     */
/*  everyone else sees the directory. See `lib/hr/staff`.              */
/* ------------------------------------------------------------------ */

export interface StaffMember {
  uid: string;
  name: string;
  email: string;
  rank: string;
  departmentId: string | null;
  photoURL: string | null;
  /** The directory: what any colleague sees. */
  jobTitle: string;
  employment: StaffRecord["employment"];
  startDate: string;
  /** The whole record, only for HR admins and for the person themselves. */
  record: StaffRecord | null;
}

type Result<T> = ({ success: true } & T) | { success: false; error: string };

const staffCol = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("staff");

export async function getStaffAction(): Promise<Result<{ staff: StaffMember[]; canManage: boolean; viewerId: string }>> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  const canManage = isHrAdmin(normaliseRole(caller.role));
  try {
    const [members, records] = await Promise.all([
      adminDb.collection("users").where("orgId", "==", caller.orgId).get(),
      staffCol(caller.orgId).get(),
    ]);
    const byUid = new Map(records.docs.map((d) => [d.id, staffRecordOf(d.data())]));
    const staff = members.docs
      .map((d): StaffMember => {
        const m = d.data();
        const record = byUid.get(d.id) ?? staffRecordOf(undefined);
        const open = canManage || d.id === caller.uid;
        const fullRecord = open ? (d.id === caller.uid && !canManage ? { ...record, notes: "" } : record) : null;
        return {
          uid: d.id,
          name: (m.name as string) || "Operative",
          email: (m.email as string) || "",
          rank: RANK_LABEL[normaliseRole(m.role)],
          departmentId: typeof m.departmentId === "string" ? m.departmentId : null,
          photoURL: (m.photoURL as string) || null,
          ...directoryView(record),
          record: fullRecord,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { success: true, staff, canManage, viewerId: caller.uid };
  } catch (err) {
    console.error("[HR] Could not read the staff list:", err);
    return { success: false, error: "Could not load the staff list." };
  }
}

export async function saveStaffRecordAction(input: { uid: unknown; record: unknown }): Promise<Result<{ record: StaffRecord }>> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  const uid = typeof input?.uid === "string" ? input.uid : "";
  const asAdmin = isHrAdmin(normaliseRole(caller.role));
  if (!uid || (!asAdmin && uid !== caller.uid)) return { success: false, error: "Only HR can change someone else's record." };

  const parsed = parseStaffRecord(input.record);
  if (!parsed.ok) return { success: false, error: parsed.error };

  try {
    // The person must be in this workspace.
    const member = await adminDb.collection("users").doc(uid).get();
    if (!member.exists || member.data()?.orgId !== caller.orgId) return { success: false, error: "They aren't in this workspace." };
    const ref = staffCol(caller.orgId).doc(uid);
    const current = staffRecordOf((await ref.get()).data());
    const next = mergeStaffEdit(current, parsed.record, asAdmin);
    await ref.set({ ...next, updatedAt: new Date(), updatedBy: caller.uid });
    return { success: true, record: asAdmin ? next : { ...next, notes: "" } };
  } catch (err) {
    console.error("[HR] Could not save the staff record:", err);
    return { success: false, error: "Could not save. Try again." };
  }
}
