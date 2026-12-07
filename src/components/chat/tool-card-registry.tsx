"use client";

import type { ComponentType } from "react";
import type { ChatMessage } from "@/lib/ai/tools";
import { BookingCard } from "./cards/booking-card";
import { HandoffCard } from "./cards/handoff-card";
import { MediaCard } from "./cards/media-card";
import { PackageCards } from "./cards/package-cards";

/**
 * Maps a tool to the card that renders its output. The message list looks cards up here, so
 * adding a card never means editing a switch: write the card, add one line below.
 * Tools with no entry (for example getPackageDetails) render nothing; the model just reads them.
 */
export type ChatPart = ChatMessage["parts"][number];
export type ToolPart = Extract<ChatPart, { type: `tool-${string}` }>;

export type ToolCardProps<P extends ToolPart = ToolPart> = { part: P };

const REGISTRY: Record<string, ComponentType<ToolCardProps<never>>> = {
  "tool-showPackages": PackageCards,
  "tool-showMedia": MediaCard,
  "tool-openBookingCard": BookingCard,
  "tool-requestHumanHandoff": HandoffCard,
};

export function isToolPart(part: ChatPart): part is ToolPart {
  return part.type.startsWith("tool-");
}

export function ToolCard({ part }: ToolCardProps) {
  const Card = REGISTRY[part.type] as ComponentType<ToolCardProps> | undefined;
  return Card ? <Card part={part} /> : null;
}
