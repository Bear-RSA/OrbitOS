"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CalendarOff,
  FolderKanban,
  Gamepad2,
  ListChecks,
  Loader2,
  Lock,
  MessageSquare,
  NotebookPen,
  Shield,
  Ticket,
  Users,
  X,
} from "lucide-react";

import { UserAvatar } from "@/components/ui/user-avatar";
import type { PageKey } from "@/lib/access/pages";
import { confirmPassword } from "@/lib/firebase/auth";
import type { OfficeDesk } from "@/lib/office/desk";
import { cn } from "@/lib/utils/classnames";

import { Arcade, GAMES, type GameId } from "./office-games";
import { HrDesk } from "./office-hr";
import { TasksPanel } from "./office-tools";

/* ------------------------------------------------------------------ */
/*  A computer in the office                                           */
/*                                                                     */
/*  Every desk's computer belongs to someone: the person whose desk or */
/*  office it stands in. Clicking one opens it full screen on its lock */
/*  screen, and only its owner can sign in, with the same password     */
/*  they sign in to OrbitOS with (checked by Firebase, not here).      */
/*  Signed in, it is your workspace: your tasks, the app's own pages   */
/*  (the sales desk, projects, calendar…) in a window, each only if    */
/*  you may open it, and an arcade for a break.                        */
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
  { id: "arcade", label: "Arcade", href: null, page: null, icon: Gamepad2 },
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
  const [game, setGame] = useState<GameId | null>(null);
  const [clock, setClock] = useState(() => new Date());
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const enteredFullScreen = useRef(false);

  // The computer takes the whole screen while you sit at it, and gives it back when you leave.
  useEffect(() => {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement
        .requestFullscreen()
        .then(() => (enteredFullScreen.current = true))
        .catch(() => {});
    }
    return () => {
      if (enteredFullScreen.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || checking) return;
    setChecking(true);
    setLockError(null);
    const result = await confirmPassword(password);
    setChecking(false);
    if (result === "ok") {
      setPassword("");
      setSignedIn(true);
      return;
    }
    setLockError(
      result === "wrong"
        ? "That password isn't right."
        : result === "throttled"
          ? "Too many tries. Wait a minute, then try again."
          : "Couldn't check your password. Check your connection and try again."
    );
  };

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (game ? setGame(null) : open ? setOpen(null) : onClose());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, game, onClose]);

  const apps = APPS.filter((a) => !a.page || canOpen(a.page));
  const app = apps.find((a) => a.id === open) ?? null;
  /* Each page window loads a whole OrbitOS page, which takes a moment. Once opened it
     stays loaded, out of sight, so opening it again is instant; locking or leaving the
     computer lets them all go. */
  const [kept, setKept] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string[]>([]);
  useEffect(() => {
    if (app?.href && !kept.includes(app.id)) setKept((k) => [...k, app.id]);
  }, [app, kept]);
  useEffect(() => {
    if (!signedIn) {
      setKept([]);
      setLoaded([]);
    }
  }, [signedIn]);
  const pages = apps.filter((a) => a.href && (kept.includes(a.id) || a.id === open));
  const time = clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const date = clock.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const wallpaper = `radial-gradient(ellipse at 30% 20%, ${accent}cc, #141826 55%, #07080d)`;

  if (typeof document === "undefined") return null;
  /* On <body>, above everything: inside the office's fixed layer, the page's own
     footer and bars would paint over the screen and swallow "Leave computer". */
  return createPortal(
    <div className="fixed inset-0 z-50 flex bg-black" role="dialog" aria-modal="true" aria-label={`${label} computer`}>
      {/* The screen, edge to edge. */}
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#0b0c12]">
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
                  <form onSubmit={unlock} className="flex flex-col items-center gap-2">
                    <div className="flex items-center gap-1 rounded-full bg-white/15 p-1 pl-4 ring-1 ring-white/25 backdrop-blur focus-within:ring-white/60">
                      <label htmlFor="computer-password" className="sr-only">
                        Your OrbitOS password
                      </label>
                      <input
                        id="computer-password"
                        type="password"
                        autoFocus
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setLockError(null);
                        }}
                        placeholder="Password"
                        className="w-56 bg-transparent text-[14px] text-white placeholder:text-white/50 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!password || checking}
                        aria-label="Sign in"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141826] transition-opacity disabled:opacity-40"
                      >
                        {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                      </button>
                    </div>
                    <p role="alert" className="min-h-[18px] text-[12px] text-rose-200">
                      {lockError ?? <span className="text-white/55">The password you sign in to OrbitOS with</span>}
                    </p>
                  </form>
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

            {pages.map((p) => (
              <Window
                key={p.id}
                title={p.label}
                hidden={p.id !== open}
                onClose={() => setOpen(null)}
              >
                <div className="relative h-full w-full bg-ground">
                  {!loaded.includes(p.id) && (
                    <p className="absolute inset-0 flex items-center justify-center gap-2 text-[13px] text-ink-muted">
                      <Loader2 className="h-4 w-4 animate-spin" /> Opening {p.label}…
                    </p>
                  )}
                  <iframe
                    src={p.href!}
                    title={p.label}
                    onLoad={() => setLoaded((l) => (l.includes(p.id) ? l : [...l, p.id]))}
                    className="relative h-full w-full border-0"
                  />
                </div>
              </Window>
            ))}

            {app && !app.href && (
              <Window
                title={app.id === "arcade" && game ? `Arcade · ${GAMES.find((g) => g.id === game)?.label}` : app.label}
                onBack={app.id === "arcade" && game ? () => setGame(null) : undefined}
                onClose={() => {
                  setOpen(null);
                  setGame(null);
                }}
              >
                {app.id === "arcade" ? (
                  <Arcade game={game} onPick={setGame} />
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
                  setGame(null);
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
    </div>,
    document.body
  );
}

function Window({
  title,
  onClose,
  onBack,
  hidden = false,
  children,
}: {
  title: string;
  onClose: () => void;
  onBack?: () => void;
  /** Kept loaded but out of sight. */
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      hidden={hidden}
      className={cn(
        "absolute inset-x-2 bottom-12 top-14 z-10 flex flex-col overflow-hidden rounded-xl bg-surface-card shadow-2xl ring-1 ring-white/15 sm:inset-x-6",
        hidden && "!hidden"
      )}
    >
      <div className="flex h-9 shrink-0 items-center justify-between bg-[#1c1d26] px-3 text-white">
        <span className="flex items-center gap-2 text-[12px] font-medium">
          {onBack && (
            <button type="button" onClick={onBack} className="rounded-md px-1.5 py-0.5 text-[11px] text-white/80 hover:bg-white/15">
              ← Games
            </button>
          )}
          {title}
        </span>
        <button type="button" onClick={onClose} aria-label={`Close ${title}`} className={cn("flex h-6 w-6 items-center justify-center rounded-md hover:bg-white/15")}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
