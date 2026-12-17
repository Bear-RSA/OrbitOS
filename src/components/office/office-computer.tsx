"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Briefcase,
  CalendarDays,
  CalendarOff,
  FolderKanban,
  ListChecks,
  Lock,
  LogIn,
  MessageSquare,
  NotebookPen,
  Shield,
  Ticket,
  Users,
  X,
} from "lucide-react";

import { UserAvatar } from "@/components/ui/user-avatar";
import type { PageKey } from "@/lib/access/pages";
import type { OfficeDesk } from "@/lib/office/desk";
import { cn } from "@/lib/utils/classnames";

import { HrDesk } from "./office-hr";
import { TasksPanel } from "./office-tools";

/* ------------------------------------------------------------------ */
/*  A computer in the office                                           */
/*                                                                     */
/*  Every desk's computer belongs to someone: the person whose desk or */
/*  office it stands in. Clicking one shows its lock screen with its   */
/*  owner's name, and only its owner can sign in — the session already */
/*  says who you are, so the sign-in is yours to make and nobody       */
/*  else's. Signed in, it is your workspace: your tasks, and the app's */
/*  own pages (the sales desk, projects, calendar…) in a window, each  */
/*  only if you may open it.                                           */
/* ------------------------------------------------------------------ */

export interface ComputerApp {
  id: string;
  label: string;
  href: string | null;
  page: PageKey | null;
}

const APPS: (ComputerApp & { icon: typeof Users })[] = [
  { id: "tasks", label: "My tasks", href: null, page: null, icon: ListChecks },
  { id: "hr", label: "HR · Leave", href: null, page: null, icon: CalendarOff },
  { id: "desk", label: "Sales desk", href: "/desk", page: "desk", icon: Briefcase },
  { id: "projects", label: "Projects", href: "/projects", page: "projects", icon: FolderKanban },
  { id: "calendar", label: "Calendar", href: "/calendar", page: "calendar", icon: CalendarDays },
  { id: "messages", label: "Messages", href: "/messages", page: "messages", icon: MessageSquare },
  { id: "tickets", label: "Tickets", href: "/tickets", page: "tickets", icon: Ticket },
  { id: "vault", label: "Vault", href: "/vault", page: "vault", icon: Shield },
  { id: "teams", label: "Teams", href: "/teams", page: "teams", icon: Users },
];

export function OfficeComputer({
  label,
  owner,
  viewerId,
  accent,
  businessName,
  canOpen,
  desk,
  setDesk,
  onClose,
}: {
  label: string;
  owner: { id: string; name: string; photoURL: string | null } | null;
  viewerId: string;
  accent: string;
  businessName: string;
  /** Whether you may open this page; the sales desk also needs your workspace to have it. */
  canOpen: (page: PageKey) => boolean;
  desk: OfficeDesk;
  setDesk: (change: (d: OfficeDesk) => OfficeDesk) => void;
  onClose: () => void;
}) {
  const mine = owner?.id === viewerId;
  const [signedIn, setSignedIn] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (open ? setOpen(null) : onClose());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const apps = APPS.filter((a) => !a.page || canOpen(a.page));
  const app = apps.find((a) => a.id === open) ?? null;
  const time = clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const date = clock.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const wallpaper = `radial-gradient(ellipse at 30% 20%, ${accent}cc, #141826 55%, #07080d)`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label={`${label} computer`}>
      {/* The monitor. */}
      <div className="relative flex h-full max-h-[860px] w-full max-w-[1400px] flex-col overflow-hidden rounded-2xl bg-[#0b0c12] shadow-2xl ring-[10px] ring-[#1c1d26]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-20 flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[12px] text-white backdrop-blur transition-colors hover:bg-white/20"
        >
          <X className="h-3.5 w-3.5" /> Leave computer
        </button>

        {!signedIn ? (
          /* ---------- the lock screen ---------- */
          <div className="flex flex-1 flex-col items-center justify-center gap-5 text-white" style={{ background: wallpaper }}>
            <div className="text-center">
              <p className="text-6xl font-extralight tabular-nums tracking-tight">{time}</p>
              <p className="mt-1 text-[14px] text-white/70">{date}</p>
            </div>
            {owner ? (
              <>
                <UserAvatar photoURL={owner.photoURL} name={owner.name} size="lg" uid={owner.id} />
                <p className="text-[17px] font-medium">{owner.name}</p>
                {mine ? (
                  <button
                    type="button"
                    onClick={() => setSignedIn(true)}
                    className="flex h-10 items-center gap-2 rounded-full bg-white px-6 text-[13px] font-semibold text-[#141826] transition-transform hover:scale-[1.03]"
                  >
                    <LogIn className="h-4 w-4" /> Sign in
                  </button>
                ) : (
                  <p className="flex items-center gap-2 rounded-full bg-black/30 px-4 py-2 text-[13px] text-white/80">
                    <Lock className="h-3.5 w-3.5" /> Locked. Only {owner.name.split(" ")[0]} can sign in here.
                  </p>
                )}
              </>
            ) : (
              <p className="flex items-center gap-2 rounded-full bg-black/30 px-4 py-2 text-[13px] text-white/80">
                <Lock className="h-3.5 w-3.5" /> {label} isn&apos;t anyone&apos;s yet.
              </p>
            )}
            <p className="absolute bottom-4 text-[11px] text-white/40">{businessName || "OrbitOS"} · {label}</p>
          </div>
        ) : (
          /* ---------- the desktop ---------- */
          <div className="relative flex flex-1 flex-col" style={{ background: wallpaper }}>
            <div className="grid flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(92px,1fr))] content-start gap-2 p-6 pr-40">
              {apps.map(({ id, label: name, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onDoubleClick={() => setOpen(id)}
                  onClick={() => setOpen(id)}
                  className="flex flex-col items-center gap-1.5 rounded-xl p-2 text-white transition-colors hover:bg-white/10 focus:bg-white/15 focus:outline-none"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 shadow-lg ring-1 ring-white/20">
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="text-center text-[11px] font-medium drop-shadow">{name}</span>
                </button>
              ))}
            </div>

            {app && (
              <Window title={app.label} onClose={() => setOpen(null)}>
                {app.href ? (
                  <iframe src={app.href} title={app.label} className="h-full w-full border-0 bg-ground" />
                ) : app.id === "hr" ? (
                  <div className="h-full overflow-y-auto bg-ground p-4">
                    <div className="mx-auto max-w-xl">
                      <HrDesk viewerId={viewerId} />
                    </div>
                  </div>
                ) : (
                  <div className="h-full overflow-y-auto bg-ground p-4 text-ink">
                    <TasksPanel desk={desk} setDesk={setDesk} onClose={() => setOpen(null)} onFocus={() => setOpen(null)} />
                  </div>
                )}
              </Window>
            )}

            {/* The taskbar. */}
            <div className="flex h-11 shrink-0 items-center gap-2 bg-black/50 px-3 text-white backdrop-blur">
              <span className="flex items-center gap-2 text-[12px] font-medium">
                <NotebookPen className="h-4 w-4 opacity-70" /> {owner?.name}
              </span>
              <div className="flex flex-1 justify-center gap-1">
                {app && <span className="rounded-md bg-white/15 px-3 py-1 text-[11px]">{app.label}</span>}
              </div>
              <span className="text-[12px] tabular-nums text-white/80">{time}</span>
              <button
                type="button"
                onClick={() => {
                  setOpen(null);
                  setSignedIn(false);
                }}
                className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] text-white/80 transition-colors hover:bg-white/15"
              >
                <Lock className="h-3.5 w-3.5" /> Lock
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Window({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-x-3 bottom-14 top-3 z-10 flex flex-col overflow-hidden rounded-xl bg-surface-card shadow-2xl ring-1 ring-white/15 sm:inset-x-10 sm:top-8">
      <div className="flex h-9 shrink-0 items-center justify-between bg-[#1c1d26] px-3 text-white">
        <span className="text-[12px] font-medium">{title}</span>
        <button type="button" onClick={onClose} aria-label={`Close ${title}`} className={cn("flex h-6 w-6 items-center justify-center rounded-md hover:bg-white/15")}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
