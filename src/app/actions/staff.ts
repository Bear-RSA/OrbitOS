"use server";

import { requireCaller } from "@/lib/auth/caller";
import { adminDb } from "@/lib/firebase/admin";
import {
  directoryView,
  EMPTY_STAFF_RECORD,
  isHrAdmin,
  mergeStaffEdit,
  parseStaffIdentity,
  parseStaffRecord,
  staffRecordOf,
  type StaffRecord,
} from "@/lib/hr/staff";
import { normaliseRole, RANK_LABEL } from "@/lib/members/rank";

/* ------------------------------------------------------------------ */
/*  HR: the staff list and each person's record                        */
/*                                                                     */
/*  Records sit at `organizations/{orgId}/staff/{uid}`, which no       */
/*  client rule opens, so these actions decide every read and write:   */
/*  HR admins (Owner, Executives) see and change everything; a person  */
/*  sees their own record and changes only their personal details;     */
/*  everyone else sees the directory. See `lib/hr/staff`.              */
/*                                                                     */
/*  HR admins can also add people who have no Orbit login: their       */
/*  record is kept under an id of its own (`external: true`) with      */
/*  their name, work email and department on it. Once someone joins    */
/*  the workspace with that email, the next read of the list moves     */
/*  the record onto their account. A login is still given only from    */
/*  Admin Tools, where seats are counted.                              */
/* ------------------------------------------------------------------ */

export interface StaffMember {
  uid: string;
  name: string;
  email: string;
  rank: string;
  departmentId: string | null;
  photoURL: string | null;
  /** Added by HR, with no Orbit login. */
  external: boolean;
  /** The directory: what any colleague sees. */
  jobTitle: string;
  employment: StaffRecord["employment"];
  startDate: string;
  /** The whole record, only for HR admins and for the person themselves. */
  record: StaffRecord | null;
}

type Result<T> = ({ success: true } & T) | { success: false; error: string };

const staffCol = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("staff");
const EXTERNAL_ID = /^ext-[\w-]{6,40}$/;
const NO_LOGIN = "No Orbit login";

/** The record fields alone, without who an added person is. */
const recordFields = (data: Record<string, unknown> | undefined) => {
  if (!data) return undefined;
  const { external: _e, name: _n, email: _m, departmentId: _d, createdAt: _c, createdBy: _b, updatedAt: _u, updatedBy: _y, ...rest } = data;
  return rest;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function getStaffAction(): Promise<Result<{ staff: StaffMember[]; canManage: boolean; viewerId: string }>> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  const canManage = isHrAdmin(normaliseRole(caller.role));
  try {
    const [members, records] = await Promise.all([
      adminDb.collection("users").where("orgId", "==", caller.orgId).get(),
      staffCol(caller.orgId).get(),
    ]);
    const byUid = new Map(records.docs.filter((d) => d.data().external !== true).map((d) => [d.id, staffRecordOf(recordFields(d.data()))]));
    let added = records.docs.filter((d) => d.data().external === true);

    // Someone HR added has joined with the same email: their record moves onto their account.
    const memberByEmail = new Map<string, string>(
      members.docs.map((d): [string, string] => [str(d.data().email).toLowerCase(), d.id]).filter(([e]) => e)
    );
    const joined = added.filter((d) => {
      const uid = memberByEmail.get(str(d.data().email));
      return uid && !byUid.has(uid);
    });
    if (joined.length) {
      const batch = adminDb.batch();
      for (const d of joined) {
        const uid = memberByEmail.get(str(d.data().email))!;
        const record = staffRecordOf(recordFields(d.data()));
        batch.set(staffCol(caller.orgId).doc(uid), { ...record, updatedAt: new Date(), updatedBy: "joined" });
        batch.delete(d.ref);
        byUid.set(uid, record);
      }
      await batch.commit().catch((err) => console.error("[HR] Could not move added staff onto their accounts:", err));
      const moved = new Set(joined.map((d) => d.id));
      added = added.filter((d) => !moved.has(d.id));
    }

    const view = (id: string, record: StaffRecord) => {
      const open = canManage || id === caller.uid;
      return { ...directoryView(record), record: open ? (id === caller.uid && !canManage ? { ...record, notes: "" } : record) : null };
    };
    const staff: StaffMember[] = [
      ...members.docs.map((d): StaffMember => {
        const m = d.data();
        return {
          uid: d.id,
          name: (m.name as string) || "Operative",
          email: (m.email as string) || "",
          rank: RANK_LABEL[normaliseRole(m.role)],
          departmentId: typeof m.departmentId === "string" ? m.departmentId : null,
          photoURL: (m.photoURL as string) || null,
          external: false,
          ...view(d.id, byUid.get(d.id) ?? staffRecordOf(undefined)),
        };
      }),
      ...added.map((d): StaffMember => {
        const x = d.data();
        return {
          uid: d.id,
          name: str(x.name) || "Unnamed",
          // Colleagues see the name and job; the email is HR's.
          email: canManage ? str(x.email) : "",
          rank: NO_LOGIN,
          departmentId: typeof x.departmentId === "string" ? x.departmentId : null,
          photoURL: null,
          external: true,
          ...view(d.id, staffRecordOf(recordFields(x))),
        };
      }),
    ].sort((a, b) => a.name.localeCompare(b.name));
    return { success: true, staff, canManage, viewerId: caller.uid };
  } catch (err) {
    console.error("[HR] Could not read the staff list:", err);
    return { success: false, error: "Could not load the staff list." };
  }
}

/** Whether a department id is one of this workspace's. */
async function departmentInOrg(orgId: string, id: string | null) {
  if (!id) return true;
  const d = await adminDb.collection("departments").doc(id).get();
  return d.exists && d.data()?.orgId === orgId;
}

/** HR adds someone who works here, with or without an Orbit login to come. */
export async function addStaffAction(input: { identity: unknown; record?: unknown }): Promise<Result<{ uid: string }>> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  if (!isHrAdmin(normaliseRole(caller.role))) return { success: false, error: "Only HR (the Owner and Executives) can add staff." };

  const who = parseStaffIdentity(input?.identity);
  if (!who.ok) return { success: false, error: who.error };
  const parsed = parseStaffRecord({ ...EMPTY_STAFF_RECORD, ...((input?.record as object) ?? {}) });
  if (!parsed.ok) return { success: false, error: parsed.error };

  try {
    const { name, email, departmentId } = who.identity;
    if (!(await departmentInOrg(caller.orgId, departmentId))) return { success: false, error: "Pick one of this workspace's departments." };
    if (email) {
      const [member, dup] = await Promise.all([
        adminDb.collection("users").where("orgId", "==", caller.orgId).where("email", "==", email).limit(1).get(),
        staffCol(caller.orgId).where("email", "==", email).limit(1).get(),
      ]);
      if (!member.empty) return { success: false, error: `${email} is already in the workspace. Open them in the list to edit their record.` };
      if (!dup.empty) return { success: false, error: `Someone with ${email} is already on the staff list.` };
    }
    const id = "ext-" + adminDb.collection("_").doc().id;
    await staffCol(caller.orgId)
      .doc(id)
      .set({ ...parsed.record, external: true, name, email, departmentId, createdAt: new Date(), createdBy: caller.uid, updatedAt: new Date(), updatedBy: caller.uid });
    return { success: true, uid: id };
  } catch (err) {
    console.error("[HR] Could not add staff:", err);
    return { success: false, error: "Could not add them. Try again." };
  }
}

/** HR takes someone they added off the staff list. People with a login leave from Admin Tools. */
export async function removeStaffAction(input: { uid: unknown }): Promise<Result<object>> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  if (!isHrAdmin(normaliseRole(caller.role))) return { success: false, error: "Only HR can remove staff." };
  const uid = typeof input?.uid === "string" ? input.uid : "";
  if (!EXTERNAL_ID.test(uid)) return { success: false, error: "People with an Orbit login are removed from Admin Tools." };
  try {
    const ref = staffCol(caller.orgId).doc(uid);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.external !== true) return { success: false, error: "They aren't on the staff list any more." };
    await ref.delete();
    return { success: true };
  } catch (err) {
    console.error("[HR] Could not remove staff:", err);
    return { success: false, error: "Could not remove them. Try again." };
  }
}

export async function saveStaffRecordAction(input: { uid: unknown; record: unknown; identity?: unknown }): Promise<Result<{ record: StaffRecord }>> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  const uid = typeof input?.uid === "string" ? input.uid : "";
  const asAdmin = isHrAdmin(normaliseRole(caller.role));
  if (!uid || (!asAdmin && uid !== caller.uid)) return { success: false, error: "Only HR can change someone else's record." };

  const parsed = parseStaffRecord(input.record);
  if (!parsed.ok) return { success: false, error: parsed.error };

  try {
    const ref = staffCol(caller.orgId).doc(uid);
    if (EXTERNAL_ID.test(uid)) {
      // Someone HR added: only HR edits them, and their name, email and department with the record.
      const snap = await ref.get();
      if (!asAdmin || !snap.exists || snap.data()?.external !== true) return { success: false, error: "They aren't on the staff list any more." };
      let identity = {};
      if (input.identity !== undefined) {
        const who = parseStaffIdentity(input.identity);
        if (!who.ok) return { success: false, error: who.error };
        if (!(await departmentInOrg(caller.orgId, who.identity.departmentId))) return { success: false, error: "Pick one of this workspace's departments." };
        identity = who.identity;
      }
      await ref.set({ ...parsed.record, ...identity, updatedAt: new Date(), updatedBy: caller.uid }, { merge: true });
      return { success: true, record: parsed.record };
    }
    // The person must be in this workspace.
    const member = await adminDb.collection("users").doc(uid).get();
    if (!member.exists || member.data()?.orgId !== caller.orgId) return { success: false, error: "They aren't in this workspace." };
    const current = staffRecordOf(recordFields((await ref.get()).data()));
    const next = mergeStaffEdit(current, parsed.record, asAdmin);
    await ref.set({ ...next, updatedAt: new Date(), updatedBy: caller.uid });
    return { success: true, record: asAdmin ? next : { ...next, notes: "" } };
  } catch (err) {
    console.error("[HR] Could not save the staff record:", err);
    return { success: false, error: "Could not save. Try again." };
  }
}
