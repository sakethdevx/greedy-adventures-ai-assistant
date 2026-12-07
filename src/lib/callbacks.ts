import { z } from "zod";

/**
 * A "Request a call back" submission. The real site's only human channel is this form
 * (name, phone, email, activity, question), so the contact dialog and the assistant's
 * handoff card both send exactly this shape. Shared by the browser and `/api/callbacks`,
 * which re-validates it: never trust the client copy.
 */
const PHONE_MESSAGE = "Enter a phone number we can call, with country code";

/** Digits, spaces and `+ ( ) . -` only, with at least 7 digits. One rule, one message. */
export const PhoneSchema = z
  .string()
  .trim()
  .refine(
    (v) => /^\+?[\d\s().-]{6,20}$/.test(v) && v.replace(/\D/g, "").length >= 7,
    PHONE_MESSAGE,
  );

export const CallbackRequestSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(100),
  phone: PhoneSchema,
  // Empty optional fields become undefined so the database stores NULL, not "".
  email: z
    .union([z.literal(""), z.email("Enter a valid email").max(200)])
    .optional()
    .transform((v) => v || undefined),
  activity: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined),
  question: z.string().trim().min(1, "Tell us what you would like to ask").max(1000),
  source: z.enum(["site", "chat"]).default("site"),
  /** Honeypot: real people never see this field, bots fill it. Must stay empty. */
  website: z.string().max(0).optional(),
});

export type CallbackRequest = z.infer<typeof CallbackRequestSchema>;
export type CallbackInput = z.input<typeof CallbackRequestSchema>;
