"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resetLocalSession } from "@/lib/firebase/reset";

/** A normal load, cold start included, finishes well inside this. */
const STUCK_AFTER_MS = 15_000;

/**
 * Appears under a full-screen loader once it has run too long.
 *
 * A stalled Firestore read never errors, so without this the loader is a
 * dead end: the only way out was clearing the site's data by hand. After
 * 15 seconds this offers to do that and send the user back to sign in.
 */
export function StuckLoaderEscape() {
  const [visible, setVisible] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), STUCK_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="flex flex-col items-center gap-3 animate-in fade-in duration-500">
      <p className="max-w-[260px] text-center text-[12px] leading-relaxed text-ink-dim">
        This is taking longer than it should. Resetting clears this
        browser&apos;s saved copy of your workspace. Nothing in your account
        is lost.
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={resetting}
        onClick={() => {
          setResetting(true);
          void resetLocalSession();
        }}
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        {resetting ? "Resetting…" : "Reset and sign in again"}
      </Button>
    </div>
  );
}
