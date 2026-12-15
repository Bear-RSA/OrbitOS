"use client";

import { LayoutGrid } from "lucide-react";

import { useTodayEvents } from "@/hooks/use-today-events";
import { canOpenPage } from "@/lib/access/pages";
import { isDeskOrg } from "@/lib/desk/access-client";
import type { User } from "@/types/auth";
import type { Member } from "@/types/member";

import { CardEmpty, DashboardCard } from "./dashboard-card";
import { SalesDeskCards } from "./sales-desk-cards";
import { TodayScheduleCard } from "./today-schedule-card";

/* ------------------------------------------------------------------ */
/*  The dashboard for someone without Projects                         */
/*                                                                     */
/*  Most other cards are drawn from projects and their tasks. This     */
/*  shows the parts that aren't: the sales desk and today's meetings,  */
/*  each only for people who were given that page.                     */
/* ------------------------------------------------------------------ */

export function LimitedDashboard({
  user,
  members,
  clock24h,
  refreshKey,
}: {
  user: User;
  members: Member[];
  clock24h: boolean;
  refreshKey: number;
}) {
  const desk = isDeskOrg(user.orgId) && canOpenPage(user, "desk");
  const calendar = canOpenPage(user, "calendar");
  const { events, failed } = useTodayEvents(user.orgId, refreshKey, calendar);

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {desk && <SalesDeskCards orgId={user.orgId} refreshKey={refreshKey} />}
      {calendar && (
        <TodayScheduleCard
          events={events}
          failed={failed}
          uid={user.id}
          members={members}
          scope="mine"
          clock24h={clock24h}
        />
      )}
      {!desk && !calendar && (
        <DashboardCard interactive={false}>
          <CardEmpty
            icon={LayoutGrid}
            title="Nothing to show here yet"
            hint="Your pages are in the menu at the top. Internal Management can open more of them for you."
          />
        </DashboardCard>
      )}
    </div>
  );
}
