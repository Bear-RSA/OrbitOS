"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { OrbitLoader } from "@/components/brand/orbit-loader";
import { DeskFrame } from "@/components/desk/desk-frame";
import { AppHeader } from "@/components/nav/app-header";
import { useAuth } from "@/contexts/auth-context";
import { isDeskOrg } from "@/lib/desk/access-client";

/* ------------------------------------------------------------------ */
/*  /accounting — the business's money                                 */
/*                                                                     */
/*  The money calendar, invoices, receipts, debit orders, bank         */
/*  accounts and finance goals: the desk app in its accounting mode,   */
/*  on the same data the sales desk invoices from. Admins only, which  */
/*  the server decides on every request; others see why.              */
/* ------------------------------------------------------------------ */

export default function AccountingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.push("/login?redirect=%2Faccounting");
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
          <p className="text-[13px] text-ink-dim">Accounting isn&apos;t part of this workspace yet.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-2.5rem-env(safe-area-inset-bottom,0px))] flex-col bg-ground text-ink">
      <AppHeader user={user} variant="flush" />
      <main className="mt-3 min-h-0 flex-1 overflow-hidden">
        <DeskFrame mode="accounting" title="Accounting" />
      </main>
    </div>
  );
}
