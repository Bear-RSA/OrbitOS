"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";

import { AppHeader } from "@/components/nav/app-header";
import { useAuth } from "@/contexts/auth-context";
import { canOpenPage, pageForPath, PAGE_LABEL } from "@/lib/access/pages";

/* ------------------------------------------------------------------ */
/*  Stands in for a page the viewer wasn't given                       */
/*                                                                     */
/*  One check for every route, above the pages, so no page can forget  */
/*  it. It follows the live profile: access changed in Admin Tools     */
/*  applies to a tab that is already open. This is what people see;    */
/*  the server actions and firestore.rules refuse the data itself.     */
/* ------------------------------------------------------------------ */

export function PageAccessGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const page = pageForPath(usePathname());

  // Signed out, loading, or between workspaces: the page handles those itself.
  if (!page || !user?.orgId || canOpenPage(user, page)) return <>{children}</>;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-ground text-ink">
      <AppHeader user={user} variant="flush" />
      <main className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:px-10">
        <Lock className="mb-5 h-5 w-5 text-ink-dim" aria-hidden />
        <h1 className="mb-3 text-3xl font-light tracking-tight">You don&apos;t have access to {PAGE_LABEL[page]}</h1>
        <p className="max-w-prose text-[13px] leading-relaxed text-ink-muted">
          Internal Management sets which pages you can open. If you need this one for your work, ask them to turn it
          on.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-block rounded-sm text-[13px] text-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Back to the dashboard
        </Link>
      </main>
    </div>
  );
}
