"use client";

import { useEffect, useState } from "react";
import { TRIAL_DAYS, TRIAL_TIER } from "@/types/subscription";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { onboardingSchema, OnboardingInput } from "@/lib/validations/auth";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/firebase/client";
import { doc, setDoc, Timestamp, addDoc, collection } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/brand/logo";
import { friendlyAuthError } from "@/lib/firebase/auth-errors";
import { GlassSurface } from "@/components/ui/glass-surface";
import { signOut } from "@/lib/firebase/auth";
import { sendVerifyEmailAction } from "@/app/actions/verify-email";


export default function OnboardingPage() {
  const router = useRouter();
  const { user, firebaseUser, loading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  // Invited signups land here when their invite didn't go through. Owners,
  // and anyone who chooses to, get the setup form.
  const [startOwn, setStartOwn] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: user?.name ?? "",
    },
  });

  /* Signup already asked for a name. `defaultValues` is read once, on the
     first render, which lands before the profile loads, so the field used
     to come up empty and ask again. Fill it when the profile arrives and
     only show the field when there is genuinely no name on file. */
  const knownName = user?.name?.trim() ?? "";
  useEffect(() => {
    if (knownName) setValue("name", knownName, { shouldValidate: true });
  }, [knownName, setValue]);

  /* A workspace opens only for a confirmed email (the Firestore rules
     check the token's email_verified), so a sign-up cannot start trials
     under an address it does not own. Google sign-ins arrive confirmed. */
  const [verified, setVerified] = useState<boolean | null>(null);
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [autoSent, setAutoSent] = useState(false);
  useEffect(() => {
    if (firebaseUser) setVerified(firebaseUser.emailVerified);
  }, [firebaseUser]);

  const sendVerify = async () => {
    setVerifyBusy(true);
    setVerifyNote(null);
    const token = await firebaseUser?.getIdToken().catch(() => undefined);
    const res = await sendVerifyEmailAction(token).catch(() => ({ ok: false as const, error: "Couldn't send the email right now. Try again shortly." }));
    setVerifyBusy(false);
    if (res.ok && res.alreadyVerified) {
      await recheckVerified();
      return;
    }
    setVerifyNote(res.ok ? `Sent. Check ${firebaseUser?.email ?? "your inbox"}, and the spam folder too.` : res.error);
  };

  /* After they click the link (often in another tab), pick it up and
     refresh the token so the rules see email_verified. */
  const recheckVerified = async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    try {
      await firebaseUser.reload();
      if (firebaseUser.emailVerified) {
        await firebaseUser.getIdToken(true);
        setVerified(true);
        return true;
      }
    } catch {
      /* offline: leave as is */
    }
    return false;
  };

  // Only once the profile has loaded: before that an invited member, or
  // someone already in a workspace, would look like a new owner and be
  // sent a confirmation email they don't need.
  const needsVerify =
    !loading && verified === false && !user?.orgId && !(user?.role === "MEMBER" && !startOwn);
  useEffect(() => {
    if (!needsVerify || autoSent) return;
    setAutoSent(true);
    void sendVerify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsVerify, autoSent]);
  useEffect(() => {
    if (!needsVerify) return;
    const onFocus = () => void recheckVerified();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsVerify]);

  if (loading) return null;

  if (!firebaseUser) {
    router.push("/login");
    return null;
  }

  if (user?.orgId) {
    router.push("/dashboard");
    return null;
  }

  const awaitingInvite = user?.role === "MEMBER" && !startOwn;

  const onSubmit = async (data: OnboardingInput) => {
    setError(null);
    try {
      const uid = firebaseUser.uid;
      const now = Timestamp.now();

      const orgRef = await addDoc(collection(db, "organizations"), {
        name: data.orgName,
        ownerId: uid,
        createdAt: now,
        // Every new workspace starts with a 14-day Growth trial, then falls back to Free
        // unless it subscribes (tierInForce). The Firestore rules allow only this or Free here.
        subscription: {
          tier: TRIAL_TIER,
          status: "trialing",
          trialEndsAt: Date.now() + TRIAL_DAYS * 86_400_000,
          updatedAt: now,
        },
      });
      const orgId = orgRef.id;

      await setDoc(doc(db, "users", uid), {
        name: data.name,
        email: firebaseUser.email,
        orgId,
        role: "OWNER",
        createdAt: now,
      }, { merge: true });

      // Wait for Firestore replication before navigating
      setTimeout(() => {
        window.location.assign("/dashboard");
      }, 500);
    } catch (err: unknown) {
      setError(friendlyAuthError(err, "Couldn't save your details. Check your connection and try again."));
    }
  };

  return (
    <div className="min-h-screen bg-ground flex items-center justify-center p-4">
      <div className="w-full max-w-md animate-fade-in">
        <div className="flex flex-col items-center gap-3 mb-12 justify-center">
          <Logo size={40} />
          <span className="font-semibold text-ink text-lg tracking-tight">OrbitOS</span>
        </div>

        {awaitingInvite ? (
          <div className="text-center">
            <h1 className="text-2xl font-light text-ink tracking-tight">You&apos;re not in a workspace yet</h1>
            <p className="text-[13px] text-ink-muted leading-relaxed mt-3 max-w-sm mx-auto">
              You&apos;re signed in as <span className="text-ink">{firebaseUser.email}</span>. If a teammate
              invited you, open the link in their email again. It works for 7 days; if it has expired, ask them
              to send a new one.
            </p>
            <div className="mt-10 flex flex-col items-center gap-4">
              <Button type="button" variant="secondary" onClick={() => setStartOwn(true)} id="onboarding-start-own">
                Start my own workspace instead
              </Button>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  window.location.assign("/login");
                }}
                className="text-[13px] text-ink-muted underline-offset-4 hover:text-ink hover:underline transition-colors"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : needsVerify ? (
          <div className="text-center">
            <h1 className="text-2xl font-light text-ink tracking-tight">Confirm your email</h1>
            <p className="text-[13px] text-ink-muted leading-relaxed mt-3 max-w-sm mx-auto">
              We sent a link to <span className="text-ink">{firebaseUser.email}</span>. Click it, then come back here
              to set up your workspace.
            </p>
            {verifyNote && (
              <p role="status" className="text-[13px] text-ink-muted mt-4 max-w-sm mx-auto">{verifyNote}</p>
            )}
            <div className="mt-10 flex flex-col items-center gap-4">
              <Button
                type="button"
                id="onboarding-verified"
                onClick={async () => {
                  setVerifyNote(null);
                  if (!(await recheckVerified())) setVerifyNote("Not confirmed yet. Click the link in the email first.");
                }}
              >
                I&apos;ve confirmed it
              </Button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void sendVerify()}
                className="text-[13px] text-ink-muted underline-offset-4 hover:text-ink hover:underline transition-colors disabled:opacity-50"
              >
                {verifyBusy ? "Sending…" : "Send the email again"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  window.location.assign("/login");
                }}
                className="text-[13px] text-ink-muted underline-offset-4 hover:text-ink hover:underline transition-colors"
              >
                Use a different email
              </button>
            </div>
          </div>
        ) : (
        <>
        <div className="mb-10 text-center">
          <h1 className="text-2xl font-light text-ink tracking-tight">Set up your workspace</h1>
          <p className="text-[13px] text-ink-muted font-medium mt-2">
            {knownName ? "One detail and you're in." : "Two details and you're in."}
          </p>
        </div>

        <GlassSurface fallback="bg-surface-container/95 backdrop-blur-2xl" tint="surface-control" className="rounded-[40px] border border-outline-variant/10 shadow-overlay p-12">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {!knownName && (
            <div className="space-y-2.5">
              <Label htmlFor="onboard-name">Your name</Label>
              <Input
                id="onboard-name"
                autoComplete="name"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? "onboard-name-error" : undefined}
                placeholder="Your full name"
                {...register("name")}
              />
              {errors.name && (
                <p id="onboard-name-error" role="alert" className="text-[13px] text-orbit-red mt-1">{errors.name.message}</p>
              )}
            </div>
            )}

            <div className="space-y-2.5">
              <Label htmlFor="onboard-org">Company name</Label>
              <Input
                id="onboard-org"
                autoComplete="organization"
                aria-invalid={errors.orgName ? true : undefined}
                aria-describedby={errors.orgName ? "onboard-org-error" : undefined}
                placeholder="Your company or business name"
                {...register("orgName")}
              />
              {errors.orgName && (
                <p id="onboard-org-error" role="alert" className="text-[13px] text-orbit-red mt-1">{errors.orgName.message}</p>
              )}
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-orbit-red/[0.1] ring-1 ring-orbit-red/20 px-4 py-3">
                <p className="text-[13px] text-orbit-red font-medium">{error}</p>
              </div>
            )}

            <Button
              type="submit"
              className="w-full mt-2"
              disabled={isSubmitting}
              id="onboarding-submit"
            >
              {isSubmitting ? "Setting up…" : "Open my dashboard"}
            </Button>
          </form>
        </GlassSurface>
        </>
        )}
      </div>
    </div>
  );
}
