"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Archive, ArchiveRestore, Hash } from "lucide-react";
import {
  createChannelAction,
  setChannelArchivedAction,
  updateChannelAction,
} from "@/app/actions/channels";
import {
  MAX_CHANNEL_DESCRIPTION_LENGTH,
  MAX_CHANNEL_NAME_LENGTH,
  createChannelSchema,
  updateChannelSchema,
} from "@/lib/validations/messages";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/classnames";
import type { Conversation } from "@/types/message";

/* ------------------------------------------------------------------ */
/*  Channel dialog                                                     */
/*                                                                     */
/*  One dialog, two jobs: open a channel in a team, or change one that */
/*  exists — its name, its line of description, and whether it is     */
/*  archived. Same schema-first shape as `CreateGroupDialog`: the      */
/*  payload goes through the exact schema the action re-runs.          */
/* ------------------------------------------------------------------ */

export interface ChannelTeam {
  id: string;
  name: string;
}

type Mode =
  | { kind: "create"; teams: ChannelTeam[]; defaultTeamId: string | null }
  | { kind: "edit"; channel: Conversation; teamName: string };

interface ChannelDialogProps {
  mode: Mode | null;
  onClose: () => void;
  /** After a create, so the page can open the new channel. */
  onCreated?: (conversationId: string) => void;
}

export function ChannelDialog({ mode, onClose, onCreated }: ChannelDialogProps) {
  const [teamId, setTeamId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  /* Each opening starts from what it is about, not from what the last
     one left behind. */
  useEffect(() => {
    if (!mode) return;
    setErrorMsg(null);
    setLoading(false);
    if (mode.kind === "create") {
      setTeamId(mode.defaultTeamId ?? mode.teams[0]?.id ?? null);
      setName("");
      setDescription("");
    } else {
      setName(mode.channel.name ?? "");
      setDescription(mode.channel.description ?? "");
    }
  }, [mode]);

  const run = async (task: () => Promise<{ success: boolean; error?: string }>) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await task();
      if (result.success) onClose();
      else setErrorMsg(result.error ?? "Something went wrong. Try again.");
    } catch (err) {
      console.error("[ChannelDialog] Failed:", err);
      setErrorMsg("Something went wrong on our side. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!mode) return;

    if (mode.kind === "create") {
      const parsed = createChannelSchema.safeParse({ departmentId: teamId, name, description });
      if (!parsed.success) {
        setErrorMsg(parsed.error.issues[0]?.message ?? "Check the channel details.");
        return;
      }
      void run(async () => {
        const result = await createChannelAction(parsed.data);
        if (result.success) onCreated?.(result.conversationId);
        return result;
      });
    } else {
      const parsed = updateChannelSchema.safeParse({
        conversationId: mode.channel.id,
        name,
        description,
      });
      if (!parsed.success) {
        setErrorMsg(parsed.error.issues[0]?.message ?? "Check the channel details.");
        return;
      }
      void run(() => updateChannelAction(parsed.data));
    }
  };

  const archived = mode?.kind === "edit" && Boolean(mode.channel.archivedAt);

  return (
    <Dialog open={mode !== null} onOpenChange={(next) => !next && !loading && onClose()}>
      <DialogContent className="sm:max-w-md" id="channel-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Hash className="h-4 w-4 opacity-70" />
            {mode?.kind === "edit" ? "Channel Settings" : "New Channel"}
          </DialogTitle>
          <DialogDescription>
            {mode?.kind === "edit"
              ? `A channel in ${mode.teamName}. Everyone in the team can read and post in it.`
              : "A room for one topic. Everyone in the team can read and post in it."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="mt-2 space-y-6">
          {errorMsg && (
            <div className="flex items-start gap-3 rounded-lg bg-orbit-red/10 px-4 py-3 ring-1 ring-orbit-red/20">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orbit-red" />
              <p className="font-mono text-[12px] leading-relaxed text-orbit-red">{errorMsg}</p>
            </div>
          )}

          {/* Only asked when there is a choice — someone in one team has
              nowhere else to put it. */}
          {mode?.kind === "create" && mode.teams.length > 1 && (
            <div className="space-y-2.5">
              <Label className="text-left">Team</Label>
              <div role="radiogroup" aria-label="Team" className="flex flex-wrap gap-1.5">
                {mode.teams.map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    role="radio"
                    aria-checked={teamId === team.id}
                    onClick={() => setTeamId(team.id)}
                    disabled={loading}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-[12px] ring-1 ring-inset transition-colors",
                      teamId === team.id
                        ? "bg-surface-active text-ink ring-line/[0.14] shadow-card"
                        : "bg-surface-control text-ink-muted ring-line/[0.06] hover:text-ink"
                    )}
                  >
                    {team.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <Label htmlFor="channel-name" className="text-left">
              Channel name
            </Label>
            <Input
              id="channel-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_CHANNEL_NAME_LENGTH}
              placeholder="Design reviews"
              disabled={loading}
              autoComplete="off"
            />
          </div>

          <div className="space-y-2.5">
            <Label htmlFor="channel-description" className="text-left">
              What it&apos;s for <span className="text-ink-dim">(optional)</span>
            </Label>
            <Input
              id="channel-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={MAX_CHANNEL_DESCRIPTION_LENGTH}
              placeholder="Work in progress, feedback before it ships"
              disabled={loading}
              autoComplete="off"
            />
          </div>

          <DialogFooter className="mt-8 gap-2 border-t border-line/[0.04] pt-6 sm:justify-between">
            {mode?.kind === "edit" ? (
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() =>
                  void run(() =>
                    setChannelArchivedAction({
                      conversationId: mode.channel.id,
                      archived: !archived,
                    })
                  )
                }
              >
                <span className="flex items-center gap-2">
                  {archived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Archive className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {archived ? "Restore" : "Archive"}
                </span>
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading || !name.trim() || (mode?.kind === "create" && !teamId)}
              >
                {loading ? "Saving…" : mode?.kind === "edit" ? "Save" : "Create Channel"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
