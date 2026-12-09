"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Send, X } from "lucide-react";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/hooks/use-preferences";
import { getCallChatAction } from "@/app/actions/call-chat";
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

export type CallChatSpec = { kind: "direct"; callId: string } | { kind: "group"; conversationId: string };

export interface CallChatState {
  conversationId: string | null;
  conversation: Conversation | null;
  messages: Message[];
  unread: number;
  error: string | null;
  send: (text: string) => Promise<void>;
  markSeen: () => void;
}

/**
 * @param spec     which call, or null when this surface has no chat.
 * @param partyKey changes when the number of people in the room does,
 *                 so a direct call that grows past two moves to its own
 *                 group thread.
 */
export function useCallChat(spec: CallChatSpec | null, partyKey: number, open: boolean): CallChatState {
  const { user } = useAuth();
  const { preferences } = usePreferences();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [seenCount, setSeenCount] = useState(0);

  const specKey = spec ? (spec.kind === "direct" ? `d:${spec.callId}` : `g:${spec.conversationId}`) : null;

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

  /* A move to a different thread starts the count again. */
  const firstLoad = useRef(true);
  useEffect(() => {
    if (!conversationId) return;
    firstLoad.current = true;
    const stopConversation = subscribeToConversation(conversationId, setConversation);
    const stopMessages = subscribeToMessages(conversationId, (next) => {
      setMessages(next);
      /* Whatever was already in the thread when the call opened it has
         been seen, or belongs to before the call: not news. */
      if (firstLoad.current) {
        firstLoad.current = false;
        setSeenCount(next.length);
      }
    });
    return () => {
      stopConversation();
      stopMessages();
    };
  }, [conversationId]);

  /* Chime for a line from somebody else while the panel is closed — the
     same sound a message anywhere else in the app makes. */
  const lastChimed = useRef<string | null>(null);
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.id === lastChimed.current) return;
    lastChimed.current = last.id;
    if (open || firstLoad.current || last.senderId === user?.id || last.pending) return;
    if (preferences.messageSounds) playMessageChime();
  }, [messages, open, user?.id, preferences.messageSounds]);

  useEffect(() => {
    if (open) setSeenCount(messages.length);
  }, [open, messages.length]);

  const send = useCallback(
    async (text: string) => {
      if (!conversationId || !user) return;
      const { committed } = queueMessage(conversationId, user.id, text);
      await committed;
    },
    [conversationId, user]
  );

  const markSeen = useCallback(() => setSeenCount(messages.length), [messages.length]);

  return {
    conversationId,
    conversation,
    messages,
    unread: Math.max(0, messages.length - seenCount),
    error,
    send,
    markSeen,
  };
}

function timeLabel(message: Message): string {
  const ms = message.createdAt?.toMillis?.();
  if (!ms) return "";
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function CallChatPanel({ state, onClose }: { state: CallChatState; onClose: () => void }) {
  const { user } = useAuth();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const { messages, conversation, conversationId, error } = state;

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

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
        <p className="text-[12px] text-ink-dim">Chat · saved to Messages</p>
        <div className="flex items-center gap-1">
          {conversationId && (
            <Link
              href={`/messages?c=${encodeURIComponent(conversationId)}`}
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
        ) : !conversationId ? (
          <div className="flex justify-center py-8">
            <OrbitLoader size={40} />
          </div>
        ) : messages.length === 0 ? (
          <p className="text-[12px] font-light leading-relaxed text-ink-dim">
            Nothing said yet. What you write here stays in Messages after the call.
          </p>
        ) : (
          messages.map((message) => {
            const mine = message.senderId === user?.id;
            const name = mine ? "You" : conversation?.participantNames?.[message.senderId] ?? "Someone";
            return (
              <div key={message.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                <p className="mb-0.5 text-[10px] text-ink-faint">
                  {name} · {message.pending ? "Sending…" : timeLabel(message)}
                </p>
                <p
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-[13px] leading-relaxed",
                    mine ? "bg-ink text-on-ink" : "bg-surface-control text-ink"
                  )}
                >
                  {message.deletedAt ? "Message withdrawn" : message.text || (message.attachment ? "Sent a picture" : "")}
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
            disabled={!conversationId}
            className="max-h-28 min-h-[36px] flex-1 resize-none rounded-xl border border-line/[0.08] bg-surface-sunken px-3 py-2 text-[13px] text-ink placeholder:text-ink-faint focus:border-line/[0.2] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!draft.trim() || !conversationId || sending}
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
