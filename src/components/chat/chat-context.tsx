"use client";

import { createContext, useContext } from "react";

/**
 * What a card may ask the chat to do. Cards never touch the message list directly: they call
 * these, so the widget stays the only owner of conversation state.
 */
export interface ChatActions {
  /** Send a user message as if typed (used by quick-reply buttons). */
  send: (text: string) => void;
  /** True while the assistant is answering; cards disable chat-driven buttons meanwhile. */
  busy: boolean;
}

const ChatActionsContext = createContext<ChatActions | null>(null);

export const ChatActionsProvider = ChatActionsContext.Provider;

export function useChatActions(): ChatActions {
  const value = useContext(ChatActionsContext);
  if (!value) throw new Error("useChatActions must be used inside <ChatWidget>");
  return value;
}
