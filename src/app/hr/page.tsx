"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { getTeamStructureAction } from "@/app/actions/team-structure";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { DeskFrame } from "@/components/desk/desk-frame";
import { StaffDirectory } from "@/components/hr/staff-directory";
import { AppHeader } from "@/components/nav/app-header";
import { HrDesk } from "@/components/office/office-hr";
import { useAuth } from "@/contexts/auth-context";
import { canOpenPage } from "@/lib/access/pages";
import { isDeskOrg } from "@/lib/desk/access-client";
import { isHrAdmin } from "@/lib/hr/staff";
import { normaliseRole } from "@/lib/members/rank";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  /hr — people                                                       */
/*                                                                     */
/*  Staff: everyone in the workspace and their records (lib/hr/staff). */
/*  Leave: requests, approvals and who's off (the office's HR desk).   */
/*  Payroll: salaries and payslips, the desk app in its HR mode — for  */
/*  HR admins in the workspace that has the desk.                      */
/* ------------------------------------------------------------------ */

type Tab = "staff" | "leave" | "payroll";

export default function HrPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("staff");
  const [departments, setDepartments] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (!loading && !user) router.push("/login?redirect=%2Fhr");
  }, [loading, user, router]);

  // ?tab=payroll (the desk's payroll links land here) opens that tab.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("tab");
    if (asked === "leave" || asked === "payroll" || asked === "staff") setTab(asked);
  }, []);

  useEffect(() => {
    if (!user?.orgId) return;
    getTeamStructureAction()
      .then((r) => r.success && setDepartments(new Map(r.structure.departments.map((d) => [d.id, d.name]))))
      .catch(() => {});
  }, [user?.orgId]);

  const payroll = useMemo(
    () => !!user && isDeskOrg(user.orgId) && canOpenPage(user, "desk") && isHrAdmin(normaliseRole(user.role)),
    [user]
  );

  if (loading || !user) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-ground">
        <OrbitLoader />
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "staff", label: "Staff" },
    { id: "leave", label: "Leave" },
    ...(payroll ? [{ id: "payroll" as const, label: "Payroll" }] : []),
  ];
  const current = tab === "payroll" && !payroll ? "staff" : tab;
  const pick = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", t === "staff" ? "/hr" : `/hr?tab=${t}`);
  };

  return (
    <div className={cn("flex flex-col bg-ground text-ink", current === "payroll" ? "h-[calc(100dvh-2.5rem-env(safe-area-inset-bottom,0px))]" : "min-h-[100dvh]")}>
      <AppHeader user={user} variant="flush" />
      <div className="mx-auto flex w-full max-w-6xl items-end justify-between gap-4 px-5 pt-6 sm:px-8 lg:px-10">
        <h1 className="text-4xl font-light tracking-tighter text-ink">HR</h1>
        <nav aria-label="HR" className="flex gap-1 rounded-xl bg-surface-card/70 p-1 ring-1 ring-line/[0.06]">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => pick(t.id)}
              aria-pressed={current === t.id}
              className={cn(
                "rounded-lg px-4 py-1.5 text-[13px] transition-colors",
                current === t.id ? "bg-surface-control text-ink-strong" : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      {current === "payroll" ? (
        <main className="mt-4 min-h-0 flex-1 overflow-hidden">
          <DeskFrame mode="hr" title="Payroll" />
        </main>
      ) : (
        <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-6 sm:px-8 lg:px-10">
          {current === "staff" ? <StaffDirectory departments={departments} /> : <HrDesk viewerId={user.id} />}
        </main>
      )}
    </div>
  );
}
