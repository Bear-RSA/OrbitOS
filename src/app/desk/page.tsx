"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { OrbitLoader } from "@/components/brand/orbit-loader";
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
/* ------------------------------------------------------------------ */

export default function DeskPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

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
      <main className="mt-3 flex-1 overflow-hidden">
        <iframe src="/desk/app" title="MiraiStack sales desk" className="h-full w-full border-0" />
      </main>
    </div>
  );
}
