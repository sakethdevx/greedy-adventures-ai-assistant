"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, generateId } from "ai";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpIcon, BubbleIcon, CloseIcon } from "@/components/ui/icons";
import type { OpenBookingOutput } from "@/lib/card-types";
import type { ChatMessage } from "@/lib/ai/tools";
import { ChatActionsProvider } from "./chat-context";
import { MessageList } from "./message-list";
import "./chat.css";

const SUGGESTIONS = [
  "Show me the Pattaya packages",
  "What is the weight limit in Nepal?",
  "Photos from Dubai",
];

const MAX_INPUT = 1000;

/**
 * Floating booking assistant. Conversation state lives here (useChat) so closing the panel
 * keeps the chat, and any booking form inside it, exactly as the person left it.
 */
export function ChatWidget({ logoUrl }: { logoUrl: string }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const [opening, setOpening] = useState(false);

  const { messages, sendMessage, setMessages, status, error, stop } = useChat<ChatMessage>({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const busy = status === "submitted" || status === "streaming" || opening;

  useEffect(() => {
    // A tall booking form should open at its top, not scrolled to its Confirm button.
    const last = messages.at(-1);
    const form = last?.parts.some((p) => p.type === "tool-openBookingCard");
    if (form) {
      document.getElementById(`msg-${last?.id}`)?.scrollIntoView({ block: "start" });
    } else {
      endRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages, status, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    launcherRef.current?.focus();
  }

  function submit(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    void sendMessage({ text: value });
    setInput("");
  }

  /**
   * Select on a package card. The booking form's data is read-only and built on the server
   * (GET /api/booking-card), then placed in the chat as a normal openBookingCard result.
   * Nothing is created: the booking is written only when the person presses Confirm Booking.
   */
  async function openBooking(packageId: string) {
    if (busy) return;
    setOpening(true);
    try {
      const res = await fetch(`/api/booking-card?packageId=${encodeURIComponent(packageId)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const output = (await res.json()) as OpenBookingOutput;
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: "assistant",
          parts: [
            {
              type: "tool-openBookingCard",
              toolCallId: generateId(),
              state: "output-available",
              input: { packageId },
              output,
            },
          ],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: "assistant",
          parts: [{ type: "text", text: "I could not open the booking form. Please try again." }],
        },
      ]);
    } finally {
      setOpening(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit(input);
  }

  return (
    <ChatActionsProvider value={{ send: submit, openBooking, busy }}>
      {!open && (
        <button
          ref={launcherRef}
          type="button"
          className="chat-fab"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <BubbleIcon />
          Chat to book
        </button>
      )}

      <section
        className="chat-panel"
        role="dialog"
        aria-label="Booking assistant"
        hidden={!open}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
      >
        <header className="chat-head">
          <Image
            className="logo-invert"
            src={logoUrl}
            alt="Greedy Adventures"
            width={65}
            height={30}
          />
          <button type="button" className="chat-close" onClick={close} aria-label="Close chat">
            <CloseIcon />
          </button>
        </header>

        <div className="chat-scroll" aria-live="polite">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <p>
                Ask about destinations, prices, weight limits or photos, or start a booking request.
                The operator confirms every booking.
              </p>
              <div className="chat-suggest">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="btn btn-light" onClick={() => submit(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <MessageList messages={messages} />
          )}

          {status === "submitted" && <p className="chat-status">Working on it</p>}
          {status === "error" && (
            <div className="chat-error" role="alert">
              <p>
                {error?.message?.includes("429")
                  ? "Too many messages. Please wait a minute and try again."
                  : "The assistant could not answer just now."}{" "}
                You can also leave your number and a person will call you back.
              </p>
              <button type="button" className="btn btn-light" data-contact="true">
                Request a call back
              </button>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form className="chat-compose" onSubmit={onSubmit}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(input);
              }
            }}
            rows={1}
            maxLength={MAX_INPUT}
            placeholder="Ask about a jump"
            aria-label="Your message"
          />
          {busy ? (
            <button
              type="button"
              className="chat-send"
              onClick={() => void stop()}
              aria-label="Stop"
            >
              <span className="chat-stop" />
            </button>
          ) : (
            <button type="submit" className="chat-send" disabled={!input.trim()} aria-label="Send">
              <ArrowUpIcon />
            </button>
          )}
        </form>
      </section>
    </ChatActionsProvider>
  );
}
