"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, MessageSquare, Send, X } from "lucide-react";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/hooks/use-preferences";
import { getCallChatAction, readGuestCallChatAction, sendGuestCallChatAction } from "@/app/actions/call-chat";
import { queueMessage, subscribeToConversation, subscribeToMessages } from "@/lib/queries/messages";
import { playMessageChime } from "@/lib/messages/chime";
import { cn } from "@/lib/utils/classnames";
import type { Conversation, Message } from "@/types/message";

/* ------------------------------------------------------------------ */
/*  In-call chat                                                       */
/*                                                                     */
/*  The call's chat, drawn by OrbitOS and written to a real Messages   */
/*  thread, so what was typed during the call is still there after it  */
/*  — the thing Teams does that Daily's own chat panel cannot. Which   */
/*  thread is decided on the server: see `actions/call-chat`.          */
/*                                                                     */
/*  The hook runs for the whole call, open or not, so the shell can    */
/*  show an unread count on its button. The panel is only drawn open.  */
/* ------------------------------------------------------------------ */

export type CallChatSpec =
  | { kind: "direct"; callId: string }
  | { kind: "group"; conversationId: string }
  | { kind: "scheduled"; roomId: string };

/** One line as the panel draws it, whoever fetched it. */
export interface ChatLine {
  id: string;
  senderId: string;
  text: string;
  /** Unix millis; null until the server has stamped it. */
  at: number | null;
  pending?: boolean;
}

export interface CallChatState {
  /** The thread is known and lines can be sent. */
  ready: boolean;
  /** Where the thread lives in Messages; null for a guest, who has no Messages. */
  link: string | null;
  selfId: string | null;
  nameOf: (senderId: string) => string;
  lines: ChatLine[];
  unread: number;
  error: string | null;
  send: (text: string) => Promise<void>;
}

function toLine(message: Message): ChatLine {
  return {
    id: message.id,
    senderId: message.senderId,
    text: message.deletedAt ? "Message withdrawn" : message.text || (message.attachment ? "Sent a picture" : ""),
    at: message.createdAt?.toMillis?.() ?? null,
    pending: message.pending,
  };
}

/** Unread count and the chime, shared by both hooks below. */
function useArrivals(lines: ChatLine[], loaded: boolean, open: boolean, selfId: string | null) {
  const { preferences } = usePreferences();
  const [seenCount, setSeenCount] = useState<number | null>(null);

  /* Whatever was in the thread when the call opened it is not news. */
  useEffect(() => {
    if (loaded && seenCount === null) setSeenCount(lines.length);
  }, [loaded, seenCount, lines.length]);

  useEffect(() => {
    if (open) setSeenCount(lines.length);
  }, [open, lines.length]);

  /* Chime for a line from somebody else while the panel is closed — the
     same sound a message anywhere else in the app makes. */
  const lastChimed = useRef<string | null>(null);
  useEffect(() => {
    const last = lines[lines.length - 1];
    if (!last || last.id === lastChimed.current) return;
    const first = lastChimed.current === null;
    lastChimed.current = last.id;
    if (first || open || last.senderId === selfId || last.pending) return;
    if (preferences.messageSounds) playMessageChime();
  }, [lines, open, selfId, preferences.messageSounds]);

  return Math.max(0, lines.length - (seenCount ?? lines.length));
}

/**
 * @param spec     which call, or null when this surface has no chat.
 * @param partyKey changes when the number of people in the room does,
 *                 so a direct call that grows past two moves to its own
 *                 group thread.
 */
export function useCallChat(spec: CallChatSpec | null, partyKey: number, open: boolean): CallChatState {
  const { user } = useAuth();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const specKey = spec
    ? spec.kind === "direct"
      ? `d:${spec.callId}`
      : spec.kind === "group"
        ? `g:${spec.conversationId}`
        : `s:${spec.roomId}`
    : null;

  useEffect(() => {
    if (!spec) return;
    let cancelled = false;
    getCallChatAction(spec).then((result) => {
      if (cancelled) return;
      if (result.success) {
        setConversationId(result.conversationId);
        setError(null);
      } else {
        setError(result.error);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `spec` is rebuilt every render; its key is what matters.
  }, [specKey, partyKey]);

  useEffect(() => {
    if (!conversationId) return;
    setMessages(null);
    const stopConversation = subscribeToConversation(conversationId, setConversation);
    const stopMessages = subscribeToMessages(conversationId, setMessages);
    return () => {
      stopConversation();
      stopMessages();
    };
  }, [conversationId]);

  const lines = useMemo(() => (messages ?? []).map(toLine), [messages]);
  const selfId = user?.id ?? null;
  const unread = useArrivals(lines, messages !== null, open, selfId);

  const send = useCallback(
    async (text: string) => {
      if (!conversationId || !user) return;
      const { committed } = queueMessage(conversationId, user.id, text);
      await committed;
    },
    [conversationId, user]
  );

  const nameOf = useCallback(
    (id: string) => conversation?.participantNames?.[id] ?? "Someone",
    [conversation]
  );

  return {
    ready: conversationId !== null,
    link: conversationId ? `/messages?c=${encodeURIComponent(conversationId)}` : null,
    selfId,
    nameOf,
    lines,
    unread,
    error,
    send,
  };
}

/* A guest cannot subscribe to Firestore, so the meeting's chat is
   fetched on a timer through a ticket — see `actions/call-chat`. Quick
   enough for a chat beside a call; slower while the panel is shut. */
const GUEST_POLL_OPEN_MS = 2_500;
const GUEST_POLL_SHUT_MS = 8_000;

export function useGuestCallChat(ticket: string | null, open: boolean): CallChatState {
  const [lines, setLines] = useState<ChatLine[] | null>(null);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  /* The newest line held, so each poll asks only for what came after. */
  const newest = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    if (!ticket) return;
    const result = await readGuestCallChatAction({ ticket, since: newest.current });
    if (result.success) {
      const last = result.lines[result.lines.length - 1];
      if (last?.at) newest.current = last.at;
      setLines((held) => {
        if (!held) return result.lines;
        const ids = new Set(held.map((l) => l.id));
        const fresh = result.lines.filter((l) => !ids.has(l.id));
        return fresh.length ? [...held, ...fresh] : held;
      });
      setNames(result.names);
      setSelfId(result.selfId);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [ticket]);

  useEffect(() => {
    if (!ticket) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), open ? GUEST_POLL_OPEN_MS : GUEST_POLL_SHUT_MS);
    return () => window.clearInterval(timer);
  }, [ticket, open, refresh]);

  const send = useCallback(
    async (text: string) => {
      if (!ticket) return;
      const result = await sendGuestCallChatAction({ ticket, text });
      if (!result.success) throw new Error(result.error);
      await refresh();
    },
    [ticket, refresh]
  );

  const all = lines ?? [];
  const unread = useArrivals(all, lines !== null, open, selfId);
  const nameOf = useCallback((id: string) => names[id] ?? "Someone", [names]);

  return { ready: Boolean(ticket) && lines !== null, link: null, selfId, nameOf, lines: all, unread, error, send };
}

function timeLabel(line: ChatLine): string {
  if (!line.at) return "";
  return new Date(line.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function CallChatPanel({ state, onClose }: { state: CallChatState; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const { lines, ready, link, error } = state;

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [lines.length]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    setDraft("");
    try {
      await state.send(text);
    } catch (err) {
      setDraft(text);
      setSendError(err instanceof Error ? err.message : "That did not send. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      aria-label="Call chat"
      className="absolute inset-x-4 bottom-4 top-[52px] z-10 flex flex-col overflow-hidden rounded-2xl border border-line/[0.08] bg-surface-container/95 shadow-overlay backdrop-blur-2xl md:left-auto md:w-[320px]"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/[0.06] px-4 py-3">
        <p className="text-[12px] text-ink-dim">{link ? "Chat · saved to Messages" : "Meeting chat"}</p>
        <div className="flex items-center gap-1">
          {link && (
            <Link
              href={link}
              aria-label="Open in Messages"
              title="Open in Messages"
              className="rounded-lg p-1.5 text-ink-dim transition-colors hover:bg-surface-control hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="rounded-lg p-1.5 text-ink-dim transition-colors hover:bg-surface-control hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {error ? (
          <p className="text-[12px] font-light text-orbit-red">{error}</p>
        ) : !ready ? (
          <div className="flex justify-center py-8">
            <OrbitLoader size={40} />
          </div>
        ) : lines.length === 0 ? (
          <p className="text-[12px] font-light leading-relaxed text-ink-dim">
            {link
              ? "Nothing said yet. What you write here stays in Messages after the call."
              : "Nothing said yet. Everyone in the meeting sees what you write here."}
          </p>
        ) : (
          lines.map((line) => {
            const mine = line.senderId === state.selfId;
            const name = mine ? "You" : state.nameOf(line.senderId);
            return (
              <div key={line.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                <p className="mb-0.5 text-[10px] text-ink-faint">
                  {name} · {line.pending ? "Sending…" : timeLabel(line)}
                </p>
                <p
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-[13px] leading-relaxed",
                    mine ? "bg-ink text-on-ink" : "bg-surface-control text-ink"
                  )}
                >
                  {line.text}
                </p>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="shrink-0 border-t border-line/[0.06] p-3"
      >
        {sendError && <p className="mb-2 text-[11px] text-orbit-red">{sendError}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submit();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Message the call"
            disabled={!ready}
            className="max-h-28 min-h-[36px] flex-1 resize-none rounded-xl border border-line/[0.08] bg-surface-sunken px-3 py-2 text-[13px] text-ink placeholder:text-ink-faint focus:border-line/[0.2] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!draft.trim() || !ready || sending}
            aria-label="Send"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink text-on-ink transition-colors hover:bg-ink-strong disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </form>
    </aside>
  );
}

/**
 * The chat for a guest's own call page, which has no `CallShell`: a
 * button over the room's corner and the same panel. Place it inside a
 * `relative` box that holds the room.
 */
export function GuestCallChat({ ticket }: { ticket: string }) {
  const [open, setOpen] = useState(false);
  const state = useGuestCallChat(ticket, open);
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={state.unread ? `Chat, ${state.unread} unread` : "Chat"}
          title="Chat"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-line/[0.08] bg-surface-container/90 text-ink backdrop-blur-xl transition-colors hover:bg-surface-raised"
        >
          <MessageSquare className="h-4 w-4" aria-hidden />
          {state.unread > 0 && (
            <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-orbit-amber px-1 text-center text-[9px] font-semibold leading-4 text-black">
              {state.unread > 9 ? "9+" : state.unread}
            </span>
          )}
        </button>
      )}
      {open && <CallChatPanel state={state} onClose={() => setOpen(false)} />}
    </>
  );
}
