"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { OrbitLoader } from "@/components/brand/orbit-loader";
import { ORBIT_TRAVEL, type OrbitTravel } from "@/components/marketing/orbit-backdrop";
import { AppHeader } from "@/components/nav/app-header";
import { useAuth } from "@/contexts/auth-context";
import { isDeskOrg } from "@/lib/desk/access-client";

/* ------------------------------------------------------------------ */
/*  /desk — MiraiStack's sales desk                                    */
/*                                                                     */
/*  Leads, tenders, proposals, money, events, content and documents,   */
/*  for the MiraiStack workspace only. The desk is its own full app,   */
/*  so it runs in a frame under the OrbitOS header rather than inside  */
/*  the page column. Whether the frame loads anything is decided on    */
/*  the server; the check here only spares other workspaces an empty   */
/*  frame.                                                             */
/*                                                                     */
/*  The desk paints its own solid ground unless the member turns on    */
/*  "See-through sales desk" in General settings. Then the planet      */
/*  behind every OrbitOS page shows through its glass panels, and both */
/*  documents must resolve to the same colour scheme, or the browser   */
/*  paints the frame an opaque ground.                                 */
/* ------------------------------------------------------------------ */

const travel = (detail: OrbitTravel) =>
  window.dispatchEvent(new CustomEvent<OrbitTravel>(ORBIT_TRAVEL, { detail }));

/** Passes the framed desk's scroll and section on to the orbit backdrop. */
function followFrame(frame: HTMLIFrameElement) {
  const win = frame.contentWindow;
  if (!win) return;
  const onScroll = () => {
    const max = win.document.documentElement.scrollHeight - win.innerHeight;
    travel({ progress: max > 0 ? Math.min(1, Math.max(0, win.scrollY / max)) : 0 });
  };
  const onSection = () => {
    const links = [...win.document.querySelectorAll("nav.side a[data-v]")];
    const at = links.findIndex((a) => a.getAttribute("href") === win.location.hash);
    travel({ section: Math.max(0, at) });
    onScroll();
  };
  // The listeners go with the frame's own window when it is unloaded.
  win.addEventListener("scroll", onScroll, { passive: true });
  win.addEventListener("hashchange", onSection);
  onSection();
}

export default function DeskPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  // A link such as /desk#goals (from the dashboard cards) opens that
  // section: the hash is handed on to the framed desk, which routes on it.
  const [section, setSection] = useState("");
  useEffect(() => {
    const h = window.location.hash;
    if (/^#[a-z]{1,20}$/.test(h)) setSection(h);
  }, []);

  useEffect(() => {
    if (!loading && !user) router.push("/login?redirect=%2Fdesk");
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-ground">
        <OrbitLoader />
      </div>
    );
  }

  if (!isDeskOrg(user.orgId)) {
    return (
      <div className="flex min-h-[100dvh] flex-col bg-ground text-ink">
        <AppHeader user={user} variant="flush" />
        <main className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:px-10">
          <h1 className="mb-3 text-3xl font-light tracking-tight">Not available</h1>
          <p className="text-[13px] text-ink-dim">The sales desk isn&apos;t part of this workspace.</p>
        </main>
      </div>
    );
  }

  /* Viewport minus the h-10 site credit below it, as on Messages. */
  return (
    <div className="flex h-[calc(100dvh-2.5rem-env(safe-area-inset-bottom,0px))] flex-col bg-ground text-ink">
      <AppHeader user={user} variant="flush" />
      <main className="mt-3 min-h-0 flex-1 overflow-hidden">
        <iframe
          src={`/desk/app${section}`}
          title="MiraiStack sales desk"
          className="h-full w-full border-0 bg-transparent"
          onLoad={(e) => followFrame(e.currentTarget)}
        />
      </main>
    </div>
  );
}
