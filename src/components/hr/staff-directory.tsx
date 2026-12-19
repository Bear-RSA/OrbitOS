"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pencil, Search, UserPlus, X } from "lucide-react";

import { addStaffAction, getStaffAction, removeStaffAction, saveStaffRecordAction, type StaffMember } from "@/app/actions/staff";
import { UserAvatar } from "@/components/ui/user-avatar";
import { EMPLOYMENT_LABEL, EMPLOYMENT_TYPES, type StaffIdentity, type StaffRecord } from "@/lib/hr/staff";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  HR: the staff list                                                 */
/*                                                                     */
/*  Everyone in the workspace, with their job and start date. Opening  */
/*  someone shows their record: all of it for HR admins (Owner and     */
/*  Executives), your own for you, and only the directory otherwise.   */
/*  Saving goes through `saveStaffRecordAction`, which decides again   */
/*  on the server what may change. HR admins can also add people who   */
/*  have no Orbit login (addStaffAction); a login is still given from  */
/*  Admin Tools, where seats are counted.                              */
/* ------------------------------------------------------------------ */

const field = "w-full rounded-lg bg-surface-control px-3 py-2 text-[13px] text-ink placeholder:text-ink-dim focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-60";
const fmtDate = (d: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "—");

export function StaffDirectory({ departments }: { departments: Map<string, string> }) {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [viewerId, setViewerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [openUid, setOpenUid] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const result = await getStaffAction();
    if (!result.success) {
      setError(result.error);
      return;
    }
    setStaff(result.staff);
    setCanManage(result.canManage);
    setViewerId(result.viewerId);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (staff ?? []).filter((s) =>
      !q ? true : [s.name, s.email, s.jobTitle, s.rank, departments.get(s.departmentId ?? "") ?? ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [staff, query, departments]);
  const open = staff?.find((s) => s.uid === openUid) ?? null;

  if (error) return <p className="text-[13px] text-orbit-red">{error}</p>;
  if (!staff) return <p className="text-[13px] text-ink-dim">Loading the staff list…</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-label="Staff">
        <div className="mb-4 flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search staff" className={cn(field, "pl-9")} aria-label="Search staff" />
          </div>
          <p className="shrink-0 text-[12px] text-ink-dim">
            {staff.length} {staff.length === 1 ? "person" : "people"}
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setAdding(true);
                setOpenUid(null);
              }}
              className="flex h-9 shrink-0 items-center gap-2 rounded-lg bg-ink-strong px-3 text-[12px] font-medium text-on-ink hover:opacity-90"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add staff
            </button>
          )}
        </div>
        <div className="overflow-x-auto rounded-2xl bg-surface-card/70 ring-1 ring-line/[0.06]">
          <table className="w-full text-left text-[13px]">
            <thead className="text-[11px] uppercase tracking-wider text-ink-dim">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Job</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">Department</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Employment</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">Started</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr
                  key={s.uid}
                  tabIndex={0}
                  onClick={() => {
                    setOpenUid(s.uid);
                    setAdding(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    setOpenUid(s.uid);
                    setAdding(false);
                  }}
                  className={cn("cursor-pointer border-t border-line/[0.06] transition-colors hover:bg-surface-hover", s.uid === openUid && "bg-surface-control")}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar photoURL={s.photoURL} name={s.name} size="sm" uid={s.uid} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink-strong">
                          {s.name}
                          {s.uid === viewerId && <span className="font-normal text-ink-dim"> (you)</span>}
                        </p>
                        <p className="truncate text-[12px] text-ink-dim">{s.rank}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink">{s.jobTitle || <span className="text-ink-dim">—</span>}</td>
                  <td className="hidden px-4 py-3 text-ink md:table-cell">{departments.get(s.departmentId ?? "") ?? <span className="text-ink-dim">—</span>}</td>
                  <td className="hidden px-4 py-3 text-ink sm:table-cell">{EMPLOYMENT_LABEL[s.employment]}</td>
                  <td className="hidden px-4 py-3 text-ink md:table-cell">{fmtDate(s.startDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <aside aria-label="Staff record">
        {adding && canManage ? (
          <AddStaffCard
            departments={departments}
            onClose={() => setAdding(false)}
            onAdded={async (uid) => {
              await load();
              setAdding(false);
              setOpenUid(uid);
            }}
          />
        ) : open ? (
          <StaffCard
            key={open.uid}
            member={open}
            department={departments.get(open.departmentId ?? "") ?? null}
            asAdmin={canManage}
            mine={open.uid === viewerId}
            departments={departments}
            onClose={() => setOpenUid(null)}
            onSaved={(record, identity) =>
              setStaff((list) =>
                (list ?? []).map((s) =>
                  s.uid === open.uid ? { ...s, ...(identity ?? {}), record, jobTitle: record.jobTitle, employment: record.employment, startDate: record.startDate } : s
                )
              )
            }
            onRemoved={async () => {
              setOpenUid(null);
              await load();
            }}
          />
        ) : (
          <div className="rounded-2xl bg-surface-card/70 p-5 text-[13px] text-ink-muted ring-1 ring-line/[0.06]">
            {canManage
              ? "Pick someone to see and edit their record: job, employment, contact details, next of kin and bank details. Add staff for people who work here without an Orbit login."
              : "Pick yourself to see your record and keep your details up to date. Colleagues show only their job and start date."}
          </div>
        )}
      </aside>
    </div>
  );
}

function StaffCard({
  member,
  department,
  departments,
  asAdmin,
  mine,
  onClose,
  onSaved,
  onRemoved,
}: {
  member: StaffMember;
  department: string | null;
  departments: Map<string, string>;
  asAdmin: boolean;
  mine: boolean;
  onClose: () => void;
  onSaved: (record: StaffRecord, identity?: StaffIdentity) => void;
  onRemoved: () => void;
}) {
  const [draft, setDraft] = useState<StaffRecord | null>(null);
  const [who, setWho] = useState<StaffIdentity>({ name: member.name, email: member.email, departmentId: member.departmentId });
  const [removing, setRemoving] = useState(false);
  const editsWho = member.external && asAdmin;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const record = member.record;
  const editing = draft !== null;
  const r = draft ?? record;
  const canEditJob = asAdmin;
  const canEdit = asAdmin || mine;

  const set = (patch: Partial<StaffRecord>) => setDraft((d) => ({ ...(d ?? record!), ...patch }));
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    const result = await saveStaffRecordAction({ uid: member.uid, record: draft, ...(editsWho ? { identity: who } : {}) });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    onSaved(result.record, editsWho ? { ...who, name: who.name.trim(), email: who.email.trim().toLowerCase() } : undefined);
    setDraft(null);
  };
  const remove = async () => {
    if (!window.confirm(`Take ${member.name} off the staff list? Their HR record is deleted.`)) return;
    setRemoving(true);
    setError(null);
    const result = await removeStaffAction({ uid: member.uid });
    setRemoving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    onRemoved();
  };

  const input = (label: string, value: string, onChange: (v: string) => void, opts: { type?: string; disabled?: boolean; placeholder?: string } = {}) => (
    <label className="block">
      <span className="mb-1 block text-[11px] text-ink-dim">{label}</span>
      {editing && !opts.disabled ? (
        <input type={opts.type ?? "text"} value={value} placeholder={opts.placeholder} onChange={(e) => onChange(e.target.value)} className={field} />
      ) : (
        <span className="block min-h-[1.25rem] text-[13px] text-ink">{value ? (opts.type === "date" ? fmtDate(value) : value) : <span className="text-ink-dim">—</span>}</span>
      )}
    </label>
  );

  return (
    <div className="rounded-2xl bg-surface-card/70 p-5 ring-1 ring-line/[0.06]">
      <div className="flex items-start gap-3">
        <UserAvatar photoURL={member.photoURL} name={member.name} size="lg" uid={member.uid} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium text-ink-strong">{member.name}</p>
          <p className="truncate text-[12px] text-ink-muted">{[member.jobTitle, department, member.external ? null : member.rank].filter(Boolean).join(" · ")}</p>
          <p className="truncate text-[12px] text-ink-dim">{member.email}</p>
          {member.external && (
            <p className="mt-1 inline-block rounded-full bg-surface-control px-2 py-0.5 text-[11px] text-ink-muted">No Orbit login</p>
          )}
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-1 text-ink-dim hover:bg-surface-hover hover:text-ink" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>

      {!record || !r ? (
        <p className="mt-4 text-[13px] text-ink-muted">
          {EMPLOYMENT_LABEL[member.employment]} · started {fmtDate(member.startDate)}. The rest of their record is for HR.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-5">
          {editsWho && editing && (
            <Section title="Person">
              {input("Full name", who.name, (v) => setWho({ ...who, name: v }))}
              {input("Work email", who.email, (v) => setWho({ ...who, email: v }), { type: "email", placeholder: "So their record joins their account if they get a login" })}
              <DepartmentSelect departments={departments} value={who.departmentId} onChange={(v) => setWho({ ...who, departmentId: v })} />
            </Section>
          )}
          <Section title="Job">
            {input("Job title", r.jobTitle, (v) => set({ jobTitle: v }), { disabled: !canEditJob })}
            <label className="block">
              <span className="mb-1 block text-[11px] text-ink-dim">Employment</span>
              {editing && canEditJob ? (
                <select value={r.employment} onChange={(e) => set({ employment: e.target.value as StaffRecord["employment"] })} className={field}>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {EMPLOYMENT_LABEL[t]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="block text-[13px] text-ink">{EMPLOYMENT_LABEL[r.employment]}</span>
              )}
            </label>
            <div className="grid grid-cols-2 gap-3">
              {input("Start date", r.startDate, (v) => set({ startDate: v }), { type: "date", disabled: !canEditJob })}
              {input("End date", r.endDate, (v) => set({ endDate: v }), { type: "date", disabled: !canEditJob })}
            </div>
            {input("Employee number", r.employeeNumber, (v) => set({ employeeNumber: v }), { disabled: !canEditJob })}
          </Section>

          <Section title="Contact">
            {input("Phone", r.phone, (v) => set({ phone: v }), { type: "tel" })}
            {input("Personal email", r.personalEmail, (v) => set({ personalEmail: v }), { type: "email" })}
            {input("Home address", r.address, (v) => set({ address: v }))}
          </Section>

          <Section title="Identity and tax">
            {input("ID or passport number", r.idNumber, (v) => set({ idNumber: v }))}
            {input("SARS tax number", r.taxNumber, (v) => set({ taxNumber: v }))}
          </Section>

          <Section title="Next of kin">
            {input("Name", r.emergency.name, (v) => set({ emergency: { ...r.emergency, name: v } }))}
            <div className="grid grid-cols-2 gap-3">
              {input("Relationship", r.emergency.relation, (v) => set({ emergency: { ...r.emergency, relation: v } }))}
              {input("Phone", r.emergency.phone, (v) => set({ emergency: { ...r.emergency, phone: v } }), { type: "tel" })}
            </div>
          </Section>

          <Section title="Bank details (for payroll)">
            {input("Bank", r.bank.name, (v) => set({ bank: { ...r.bank, name: v } }))}
            <div className="grid grid-cols-2 gap-3">
              {input("Account number", r.bank.account, (v) => set({ bank: { ...r.bank, account: v } }))}
              {input("Branch code", r.bank.branch, (v) => set({ bank: { ...r.bank, branch: v } }))}
            </div>
          </Section>

          {asAdmin && (
            <Section title="HR notes">
              {editing ? (
                <textarea value={r.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} className={cn(field, "h-24 resize-y")} aria-label="HR notes" />
              ) : (
                <p className="whitespace-pre-wrap text-[13px] text-ink">{r.notes || <span className="text-ink-dim">—</span>}</p>
              )}
              <p className="text-[11px] text-ink-dim">Only HR sees these, not {mine ? "you" : member.name.split(" ")[0]}.</p>
            </Section>
          )}

          {error && <p className="text-[12px] text-orbit-red">{error}</p>}
          {canEdit &&
            (editing ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => setDraft(null)} className="h-9 flex-1 rounded-lg bg-surface-control text-[12px] text-ink hover:bg-surface-hover">
                  Cancel
                </button>
                <button type="button" onClick={() => void save()} disabled={saving} className="h-9 flex-1 rounded-lg bg-ink-strong text-[12px] font-medium text-on-ink hover:opacity-90 disabled:opacity-40">
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setDraft(record)} className="flex h-9 items-center justify-center gap-2 rounded-lg bg-surface-control text-[12px] text-ink hover:bg-surface-hover">
                <Pencil className="h-3.5 w-3.5" /> {asAdmin ? "Edit record" : "Update my details"}
              </button>
            ))}
          {!asAdmin && mine && <p className="text-[11px] text-ink-dim">HR sets your job, employment and dates. You keep your own details up to date.</p>}
          {editsWho && !editing && (
            <>
              <p className="text-[11px] text-ink-dim">
                {member.name.split(" ")[0]} has no Orbit login. To give them one, invite {member.email || "their work email"} from Admin Tools: when they join with that email, this record moves onto their account.
              </p>
              <button type="button" onClick={() => void remove()} disabled={removing} className="h-9 rounded-lg text-[12px] text-orbit-red hover:bg-surface-hover disabled:opacity-40">
                {removing ? "Removing…" : "Remove from the staff list"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DepartmentSelect({ departments, value, onChange }: { departments: Map<string, string>; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-ink-dim">Department</span>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={field}>
        <option value="">No department</option>
        {[...departments.entries()]
          .sort((a, b) => a[1].localeCompare(b[1]))
          .map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
      </select>
    </label>
  );
}

/** HR adds someone who works here: their record, without an Orbit login. */
function AddStaffCard({ departments, onClose, onAdded }: { departments: Map<string, string>; onClose: () => void; onAdded: (uid: string) => void | Promise<void> }) {
  const [who, setWho] = useState<StaffIdentity>({ name: "", email: "", departmentId: null });
  const [job, setJob] = useState({ jobTitle: "", employment: "permanent" as StaffRecord["employment"], startDate: "", employeeNumber: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    setSaving(true);
    setError(null);
    const result = await addStaffAction({ identity: who, record: job });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    await onAdded(result.uid);
  };
  const box = (label: string, value: string, onChange: (v: string) => void, opts: { type?: string; placeholder?: string; required?: boolean } = {}) => (
    <label className="block">
      <span className="mb-1 block text-[11px] text-ink-dim">
        {label}
        {opts.required && <span className="text-orbit-red"> *</span>}
      </span>
      <input type={opts.type ?? "text"} value={value} placeholder={opts.placeholder} onChange={(e) => onChange(e.target.value)} className={field} />
    </label>
  );

  return (
    <form
      className="rounded-2xl bg-surface-card/70 p-5 ring-1 ring-line/[0.06]"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-medium text-ink-strong">Add staff</p>
          <p className="mt-1 text-[12px] text-ink-muted">For someone who works here without an Orbit login, or before they get one. Payroll, leave and records all start from here.</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-1 text-ink-dim hover:bg-surface-hover hover:text-ink" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-4 flex flex-col gap-5">
        <Section title="Person">
          {box("Full name", who.name, (v) => setWho({ ...who, name: v }), { required: true })}
          {box("Work email", who.email, (v) => setWho({ ...who, email: v }), { type: "email", placeholder: "Optional" })}
          {box("Phone", job.phone, (v) => setJob({ ...job, phone: v }), { type: "tel", placeholder: "Optional" })}
          <DepartmentSelect departments={departments} value={who.departmentId} onChange={(v) => setWho({ ...who, departmentId: v })} />
        </Section>
        <Section title="Job">
          {box("Job title", job.jobTitle, (v) => setJob({ ...job, jobTitle: v }))}
          <label className="block">
            <span className="mb-1 block text-[11px] text-ink-dim">Employment</span>
            <select value={job.employment} onChange={(e) => setJob({ ...job, employment: e.target.value as StaffRecord["employment"] })} className={field}>
              {EMPLOYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EMPLOYMENT_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            {box("Start date", job.startDate, (v) => setJob({ ...job, startDate: v }), { type: "date" })}
            {box("Employee number", job.employeeNumber, (v) => setJob({ ...job, employeeNumber: v }))}
          </div>
        </Section>
        <p className="text-[11px] text-ink-dim">
          Add ID, tax, next of kin and bank details on their record next. With a work email, their record joins their account if they get an Orbit login later (invited from Admin Tools).
        </p>
        {error && <p className="text-[12px] text-orbit-red">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="h-9 flex-1 rounded-lg bg-surface-control text-[12px] text-ink hover:bg-surface-hover">
            Cancel
          </button>
          <button type="submit" disabled={saving || who.name.trim().length < 2} className="h-9 flex-1 rounded-lg bg-ink-strong text-[12px] font-medium text-on-ink hover:opacity-90 disabled:opacity-40">
            {saving ? "Adding…" : "Add to staff"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-dim">{title}</h3>
      {children}
    </div>
  );
}
