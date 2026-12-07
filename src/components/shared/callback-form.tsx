"use client";

import { useId, useState, type FormEvent } from "react";
import { CallbackRequestSchema, type CallbackInput } from "@/lib/callbacks";
import "./callback-form.css";

type Status =
  { kind: "idle" } | { kind: "sending" } | { kind: "done" } | { kind: "error"; message: string };

interface CallbackFormProps {
  source: "site" | "chat";
  /** Experience titles from the dataset, offered as the "activity" choices. */
  activities: string[];
  defaultQuestion?: string;
  defaultActivity?: string;
}

/**
 * The call-back form (name, phone, email, activity, question). Used by the contact dialog and,
 * in the chat, by the handoff card. Validates with the shared zod schema before sending and the
 * server validates again.
 */
export function CallbackForm({
  source,
  activities,
  defaultQuestion = "",
  defaultActivity = "",
}: CallbackFormProps) {
  const uid = useId();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const input: CallbackInput = {
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") ?? ""),
      activity: String(form.get("activity") ?? ""),
      question: String(form.get("question") ?? ""),
      website: String(form.get("website") ?? ""),
      source,
    };

    // The honeypot is hidden from people. If something (autofill, an extension) filled it, say so
    // instead of failing silently; the server rejects it too.
    if (input.website) {
      setStatus({
        kind: "error",
        message: "Something went wrong. Please reload the page and try again.",
      });
      return;
    }

    const parsed = CallbackRequestSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setStatus({ kind: "sending" });

    try {
      const res = await fetch("/api/callbacks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus({ kind: "done" });
    } catch {
      setStatus({
        kind: "error",
        message: "We could not send your request. Please try again in a moment.",
      });
    }
  }

  if (status.kind === "done") {
    return (
      <div className="cb-done" role="status">
        <strong>Request received.</strong>
        <p>A real person will call you back on the number you gave us.</p>
      </div>
    );
  }

  const field = (name: string) => `${uid}-${name}`;
  const err = (name: string) =>
    errors[name] ? (
      <p className="cb-err" id={`${field(name)}-err`}>
        {errors[name]}
      </p>
    ) : null;
  const aria = (name: string) =>
    errors[name]
      ? ({
          "aria-invalid": true,
          "aria-describedby": `${field(name)}-err`,
        } as const)
      : {};

  return (
    <form
      className="cb-form"
      onSubmit={onSubmit}
      onInput={(e) => {
        // Clear a field's error as soon as it is edited.
        const name = (e.target as HTMLInputElement).name;
        if (name && errors[name]) {
          setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== name)));
        }
      }}
      noValidate
    >
      <div className="cb-row">
        <label htmlFor={field("name")}>Name</label>
        <input id={field("name")} name="name" autoComplete="name" required {...aria("name")} />
        {err("name")}
      </div>
      <div className="cb-row">
        <label htmlFor={field("phone")}>Phone</label>
        <input
          id={field("phone")}
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="Include country code"
          required
          {...aria("phone")}
        />
        {err("phone")}
      </div>
      <div className="cb-row">
        <label htmlFor={field("email")}>
          Email <span>(optional)</span>
        </label>
        <input
          id={field("email")}
          name="email"
          type="email"
          autoComplete="email"
          {...aria("email")}
        />
        {err("email")}
      </div>
      <div className="cb-row">
        <label htmlFor={field("activity")}>
          Activity <span>(optional)</span>
        </label>
        <select id={field("activity")} name="activity" defaultValue={defaultActivity}>
          <option value="">Not sure yet</option>
          {activities.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      <div className="cb-row">
        <label htmlFor={field("question")}>Your question</label>
        <textarea
          id={field("question")}
          name="question"
          rows={4}
          defaultValue={defaultQuestion}
          required
          {...aria("question")}
        />
        {err("question")}
      </div>
      {/* Honeypot: hidden from people and assistive tech, bots tend to fill it. */}
      <div className="cb-hp" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {status.kind === "error" && (
        <p className="cb-err" role="alert">
          {status.message}
        </p>
      )}
      <button type="submit" className="btn btn-dark cb-submit" disabled={status.kind === "sending"}>
        {status.kind === "sending" ? "Sending" : "Request a call back"}
      </button>
    </form>
  );
}
