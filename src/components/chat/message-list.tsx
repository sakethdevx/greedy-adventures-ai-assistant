"use client";

import { RichText } from "./rich-text";
import { isToolPart, ToolCard } from "./tool-card-registry";
import type { ChatMessage } from "@/lib/ai/tools";

/** Renders `message.parts`: text as bubbles, tool parts through the card registry. */
export function MessageList({ messages }: { messages: ChatMessage[] }) {
  return (
    <ol className="chat-list" role="log" aria-relevant="additions">
      {messages.map((message) => (
        <li
          key={message.id}
          id={`msg-${message.id}`}
          className={`chat-msg chat-msg-${message.role}`}
        >
          {message.parts.map((part, index) => {
            if (part.type === "text") {
              if (!part.text.trim()) return null;
              return (
                <div key={index} className="chat-bubble">
                  <RichText text={part.text} />
                </div>
              );
            }
            if (isToolPart(part)) {
              return <ToolCard key={part.toolCallId} part={part} />;
            }
            return null;
          })}
        </li>
      ))}
    </ol>
  );
}
