"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowUpRight,
  Circle,
  CircleDot,
  CircleMinus,
  Clock,
  Crown,
  Gauge,
  Mail,
  Monitor,
  MonitorCog,
  Moon,
  Sun,
  UserRound,
  Users,
  Zap,
} from "lucide-react";

import { canOpenPage } from "@/lib/access/pages";
import { isDeskOrg } from "@/lib/desk/access-client";
import { setPresenceMode } from "@/lib/queries/status";
import { User } from "@/types/auth";
import { PresenceMode, ThemeMode } from "@/types/preferences";
import { usePreferences } from "@/hooks/use-preferences";
import {
  DashboardCard,
  CardHeader,
  StatusChip,
} from "@/components/dashboard/dashboard-card";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  FormNotice,
  ReadonlyRow,
  SegmentedRow,
  SettingsButton,
  SettingsList,
  ToggleRow,
} from "./settings-primitives";

/* ------------------------------------------------------------------ */
/*  General — identity summary, presence, and interface preferences     */
/* ------------------------------------------------------------------ */

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
];

const PRESENCE_OPTIONS: { value: PresenceMode; label: string; icon: typeof Zap }[] = [
  { value: "auto", label: "Auto", icon: Gauge },
  { value: "available", label: "Available", icon: Circle },
  { value: "busy", label: "Busy", icon: CircleDot },
  { value: "dnd", label: "Do not disturb", icon: CircleMinus },
  { value: "away", label: "Away", icon: Clock },
  { value: "focused", label: "Focused", icon: Zap },
  { value: "offline", label: "Offline", icon: Moon },
];

export function GeneralSection({ user }: { user: User }) {
  const router = useRouter();
  const { preferences, update, pending, error } = usePreferences();
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [presenceSaving, setPresenceSaving] = useState(false);

  const isOwner = user.role === "OWNER";
  const joined = user.createdAt?.toDate
    ? format(user.createdAt.toDate(), "d MMM yyyy")
    : "—";

  /**
   * Presence writes three fields at once, so it does not go through the
   * generic preference hook.
   *
   * `manualOverride` is what the status engine in `syncOperationalStatusAction`
   * reads before it recalculates presence from workload — without it, an
   * explicit choice here would be silently reverted on the next task change.
   */
  const handlePresence = async (next: PresenceMode) => {
    if (next === preferences.presence) return;
    setPresenceSaving(true);
    setPresenceError(null);
    try {
      await setPresenceMode(user.id, preferences, next);
    } catch (err) {
      console.error("[Settings] Presence update failed", err);
      setPresenceError("Could not update your presence. Try again.");
    } finally {
      setPresenceSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* ── Account ───────────────────────────────────────────────── */}
      <DashboardCard interactive={false}>
        <CardHeader
          title="Account"
          icon={UserRound}
          meta={
            <StatusChip
              label={user.role}
              icon={isOwner ? Crown : Users}
              tone="neutral"
            />
          }
        />

        <div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-center">
          <UserAvatar photoURL={user.photoURL} name={user.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-light tracking-tight text-ink">
              {user.name}
            </p>
            <p className="mt-1.5 inline-flex min-w-0 items-center gap-2">
              <Mail className="h-3 w-3 shrink-0 text-ink-faint" aria-hidden />
              <span className="truncate font-mono text-[12px] text-ink-muted">
                {user.email}
              </span>
            </p>
          </div>
          <SettingsButton
            variant="quiet"
            icon={ArrowUpRight}
            onClick={() => router.push("/profile")}
          >
            Edit Profile
          </SettingsButton>
        </div>

        <SettingsList className="border-t border-line/[0.05] pt-5">
          <ReadonlyRow
            title="Member since"
            description="The day this account joined the workspace."
            value={joined}
          />
          <ReadonlyRow
            title="Sign-in email"
            description="Changing this requires re-verification and is not yet self-service."
            value={user.email}
          />
        </SettingsList>
      </DashboardCard>

      {/* ── Presence ──────────────────────────────────────────────── */}
      <DashboardCard interactive={false}>
        <CardHeader
          title="Presence"
          icon={Gauge}
          meta={
            <StatusChip
              label={preferences.presence === "auto" ? "Automatic" : "Manual"}
              tone={preferences.presence === "auto" ? "neutral" : "warning"}
            />
          }
        />

        <SettingsList>
          <SegmentedRow<PresenceMode>
            title="How teammates see you"
            description={
              preferences.presence === "auto"
                ? "OrbitOS derives your status from active workload, recent activity and calls."
                : preferences.presence === "dnd"
                  ? "No pushes, chimes or ringing until you pick something else. Calls still show, silently."
                  : "Your status is pinned to this value until you switch back to Auto. Being in a call still shows."
            }
            value={preferences.presence}
            options={PRESENCE_OPTIONS}
            onChange={handlePresence}
            disabled={presenceSaving}
            stacked
          />
        </SettingsList>

        <FormNotice tone="error">{presenceError}</FormNotice>
      </DashboardCard>

      {/* ── Interface ─────────────────────────────────────────────── */}
      <DashboardCard interactive={false}>
        <CardHeader title="Interface" icon={MonitorCog} />

        <SettingsList>
          <ToggleRow
            id="pref-clock-24h"
            title="24-hour clock"
            description="Shows the dashboard clock as 14:05 rather than 2:05 PM."
            checked={preferences.clock24h}
            busy={pending === "clock24h"}
            onChange={(next) => update({ clock24h: next })}
          />
          <ToggleRow
            id="pref-reduced-motion"
            title="Reduce motion"
            description="Turns off reveal animations and transitions. Your device setting is always respected on top of this."
            checked={preferences.reducedMotion}
            busy={pending === "reducedMotion"}
            onChange={(next) => update({ reducedMotion: next })}
          />
          {isDeskOrg(user.orgId) && canOpenPage(user, "desk") && (
            <ToggleRow
              id="pref-desk-glass"
              title="See-through sales desk"
              description="Shows the moving planet behind the sales desk. Off keeps the desk solid and easier to read."
              checked={preferences.deskGlass}
              busy={pending === "deskGlass"}
              onChange={(next) => update({ deskGlass: next })}
            />
          )}
          <SegmentedRow<ThemeMode>
            title="Appearance"
            description={
              preferences.theme === "system"
                ? "Follows your device between light and dark automatically."
                : "Applies everywhere you are signed in, on every device."
            }
            value={preferences.theme}
            options={THEME_OPTIONS}
            onChange={(next) => update({ theme: next })}
            disabled={pending === "theme"}
          />
        </SettingsList>

        <FormNotice tone="error">{error}</FormNotice>
      </DashboardCard>
    </div>
  );
}
