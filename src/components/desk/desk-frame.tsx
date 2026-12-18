"use client";

import { useEffect, useState } from "react";

import { ORBIT_TRAVEL, type OrbitTravel } from "@/components/marketing/orbit-backdrop";

/* ------------------------------------------------------------------ */
/*  The desk app in a frame                                            */
/*                                                                     */
/*  One desk app (src/lib/desk/desk.html) serves three tabs: the sales */
/*  desk, Accounting and HR's payroll. `mode` says which, and the app  */
/*  shows only that tab's sections. A link such as /accounting#invoices */
/*  opens that section: the hash is handed on to the frame.            */
/* ------------------------------------------------------------------ */

export type DeskMode = "sales" | "accounting" | "hr";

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
    const at = links.findIndex((a) => a.getAttribute("href") === win.location.hash.split("/")[0]);
    travel({ section: Math.max(0, at) });
    onScroll();
  };
  // The listeners go with the frame's own window when it is unloaded.
  win.addEventListener("scroll", onScroll, { passive: true });
  win.addEventListener("hashchange", onSection);
  onSection();
}

export function DeskFrame({ mode, title }: { mode: DeskMode; title: string }) {
  const [section, setSection] = useState("");
  useEffect(() => {
    const h = window.location.hash;
    // A section, or one record in it: #clients/lead-abc opens that client's page.
    if (/^#[a-z]{1,20}(\/[\w-]{1,80})?$/.test(h)) setSection(h);
  }, []);
  return (
    <iframe
      src={`/desk/app?mode=${mode}${section}`}
      title={title}
      className="h-full w-full border-0 bg-transparent"
      onLoad={(e) => followFrame(e.currentTarget)}
    />
  );
}
