"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ListChecks, Plus } from "lucide-react";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DialogHeading, DialogNotice } from "@/components/ui/dialog-parts";
import { CreateTaskDialog } from "@/components/tasks/create-task-dialog";
import { useAuth } from "@/contexts/auth-context";
import { generateRecapAction, getRecapAction } from "@/app/actions/recaps";
import { canOpenPage } from "@/lib/access/pages";
import { getProjectsByOrg } from "@/lib/queries/projects";
import { getMembersByOrg } from "@/lib/queries/members";
import type { Member } from "@/types/member";
import type { RecapActionItem, RecapPayload } from "@/types/recap";

/* ------------------------------------------------------------------ */
/*  Recap dialog                                                       */
/*                                                                     */
/*  The meeting, in the shape people act on: what happened, what was   */
/*  decided, who said they would do what. Opens from the transcript    */
/*  card after a call and from the Transcripts page.                   */
/*                                                                     */
/*  Nothing is spent by opening it. A recap that exists is read; one   */
/*  that does not is made only when somebody presses the button, so    */
/*  the allowance is never spent on a dialog opened by accident.       */
/* ------------------------------------------------------------------ */

interface RecapDialogProps {
  roomId: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Phase = "loading" | "absent" | "making" | "ready";

const SECTION_LABEL = "mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-dim";

export function RecapDialog({ roomId, title, open, onOpenChange }: RecapDialogProps) {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>("loading");
  const [recap, setRecap] = useState<RecapPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* "Make it a task" — the existing task dialog, started from the item. */
  const [projects, setProjects] = useState<{ id: string; name: string }[] | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [taskSeed, setTaskSeed] = useState<{ index: number; title: string; description: string; assignedTo: string[] } | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPhase("loading");
    setError(null);

    getRecapAction({ roomId }).then((result) => {
      if (cancelled) return;
      if (!result.success) {
        setError(result.error);
        setPhase("absent");
      } else if (result.recap) {
        setRecap(result.recap);
        setPhase("ready");
      } else {
        setPhase("absent");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, roomId]);

  const make = useCallback(async () => {
    setPhase("making");
    setError(null);
    const result = await generateRecapAction({ roomId });
    if (result.success) {
      setRecap(result.recap);
      setPhase("ready");
    } else {
      setError(result.error);
      setPhase("absent");
    }
  }, [roomId]);

  const startTask = useCallback(
    async (item: RecapActionItem, index: number) => {
      if (!user?.orgId) return;
      if (!projects) {
        const [list, people] = await Promise.all([getProjectsByOrg(user.orgId), getMembersByOrg(user.orgId)]);
        setProjects(list.map((p) => ({ id: p.id, name: p.name })));
        setMembers(people);
      }
      const notes = [`From the recap of "${title}".`];
      if (item.ownerName && !item.ownerUid) notes.push(`Taken by ${item.ownerName}.`);
      if (item.due) notes.push(`Due: ${item.due}.`);
      setTaskSeed({
        index,
        title: item.title,
        description: notes.join(" "),
        assignedTo: item.ownerUid ? [item.ownerUid] : [],
      });
    },
    [projects, title, user?.orgId]
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[560px] sm:p-8">
          <DialogHeading
            icon={ListChecks}
            title="Meeting recap"
            description={title}
          />

          {error && <DialogNotice tone="red">{error}</DialogNotice>}

          {phase === "loading" || phase === "making" ? (
            <div className="flex flex-col items-center gap-3 py-10">
              <OrbitLoader size={48} />
              {phase === "making" && (
                <p className="text-[12px] font-light text-ink-dim">Reading the transcript. This takes up to a minute.</p>
              )}
            </div>
          ) : phase === "absent" ? (
            <div className="space-y-4">
              <p className="text-[13px] font-light leading-relaxed text-ink-muted">
                A recap reads the transcript and pulls out the summary, the decisions and the action items. It is made
                once for everyone in the meeting and counts toward this workspace&apos;s monthly allowance.
              </p>
              <button
                type="button"
                onClick={make}
                className="w-full rounded-xl bg-ink px-4 py-2.5 text-[13px] font-medium text-on-ink transition-colors hover:bg-ink-strong"
              >
                Make the recap
              </button>
            </div>
          ) : recap ? (
            <div className="max-h-[60vh] space-y-6 overflow-y-auto pr-1">
              {recap.clipped && (
                <DialogNotice tone="amber">This meeting was long, so the recap covers its first part only.</DialogNotice>
              )}

              <p className="text-[14px] font-light leading-relaxed text-ink">{recap.summary}</p>

              {recap.decisions.length > 0 && (
                <section>
                  <h3 className={SECTION_LABEL}>Decisions</h3>
                  <ul className="space-y-1.5">
                    {recap.decisions.map((d, i) => (
                      <li key={i} className="flex gap-2 text-[13px] font-light leading-relaxed text-ink-muted">
                        <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-orbit-amber" aria-hidden />
                        {d}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {recap.actionItems.length > 0 && (
                <section>
                  <h3 className={SECTION_LABEL}>Action items</h3>
                  <ul className="space-y-2">
                    {recap.actionItems.map((item, i) => (
                      <li
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl border border-line/[0.06] bg-surface-control/40 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] text-ink">{item.title}</p>
                          <p className="text-[11px] font-light text-ink-dim">
                            {item.ownerName ?? "Nobody took this"}
                            {item.due ? ` · ${item.due}` : ""}
                          </p>
                        </div>
                        {canOpenPage(user, "projects") && <button
                          type="button"
                          onClick={() => startTask(item, i)}
                          disabled={added.has(i)}
                          aria-label={added.has(i) ? "Added as a task" : "Make it a task"}
                          title={added.has(i) ? "Added as a task" : "Make it a task"}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line/[0.06] bg-surface-control text-ink transition-colors hover:bg-surface-raised disabled:opacity-50"
                        >
                          {added.has(i) ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
                        </button>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {recap.keyPoints.length > 0 && (
                <section>
                  <h3 className={SECTION_LABEL}>Discussed</h3>
                  <ul className="list-disc space-y-1 pl-5 text-[13px] font-light leading-relaxed text-ink-muted">
                    {recap.keyPoints.map((point, i) => (
                      <li key={i}>{point}</li>
                    ))}
                  </ul>
                </section>
              )}

              <p className="text-[11px] font-light text-ink-faint">
                Written by AI from the transcript. Check it before acting on it.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {user && projects && (
        <CreateTaskDialog
          open={taskSeed !== null}
          onOpenChange={(next) => {
            if (!next) setTaskSeed(null);
          }}
          orgId={user.orgId}
          projects={projects}
          members={members}
          currentUserId={user.id}
          initial={taskSeed ?? undefined}
          onCreated={() => {
            if (taskSeed) setAdded((prev) => new Set(prev).add(taskSeed.index));
          }}
        />
      )}
    </>
  );
}
